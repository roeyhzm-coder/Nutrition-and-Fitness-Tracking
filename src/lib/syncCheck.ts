/**
 * Real sync check: writes one small test record to every table the app writes to,
 * reads it back and deletes it. Real rows are never touched: test records have
 * their own id and, where the database allows it, their own owner.
 */

import { currentUserId } from './auth'
import { PHOTO_BUCKET } from './progressPhotos'
import { isSupabaseConfigured, supabase, SUPABASE_KEY, SUPABASE_URL } from './supabase'
import { SYNC_CHECK_ID } from './syncCheckId'

type Row = Record<string, unknown>
type DbError = { message: string; code?: string } | null

type TableCheck = {
  table: string
  label: string
  /** Column holding the test id; an owner column where the table has one row per owner. */
  key: string
  /** Null: the app only reads this table, so only reading is checked. */
  row: ((now: string) => Row) | null
  /** Table with one row per owner: if the rules refuse a test owner, the spare alias is used. */
  singleOwner?: boolean
}

export type SyncCheckResult = { table: string; label: string; ok: boolean; detail: string }

const SPARE_OWNER = 'primary_user'
const DAY = '2000-01-01'

const stateRow = (now: string): Row => ({
  phase: 'bulk',
  goal: {},
  macro_presets: {},
  active_program_id: SYNC_CHECK_ID,
  workout_programs: [],
  updated_at: now,
})

const TABLES: readonly TableCheck[] = [
  { table: 'app_state', label: 'מצב האפליקציה', key: 'owner_id', singleOwner: true, row: (now) => ({ ...stateRow(now), id: SYNC_CHECK_ID, device_id: SYNC_CHECK_ID }) },
  {
    table: 'client_app_state',
    label: 'עותק של מצב האפליקציה',
    key: 'device_id',
    row: (now) => ({ ...stateRow(now), owner_id: SYNC_CHECK_ID }),
  },
  {
    table: 'user_profile',
    label: 'פרופיל ויעדים',
    key: 'owner_id',
    singleOwner: true,
    row: (now) => ({ profile: {}, phase: 'bulk', goal: {}, macro_presets: {}, updated_at: now }),
  },
  {
    table: 'workout_logs',
    label: 'אימונים וסטים',
    key: 'id',
    row: (now) => ({
      device_id: SYNC_CHECK_ID,
      owner_id: 'primary',
      program_id: '',
      program_name: '',
      day_id: '',
      day_number: 1,
      workout_name: SYNC_CHECK_ID,
      started_at: now,
      completed_at: now,
      performed_on: DAY,
      estimated_calories: 0,
      exercises: [],
    }),
  },
  {
    table: 'exercise_defaults',
    label: 'ברירות מחדל והערות לתרגילים',
    key: 'exercise_key',
    row: (now) => ({
      owner_id: 'primary',
      exercise_name: SYNC_CHECK_ID,
      metric: 'reps',
      sets: 1,
      default_sets: [],
      notes: '',
      notes_updated_at: now,
      updated_at: now,
    }),
  },
  {
    table: 'body_measurements',
    label: 'מדידות גוף',
    key: 'id',
    row: (now) => ({ user_id: 'primary', recorded_at: now, weight: null, waist_circumference: null, neck_circumference: null, body_fat_percentage: null }),
  },
  {
    table: 'user_saved_meals',
    label: 'ארוחות שמורות',
    key: 'id',
    row: (now) => ({ user_id: 'primary', name: SYNC_CHECK_ID, calories: 0, protein: 0, carbs: 0, fats: 0, kind: 'meal', components: [], serving_units: [], payload: {}, updated_at: now }),
  },
  {
    table: 'fitness_tips',
    label: 'דגשים',
    key: 'owner_id',
    singleOwner: true,
    row: (now) => ({ categories: [], updated_at: now }),
  },
  {
    table: 'routines',
    label: 'שגרות',
    key: 'id',
    row: (now) => ({
      // Same owner the app writes: the access rules of this table go by it.
      device_id: 'primary',
      title: SYNC_CHECK_ID,
      target_minutes: 1,
      weekly_target_days: 1,
      time_of_day: 'anytime',
      completed_dates: [],
      created_at: now,
      timeframe: 'forever',
      starts_on: DAY,
    }),
  },
  {
    table: 'phases_history',
    label: 'מחזורים קודמים',
    key: 'id',
    row: (now) => ({ device_id: 'primary', phase: 'bulk', start_date: DAY, end_date: DAY, planned_days: 1, actual_days: 1, macro_targets: {}, created_at: now }),
  },
  {
    table: 'israeli_foods',
    label: 'מאגר מזון ומזונות אישיים',
    key: 'id',
    row: () => ({
      name: SYNC_CHECK_ID,
      category: SYNC_CHECK_ID,
      calories_per_100g: 0,
      protein_per_100g: 0,
      carbs_per_100g: 0,
      fat_per_100g: 0,
      portions: [],
      is_system: false,
      is_custom: true,
    }),
  },
  { table: 'food_serving_presets', label: 'גדלי מנות', key: 'id', row: null },
  { table: 'recipes', label: 'מתכונים', key: 'id', row: null },
]

/** A database or network error in plain Hebrew. */
export function explainSyncError(error: string | NonNullable<DbError>): string {
  const message = typeof error === 'string' ? error : error.message
  const code = typeof error === 'string' ? '' : (error.code ?? '')
  if (code === 'PGRST205' || code === '42P01' || /could not find the table|relation .* does not exist/i.test(message)) return 'הטבלה לא קיימת בענן'
  if (/bucket not found/i.test(message)) return 'אחסון התמונות לא קיים בענן'
  if (code === '42501' || /row-level security|permission denied/i.test(message)) return 'אין הרשאה (חוקי הגישה של הטבלה)'
  if (code === 'PGRST204' || code === '42703') return `חסרה עמודה בטבלה (${message})`
  if (/failed to fetch|networkerror|fetch failed|load failed/i.test(message)) return 'אין תקשורת עם הענן'
  return message
}

const bad = (check: { table: string; label: string }, step: string, error: string | NonNullable<DbError>): SyncCheckResult => ({
  table: check.table,
  label: check.label,
  ok: false,
  detail: `${step}: ${explainSyncError(error)}`,
})

async function checkTable(check: TableCheck): Promise<SyncCheckResult> {
  const client = supabase!
  if (!check.row) {
    const { data, error } = await client.from(check.table).select(check.key).limit(1)
    if (error) return bad(check, 'קריאה', error)
    if (!data?.length) return bad(check, 'קריאה', 'הטבלה ריקה')
    return { table: check.table, label: check.label, ok: true, detail: 'קריאה בלבד (האפליקציה לא כותבת לטבלה הזו)' }
  }

  const row = check.row(new Date().toISOString())
  let id = SYNC_CHECK_ID
  const onConflict = check.table === 'exercise_defaults' ? 'owner_id,exercise_key' : check.key
  let { error } = await client.from(check.table).upsert({ ...row, [check.key]: id }, { onConflict })
  if (error?.code === '42501' && check.singleOwner) {
    id = SPARE_OWNER
    // Plain insert: an existing row of that owner is never overwritten.
    ;({ error } = await client.from(check.table).insert({ ...row, [check.key]: id }))
  }
  if (error) return bad(check, 'כתיבה', error)

  const read = await client.from(check.table).select(check.key).eq(check.key, id)
  // Always delete, also when reading back failed.
  const removed = await client.from(check.table).delete().eq(check.key, id).select(check.key)
  if (read.error) return bad(check, 'קריאה', read.error)
  if (read.data.length !== 1) return bad(check, 'קריאה', 'הרשומה נכתבה אבל לא חזרה')
  if (removed.error) return bad(check, 'מחיקה', removed.error)
  if (removed.data.length !== 1) return bad(check, 'מחיקה', 'רשומת הבדיקה לא נמחקה')
  return { table: check.table, label: check.label, ok: true, detail: 'כתיבה, קריאה ומחיקה' }
}

async function checkPhotos(): Promise<SyncCheckResult> {
  const check = { table: PHOTO_BUCKET, label: 'אחסון תמונות' }
  const bucket = supabase!.storage.from(PHOTO_BUCKET)
  const folder = currentUserId()
  if (!folder) return bad(check, 'כתיבה', 'צריך להתחבר')
  const path = `${folder}/${SYNC_CHECK_ID}-${crypto.randomUUID()}.bin`
  const body = new Blob([new Uint8Array([1, 2, 3])], { type: 'application/octet-stream' })
  const up = await bucket.upload(path, body, { contentType: 'application/octet-stream' })
  if (up.error) return bad(check, 'כתיבה', up.error.message)
  const down = await bucket.download(path)
  const removed = await bucket.remove([path])
  if (down.error) return bad(check, 'קריאה', down.error.message)
  if (down.data.size !== 3) return bad(check, 'קריאה', 'הקובץ חזר שונה')
  if (removed.error) return bad(check, 'מחיקה', removed.error.message)
  if (removed.data.length !== 1) return bad(check, 'מחיקה', 'קובץ הבדיקה לא נמחק')
  return { ...check, ok: true, detail: 'כתיבה, קריאה ומחיקה' }
}

/**
 * The same tables asked with the public key only, as a stranger would. Reading
 * and deleting (an id that does not exist) must both be refused outright.
 */
async function checkStrangers(): Promise<SyncCheckResult> {
  const check = { table: 'signed-out', label: 'גישה בלי התחברות' }
  const open: string[] = []
  const missing = new Set<string>()
  for (const { table, key } of TABLES) {
    for (const method of ['GET', 'DELETE'] as const) {
      const query = method === 'GET' ? `select=${key}&limit=1` : `${key}=eq.${SYNC_CHECK_ID}-stranger`
      const res = await fetch(`${SUPABASE_URL}/rest/v1/${table}?${query}`, { method, headers: { apikey: SUPABASE_KEY } })
      if (res.status === 404) missing.add(table)
      else if (res.ok && !open.includes(table)) open.push(table)
      else if (res.status >= 500) return bad(check, 'בדיקה', `הענן לא ענה (${res.status})`)
    }
  }
  if (open.length) return bad(check, 'פתוח לכולם', open.join(', '))
  if (missing.size) return bad(check, 'לא נבדק, הטבלה לא קיימת', [...missing].join(', '))
  return { ...check, ok: true, detail: 'קריאה ומחיקה נחסמות בכל הטבלאות' }
}

/** Runs one table at a time; `onResult` reports each as it finishes. */
export async function runSyncCheck(onResult?: (result: SyncCheckResult) => void): Promise<SyncCheckResult[]> {
  if (!isSupabaseConfigured || !supabase) throw new Error('אין חיבור מוגדר לענן')
  const out: SyncCheckResult[] = []
  const add = (result: SyncCheckResult) => {
    out.push(result)
    onResult?.(result)
  }
  for (const check of TABLES) {
    add(await checkTable(check).catch((err: unknown) => bad(check, 'בדיקה', err instanceof Error ? err.message : 'שגיאה לא ידועה')))
  }
  add(await checkPhotos().catch((err: unknown) => bad({ table: PHOTO_BUCKET, label: 'אחסון תמונות' }, 'בדיקה', err instanceof Error ? err.message : 'שגיאה לא ידועה')))
  add(
    await checkStrangers().catch((err: unknown) =>
      bad({ table: 'signed-out', label: 'גישה בלי התחברות' }, 'בדיקה', err instanceof Error ? err.message : 'שגיאה לא ידועה'),
    ),
  )
  return out
}
