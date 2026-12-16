/**
 * Full backup: everything the app stores, read back and merged by id.
 *
 * The export carries the raw stored value of every key below, so a new field or
 * list inside them is included automatically. Import never deletes: a new or
 * wiped device takes the file as it is; a device with data keeps its own
 * version of an entry unless the file's version is newer.
 */

import type { SyncedAppState } from './appStateSync'
import { applySeedWeightLogs } from '../data/defaults'
import { COACH_STORAGE_KEY, mergeCoach, normalizeCoach } from './coach'
import { BODY_LOG_STORAGE_KEY, mergeBodyLog, normalizeBodyLog } from './bodyLog'
import { EXERCISE_LIBRARY_STORAGE_KEY, mergeCustomExercises, normalizeCustomExercises } from './exerciseLibraryStore'
import { mergeExerciseDefaults, type ExerciseDefaultsMap } from './exerciseDefaultsStore'
import { FITNESS_TIPS_STORAGE_KEY, mergeTipCategories, SEED_UPDATED_AT, type FitnessTipsDoc } from './fitnessTips'
import { mergeMorningState, MORNING_STORAGE_KEY, normalizeMorningState } from './morningRoutine'
import { mergeSkillTree, normalizeSkillTree, SKILL_TREE_STORAGE_KEY } from './skillTree'
import type { WeightEntry } from './types'
import { mergeWeekNotes, parseWeekNotes } from './weeklyConsistency'

/** Set by an import until the restored data has been merged with the cloud and uploaded. */
export const IMPORT_PENDING_KEY = 'tn.importPending.v1'

type Merge = (device: unknown, file: unknown) => unknown
type Row = Record<string, unknown>

type BackupEntry = { label: string; merge: Merge }

function isRow(value: unknown): value is Row {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}
function rows(value: unknown): Row[] {
  return Array.isArray(value) ? value.filter((r): r is Row => isRow(r) && typeof r.id === 'string') : []
}
function stampOf(row: Row): string {
  return typeof row.updatedAt === 'string' ? row.updatedAt : ''
}

/** Union by id. The device's copy stays unless the file's copy is newer. */
const byId: Merge = (device, file) => {
  const out = new Map(rows(device).map((r) => [r.id as string, r]))
  for (const r of rows(file)) {
    const own = out.get(r.id as string)
    if (!own || stampOf(r) > stampOf(own)) out.set(r.id as string, r)
  }
  return [...out.values()]
}
/** Categories are seeded per device with their own ids, so the label counts too. */
const byLabel: Merge = (device, file) => {
  const labels = new Set(rows(device).map((r) => String(r.label).toLowerCase()))
  return byId(device, rows(file).filter((r) => !labels.has(String(r.label).toLowerCase())))
}
/** Date-keyed map: the device's entry stays, missing dates come from the file. */
const byKey: Merge = (device, file) => ({ ...(isRow(file) ? file : {}), ...(isRow(device) ? device : {}) })
/** One value: the device's own stays. */
const keepDevice: Merge = (device, file) => device ?? file

const mergeTips: Merge = (device, file) => {
  const a = device as FitnessTipsDoc
  const b = file as FitnessTipsDoc
  if (!Array.isArray(a?.categories) || a.updatedAt === SEED_UPDATED_AT) return b
  if (!Array.isArray(b?.categories) || b.updatedAt === SEED_UPDATED_AT) return a
  const [first, second] = b.updatedAt > a.updatedAt ? [b, a] : [a, b]
  const categories = mergeTipCategories(first.categories, second.categories, first.pendingDeletes)
  const same = JSON.stringify(categories) === JSON.stringify(first.categories)
  return same ? first : { ...first, categories, updatedAt: new Date().toISOString() }
}

export const BACKUP_ENTRIES: Readonly<Record<string, BackupEntry>> = {
  'tn.workoutLogs.v1': { label: 'אימונים', merge: byId },
  'tn.setLogs': { label: 'סטים', merge: byId },
  'tn.weightLogs': { label: 'שקילות', merge: (d, f) => applySeedWeightLogs(byId(d, f) as WeightEntry[]) },
  'tn.foodLogs': { label: 'יומן אכילה', merge: byId },
  'tn.activityLogs.v1': { label: 'פעילויות', merge: byId },
  'tn.bodyMeasurements.v1': { label: 'מדידות גוף', merge: byId },
  [BODY_LOG_STORAGE_KEY]: { label: 'יומן מדידות', merge: (d, f) => mergeBodyLog(normalizeBodyLog(d), normalizeBodyLog(f)) },
  [MORNING_STORAGE_KEY]: {
    label: 'שגרת בוקר וערב',
    merge: (d, f) => mergeMorningState(normalizeMorningState(d), normalizeMorningState(f)),
  },
  [SKILL_TREE_STORAGE_KEY]: { label: 'עץ מיומנויות', merge: (d, f) => mergeSkillTree(normalizeSkillTree(d), normalizeSkillTree(f)) },
  [COACH_STORAGE_KEY]: { label: 'יעד, מחזור והרגלים', merge: (d, f) => mergeCoach(normalizeCoach(d), normalizeCoach(f)) },
  [EXERCISE_LIBRARY_STORAGE_KEY]: {
    label: 'תרגילים אישיים',
    merge: (d, f) => mergeCustomExercises(normalizeCustomExercises(d), normalizeCustomExercises(f)),
  },
  [FITNESS_TIPS_STORAGE_KEY]: { label: 'דגשים', merge: mergeTips },
  'tn.exerciseDefaults.v1': {
    label: 'ברירות מחדל לתרגילים',
    merge: (d, f) => mergeExerciseDefaults((isRow(d) ? d : {}) as ExerciseDefaultsMap, (isRow(f) ? f : {}) as ExerciseDefaultsMap),
  },
  'tn.consistencyDayMarks.v1': { label: 'סימוני עקביות', merge: byKey },
  'tn.consistencyWeekNotes.v1': { label: 'הערות שבועיות', merge: (d, f) => mergeWeekNotes(parseWeekNotes(d), parseWeekNotes(f)) },
  'tn.lifestyleLogs.v1': { label: 'אורח חיים', merge: byKey },
  'tn.workoutPrograms.v1': { label: 'תוכניות', merge: byId },
  'tn.workoutTemplates.v1': { label: 'תבניות אימון', merge: byId },
  'tn.routines.v1': { label: 'שגרות', merge: byId },
  'tn.focusTracks.v1': { label: 'מסלולי מיקוד', merge: byId },
  'tn.phaseHistory.v1': { label: 'מחזורים קודמים', merge: byId },
  user_preset_meals: { label: 'ארוחות שמורות', merge: byId },
  'tn.recipes.live.v1': { label: 'מתכונים', merge: byId },
  'tn.foodCategories.v1': { label: 'קטגוריות מזון', merge: byLabel },
  'israeli-foods-custom-v1': { label: 'מזונות אישיים', merge: byId },
  'tn.profile.v1': { label: 'פרופיל', merge: keepDevice },
  'tn.goal.v2': { label: 'יעדים', merge: keepDevice },
  'tn.phase': { label: 'שלב תזונה', merge: keepDevice },
  'tn.macroPresets.v1': { label: 'יעדי מאקרו', merge: keepDevice },
  'tn.activeProgramId.v1': { label: 'תוכנית פעילה', merge: keepDevice },
  'tn.activeWorkout.v1': { label: 'אימון פתוח', merge: keepDevice },
  'tn.weekStartsOn.v1': { label: 'תחילת השבוע', merge: keepDevice },
  'tn.swapScope.v1': { label: 'העדפת החלפה', merge: keepDevice },
}

export type BackupData = Record<string, unknown>
type Read = (key: string) => string | null

function parse(raw: string | null): unknown {
  if (raw == null) return undefined
  try {
    return JSON.parse(raw)
  } catch {
    return undefined
  }
}

/** Stored value of every backup key that exists. The photo password is never included. */
export function readBackupData(read: Read): BackupData {
  const out: BackupData = {}
  for (const key of Object.keys(BACKUP_ENTRIES)) {
    const value = parse(read(key))
    if (value !== undefined) out[key] = value
  }
  return out
}

/** Nothing on this device was entered by the user yet (new phone, or data was cleared). */
export function isFreshDevice(data: BackupData): boolean {
  const lists = ['tn.workoutLogs.v1', 'tn.setLogs', 'tn.foodLogs', 'tn.activityLogs.v1', 'tn.routines.v1', 'tn.phaseHistory.v1', 'tn.bodyMeasurements.v1']
  if (lists.some((key) => rows(data[key]).length > 0)) return false
  if (rows(data['tn.weightLogs']).some((w) => !(w.id as string).startsWith('seed-weight'))) return false
  if (Object.keys(parseWeekNotes(data['tn.consistencyWeekNotes.v1'])).length) return false
  const maps = ['tn.consistencyDayMarks.v1', 'tn.lifestyleLogs.v1', BODY_LOG_STORAGE_KEY, EXERCISE_LIBRARY_STORAGE_KEY]
  if (maps.some((key) => isRow(data[key]) && Object.keys(data[key]).length > 0)) return false
  if (Object.keys(normalizeMorningState(data[MORNING_STORAGE_KEY]).completions).length) return false
  const coach = normalizeCoach(data[COACH_STORAGE_KEY])
  return !Object.keys(coach.workoutMeta).length && !Object.keys(coach.quickSets).length && !Object.keys(coach.dayChoices).length
}

/** Merged values to store. Keys the app does not know are ignored. */
export function mergeBackup(device: BackupData, file: BackupData): BackupData {
  const fresh = isFreshDevice(device)
  const out: BackupData = {}
  for (const [key, entry] of Object.entries(BACKUP_ENTRIES)) {
    const incoming = file[key]
    if (incoming === undefined || incoming === null) continue
    const own = device[key]
    out[key] = fresh || own === undefined || own === null ? incoming : entry.merge(own, incoming)
  }
  return out
}

function size(value: unknown): number {
  return Array.isArray(value) ? value.length : isRow(value) ? Object.keys(value).length : 0
}

const REPORTED = ['tn.workoutLogs.v1', 'tn.setLogs', 'tn.weightLogs', 'tn.foodLogs', 'user_preset_meals', 'tn.recipes.live.v1'] as const

/** "אימונים 40 · סטים 1,200 …" of a stored state. */
export function backupSummary(data: BackupData): string {
  const parts = REPORTED.map((key) => `${BACKUP_ENTRIES[key]!.label} ${size(data[key]).toLocaleString('he-IL')}`)
  const mornings = isRow(data[MORNING_STORAGE_KEY]) ? size((data[MORNING_STORAGE_KEY] as Row).completions) : 0
  return [...parts, `בקרים ${mornings}`].join(' · ')
}

type ExportFile = Row & { backup?: unknown; entities?: unknown }

/** Legacy export files: same lists, stored under readable names. */
const LEGACY_LISTS: Readonly<Record<string, string>> = {
  workoutLogs: 'tn.workoutLogs.v1',
  setLogs: 'tn.setLogs',
  weightLogs: 'tn.weightLogs',
  foodLogs: 'tn.foodLogs',
  activityLogs: 'tn.activityLogs.v1',
  workoutPrograms: 'tn.workoutPrograms.v1',
  workoutTemplates: 'tn.workoutTemplates.v1',
  routines: 'tn.routines.v1',
  focusTracks: 'tn.focusTracks.v1',
}

/** Backup data of an export file, or null when the file holds none. */
export function backupDataFromFile(raw: string): BackupData | null {
  const file = JSON.parse(raw) as ExportFile
  if (!isRow(file)) return null
  if (isRow(file.backup) && isRow(file.backup.data)) return file.backup.data
  if (!isRow(file.entities)) return null
  const out: BackupData = {}
  for (const [name, key] of Object.entries(LEGACY_LISTS)) {
    const list = rows(file.entities[name]).map(({ activityType, ...rest }) => (activityType === undefined ? rest : name === 'activityLogs' ? { activityType, ...rest } : rest))
    if (list.length) out[key] = list
  }
  const single = (name: string) => {
    const list = isRow(file.entities) ? file.entities[name] : null
    return Array.isArray(list) && isRow(list[0]) ? list[0] : undefined
  }
  const coach = single('coach')
  if (coach) out[COACH_STORAGE_KEY] = coach
  const bodyLog = single('bodyLog')
  if (bodyLog) out[BODY_LOG_STORAGE_KEY] = bodyLog
  return Object.keys(out).length ? out : null
}

/** The cloud holds only a new device's starting values, nothing the user entered. */
function isStarterState(s: SyncedAppState): boolean {
  return (
    !s.foodLogs?.length &&
    !s.activityLogs?.length &&
    !s.routines?.length &&
    !s.bodyMeasurements?.length &&
    !(s.weightLogs ?? []).some((w) => !w.id.startsWith('seed-weight')) &&
    !Object.keys(s.consistencyDayMarks).length &&
    !Object.keys(s.consistencyWeekNotes ?? {}).length &&
    !Object.keys(s.morningRoutine?.completions ?? {}).length &&
    !Object.keys(s.coach?.workoutMeta ?? {}).length
  )
}

/**
 * Cloud state with this device's restored entries added. Used once after an
 * import, so the next pull cannot drop what the file brought back; the cloud's
 * own version of an entry always stays.
 */
export function addRestoredToRemote(
  remote: SyncedAppState,
  local: Omit<SyncedAppState, 'updatedAt'>,
): SyncedAppState {
  // A new device already saved its starting values to an empty cloud: the file wins.
  if (isStarterState(remote)) return { ...local, updatedAt: remote.updatedAt }
  const list = <T extends { id: string }>(cloud: T[] | undefined, own: T[] | undefined): T[] => {
    const ids = new Set((cloud ?? []).map((r) => r.id))
    return [...(cloud ?? []), ...(own ?? []).filter((r) => !ids.has(r.id))]
  }
  const labels = new Set(remote.foodCategories.map((c) => c.label.toLowerCase()))
  return {
    ...remote,
    workoutPrograms: list(remote.workoutPrograms, local.workoutPrograms),
    workoutTemplates: list(remote.workoutTemplates, local.workoutTemplates),
    foodLogs: list(remote.foodLogs, local.foodLogs),
    weightLogs: list(remote.weightLogs, local.weightLogs),
    activityLogs: list(remote.activityLogs, local.activityLogs),
    routines: list(remote.routines, local.routines),
    focusTracks: list(remote.focusTracks, local.focusTracks),
    savedMeals: list(remote.savedMeals, local.savedMeals),
    foodCategories: list(remote.foodCategories, local.foodCategories.filter((c) => !labels.has(c.label.toLowerCase()))),
    consistencyDayMarks: { ...local.consistencyDayMarks, ...remote.consistencyDayMarks },
    lifestyleLogs: { ...local.lifestyleLogs, ...remote.lifestyleLogs },
  }
}

/** Merge a file into this device's storage. The caller reloads the page afterwards. */
export function restoreBackup(file: BackupData): { before: BackupData; after: BackupData } {
  const before = readBackupData((key) => localStorage.getItem(key))
  const merged = mergeBackup(before, file)
  const tips = merged[FITNESS_TIPS_STORAGE_KEY]
  // Restored tips count as not yet uploaded, so they are merged with the cloud.
  if (isRow(tips)) merged[FITNESS_TIPS_STORAGE_KEY] = { ...tips, syncedAt: undefined }
  const written: Array<[string, string | null]> = []
  try {
    for (const [key, value] of Object.entries(merged)) {
      written.push([key, localStorage.getItem(key)])
      localStorage.setItem(key, JSON.stringify(value))
    }
    localStorage.setItem(IMPORT_PENDING_KEY, new Date().toISOString())
  } catch (err) {
    // Storage is full: put everything back rather than leave half a restore.
    for (const [key, raw] of written.reverse()) {
      if (raw == null) localStorage.removeItem(key)
      else localStorage.setItem(key, raw)
    }
    throw err
  }
  return { before, after: { ...before, ...merged } }
}

export function isImportPending(): boolean {
  try {
    return localStorage.getItem(IMPORT_PENDING_KEY) != null
  } catch {
    return false
  }
}
export function clearImportPending(): void {
  try {
    localStorage.removeItem(IMPORT_PENDING_KEY)
  } catch {
    /* private mode: nothing was stored */
  }
}
