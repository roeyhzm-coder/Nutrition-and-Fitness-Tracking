import type { DayType } from './trainingSequence'
import { localDateKey } from './types'
import {
  buildRelativeWeeklyConsistency,
  mergeWeekNotes,
  MORNING_PAYLOAD_KEY,
  parseWeekNotes,
  weekDates,
  type ConsistencyDayMarks,
  type ConsistencyWeekNotes,
  type WeekConsistency,
  type WeekStartDay,
} from './weeklyConsistency'

export type MorningRoutineId = 'A' | 'B'
export const MORNING_ROUTINE_IDS: readonly MorningRoutineId[] = ['A', 'B']

export type MorningIllustrationKind =
  | 'vacuum'
  | 'deepSquat'
  | 'tSpine'
  | 'hollow'
  | 'deadHang'
  | 'pike'
  | 'superman'
  | 'handstand'
  | 'handstandLift'

export const MORNING_ILLUSTRATIONS: { kind: MorningIllustrationKind; label: string }[] = [
  { kind: 'vacuum', label: 'ואקום בטן' },
  { kind: 'deepSquat', label: 'ישיבת סקוואט עמוקה' },
  { kind: 'tSpine', label: 'סיבובי גב עליון' },
  { kind: 'hollow', label: 'החזקת הולו' },
  { kind: 'deadHang', label: 'תלייה חופשית' },
  { kind: 'pike', label: 'הרמות פייק' },
  { kind: 'superman', label: 'החזקת סופרמן' },
  { kind: 'handstand', label: 'עמידת ידיים מול קיר' },
  { kind: 'handstandLift', label: 'עמידת ידיים עם הרחקת רגליים' },
]

export type MorningExercise = {
  id: string
  nameHe: string
  nameEn: string
  /** Optional chip, e.g. "כל בוקר". */
  badge: string
  /** Free text target: "1:30", "4 נשימות", "2 × 10". */
  target: string
  description: string
  /** Optional cue shown under the exercise. */
  tip: string
  illustration: MorningIllustrationKind
}

export type MorningRoutineDef = {
  id: MorningRoutineId
  /** e.g. "בוקר לפני יום משיכה" */
  title: string
  /** e.g. "5 תרגילים · כ-6 דקות" */
  meta: string
  footerNote: string
  exercises: MorningExercise[]
  updatedAt: string
}

/** `done: false` is a tombstone so un-marking syncs across devices. */
export type MorningCompletion = {
  done: boolean
  routine?: MorningRoutineId
  updatedAt: string
}

export type MorningAiReview = {
  intervalDays: number
  /** YYYY-MM-DD of the last AI review; null → counted from day 1. */
  lastReviewAt: string | null
  updatedAt: string
}

/** Evening forearms reminder check for one date (`done: false` = tombstone). */
export type EveningCheck = { done: boolean; updatedAt: string }

/** Which training days an evening forearms item belongs to. */
export type EveningDayType = 'pull' | 'push'
export type EveningItemId = 'gripper' | 'flexbar'

/** Editable evening forearms item (per-item last-write-wins). */
export type EveningItem = {
  id: EveningItemId
  name: string
  prescription: string
  /** Compact antagonist / finisher cue under the prescription. */
  cue: string
  dayType: EveningDayType
  updatedAt: string
}

export const EVENING_ITEM_IDS: readonly EveningItemId[] = ['gripper', 'flexbar']

/**
 * 1:1 pairing with Morning A/B, by the type of the day's workout in the
 * training sequence (lib/trainingSequence): pull / combo → A, push / rest → B.
 */
export function eveningTypeFor(day: DayType): EveningDayType {
  return day === 'pull' || day === 'combo' ? 'pull' : 'push'
}
export const EVENING_DAY_LABELS: Readonly<Record<EveningDayType, { title: string; days: string }>> = {
  pull: { title: 'שגרה A', days: 'יום משיכה / משולב' },
  push: { title: 'שגרה B', days: 'יום דחיפה / מנוחה' },
}

/** Schedule label per evening day type — prefixed at render time with the live item name. */
export const EVENING_SCHEDULE_LEGEND: Readonly<Record<EveningDayType, string>> = {
  pull: 'שגרה A · ביום משיכה / משולב',
  push: 'שגרה B · ביום דחיפה / מנוחה',
}

/** Generic evening label used when no item name is available. */
export const EVENING_GENERIC_TITLE = 'שגרת ערב'

/** Live evening card header from the saved item name. */
export function eveningHeaderTitle(item: Pick<EveningItem, 'name'> | undefined): string {
  const name = item?.name.trim()
  return name ? `ערב · ${name}` : EVENING_GENERIC_TITLE
}

/** Stamp that refreshes seed evening items once (legacy Gripper/FlexBar text). */
export const EVENING_ITEMS_REV_AT = '2026-12-04T14:00:00.000Z'

const LEGACY_EVENING: Readonly<
  Record<EveningItemId, { names: readonly string[]; prescriptions: readonly string[] }>
> = {
  gripper: {
    names: ['גריפר (Hand Gripper)'],
    prescriptions: ['3 × 5-8 איטי לכל יד'],
  },
  flexbar: {
    names: ['מוט פיתול (FlexBar)'],
    prescriptions: ['3 × 10-15 סיבובים איטיים לכל יד'],
  },
}

/**
 * Previous untouched seed content (exact match on all fields). Upgraded to the
 * current default; any edited field makes it a custom item and it is kept as-is.
 */
const PREVIOUS_EVENING_SEEDS: Readonly<
  Partial<Record<EveningItemId, Pick<EveningItem, 'name' | 'prescription' | 'cue' | 'dayType'>>>
> = {
  flexbar: {
    name: 'מוט פיתול (FlexBar 25lb)',
    prescription: "טיילר טוויסט: 2-3 × 8-12 איטי לכל יד (3 שנ' שחרור)",
    cue: 'סגור אגרוף חזק וכופף את כף היד פנימה לכיוון האמה',
    dayType: 'push',
  },
}

export function defaultEveningItems(): Record<EveningItemId, EveningItem> {
  return {
    gripper: {
      id: 'gripper',
      name: 'גריפר',
      prescription: '3 × 6-8 איטי לכל יד',
      cue: 'סט 1 × 15 פתיחת אצבעות עם גומיית 5 החורים',
      dayType: 'pull',
      updatedAt: EVENING_ITEMS_REV_AT,
    },
    flexbar: {
      id: 'flexbar',
      name: 'פישוק על הקיר (Wall Straddle PNF)',
      prescription: '3 סבבים × 45 שנ׳ פסיבי + 10 שנ׳ כיווץ כלפי מעלה מול הידיים',
      cue: 'ישבן צמוד לקיר, בטן רפויה ונשיפה ארוכה בשחרור · בסיום: 30-45 שנ׳ מתיחה וסגירה איטית עם הידיים',
      dayType: 'push',
      updatedAt: EVENING_ITEMS_REV_AT,
    },
  }
}

/** One-time refresh of seed/legacy evening items onto the 1:1 A/B pairing. */
export function migrateEveningItems(
  items: Record<EveningItemId, EveningItem>,
): Record<EveningItemId, EveningItem> {
  const defaults = defaultEveningItems()
  let changed = false
  const next = { ...items }
  for (const id of EVENING_ITEM_IDS) {
    const cur = items[id]
    const legacy = LEGACY_EVENING[id]
    const alreadyCurrent =
      cur.name === defaults[id].name &&
      cur.prescription === defaults[id].prescription &&
      cur.cue === defaults[id].cue &&
      cur.dayType === defaults[id].dayType
    if (alreadyCurrent) continue
    const prevSeed = PREVIOUS_EVENING_SEEDS[id]
    const isPreviousSeed =
      prevSeed !== undefined &&
      cur.updatedAt <= EVENING_ITEMS_REV_AT &&
      cur.name.trim() === prevSeed.name &&
      cur.prescription.trim() === prevSeed.prescription &&
      cur.cue.trim() === prevSeed.cue &&
      cur.dayType === prevSeed.dayType
    if (isPreviousSeed) {
      next[id] = { ...defaults[id] }
      changed = true
      continue
    }
    const seedOrLegacy =
      cur.updatedAt === EPOCH ||
      !cur.cue?.trim() ||
      legacy.names.some((n) => n === cur.name.trim()) ||
      legacy.prescriptions.some((p) => p === cur.prescription.trim())
    // Keep a deliberate user edit (custom name/prescription with a cue already set).
    if (!seedOrLegacy) continue
    next[id] = { ...defaults[id] }
    changed = true
  }
  return changed ? next : items
}

export type MorningRoutineState = {
  /** Day 1 of the morning routine (relative week numbering). */
  startDate: string
  startDateUpdatedAt: string
  routines: Record<MorningRoutineId, MorningRoutineDef>
  completions: Record<string, MorningCompletion>
  weekNotes: ConsistencyWeekNotes
  aiReview: MorningAiReview
  /**
   * Evening routine "done today" checks — kept apart
   * from `completions`, so they never affect the morning 6/7 consistency.
   */
  evening: Record<string, EveningCheck>
  /** The two evening routine items (name / prescription / pull or push days). */
  eveningItems: Record<EveningItemId, EveningItem>
}

export const MORNING_WEEKLY_TARGET = 6
export const MORNING_AI_INTERVAL_DAYS = 90
export const MORNING_STORAGE_KEY = 'tn.morningRoutine.v1'
/**
 * Synced inside the existing `consistency_day_marks` JSON column under this
 * reserved key (same pattern as week notes): no migration / RLS change needed.
 */
export const MORNING_ROUTINE_MARKS_KEY = MORNING_PAYLOAD_KEY

/** Defaults carry the epoch so any real edit (local or remote) wins a merge. */
const EPOCH = '1970-01-01T00:00:00.000Z'
const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/

export const MORNING_ROUTINE_LABELS: Record<MorningRoutineId, string> = {
  A: 'שגרה A',
  B: 'שגרה B',
}

/**
 * 3-way pairing shown on the A/B switcher and section header:
 * morning routine · workout type · evening routine.
 */
export const MORNING_ROUTINE_PAIRING: Record<
  MorningRoutineId,
  { line1: string; line2: string; header: string }
> = {
  A: {
    line1: 'יום משיכה / משולב',
    line2: '+ שגרת ערב A',
    header: 'בוקר ליום משיכה / משולב · + שגרת ערב A',
  },
  B: {
    line1: 'יום דחיפה / מנוחה',
    line2: '+ שגרת ערב B',
    header: 'בוקר ליום דחיפה / מנוחה · + שגרת ערב B',
  },
}

/** Flat subtitle for exports / legacy callers (line1 · line2). */
export const MORNING_ROUTINE_SUBTITLES: Record<MorningRoutineId, string> = {
  A: `${MORNING_ROUTINE_PAIRING.A.line1} · ${MORNING_ROUTINE_PAIRING.A.line2}`,
  B: `${MORNING_ROUTINE_PAIRING.B.line1} · ${MORNING_ROUTINE_PAIRING.B.line2}`,
}

const SHARED_OPENERS: Omit<MorningExercise, 'id'>[] = [
  {
    nameHe: 'ואקום בטן',
    nameEn: 'Stomach Vacuum',
    badge: 'כל בוקר',
    target: '4 נשימות',
    description: 'מותן צרה ושרירי בטן עמוקים חזקים',
    tip: '',
    illustration: 'vacuum',
  },
  {
    nameHe: 'ישיבת סקוואט עמוקה',
    nameEn: 'Deep Squat Hold',
    badge: 'כל בוקר',
    target: '1:30',
    description: 'ירכיים וקרסוליים גמישים, נגד ישיבה ממושכת',
    tip: '',
    illustration: 'deepSquat',
  },
]

/** Morning B exercise 5 since 2026-12-16 (was a static wall handstand). */
const HANDSTAND_LIFT: Pick<MorningExercise, 'nameHe' | 'nameEn' | 'illustration'> = {
  nameHe: 'עמידת ידיים מול קיר: הרחקת רגל לסירוגין ונגיעות של שתי הרגליים מהקיר',
  nameEn: 'Chest-to-Wall Handstand',
  illustration: 'handstandLift',
}
const PREVIOUS_HANDSTAND_NAME = 'עמידת ידיים מול קיר'

function withIds(prefix: string, list: Omit<MorningExercise, 'id'>[]): MorningExercise[] {
  return list.map((exercise, i) => ({ ...exercise, id: `${prefix}${i + 1}` }))
}

export function defaultMorningRoutine(id: MorningRoutineId): MorningRoutineDef {
  if (id === 'A') {
    return {
      id,
      title: MORNING_ROUTINE_PAIRING.A.header,
      meta: '5 תרגילים · כ-6 דקות',
      footerNote: 'הניגוד בבוקר B: הולו ↔ סופרמן · תלייה ↔ עמידת ידיים',
      updatedAt: EPOCH,
      exercises: withIds('a', [
        ...SHARED_OPENERS,
        {
          nameHe: 'סיבובי גב עליון',
          nameEn: 'Quadruped T-Spine Rotation',
          badge: '',
          target: '8 לכל צד',
          description: 'גב עליון פתוח ויציבה זקופה',
          tip: '',
          illustration: 'tSpine',
        },
        {
          nameHe: 'החזקת הולו',
          nameEn: 'Hollow Body Hold',
          badge: '',
          target: '1:00',
          description: 'ליבה מתוחה, הבסיס לכל תרגילי הסטטיקה',
          tip: '',
          illustration: 'hollow',
        },
        {
          nameHe: 'תלייה חופשית',
          nameEn: 'Dead Hang',
          badge: '',
          target: '1:30',
          description: 'משחררת את עמוד השדרה, אחיזה חזקה וכתפיים בריאות',
          tip: '',
          illustration: 'deadHang',
        },
      ]),
    }
  }
  return {
    id,
    title: MORNING_ROUTINE_PAIRING.B.header,
    meta: '5 תרגילים · כ-6 דקות',
    footerNote: '',
    updatedAt: EPOCH,
    exercises: withIds('b', [
      ...SHARED_OPENERS,
      {
        nameHe: 'הרמות פייק',
        nameEn: 'Pike Compression Lifts',
        badge: '',
        target: '2 × 10',
        description: 'בסיס ל־L-sit, ל־TTB ול־Press to Handstand',
        tip: '',
        illustration: 'pike',
      },
      {
        nameHe: 'החזקת סופרמן',
        nameEn: 'Superman / Arch Hold',
        badge: '',
        target: '1:00',
        description: 'גב תחתון חזק, ההפך של ההולו',
        tip: '',
        illustration: 'superman',
      },
      {
        ...HANDSTAND_LIFT,
        badge: '',
        target: '1:00',
        description: 'כתפיים יציבות, ההפך של התלייה',
        tip: 'לפני עמידת הידיים כדאי לסובב את שורשי כפות הידיים 10 שניות',
      },
    ]),
  }
}

export function createDefaultMorningState(today = localDateKey()): MorningRoutineState {
  return {
    startDate: today,
    startDateUpdatedAt: EPOCH,
    routines: { A: defaultMorningRoutine('A'), B: defaultMorningRoutine('B') },
    completions: {},
    weekNotes: {},
    aiReview: {
      intervalDays: MORNING_AI_INTERVAL_DAYS,
      lastReviewAt: null,
      updatedAt: EPOCH,
    },
    evening: {},
    eveningItems: defaultEveningItems(),
  }
}

// ---------------------------------------------------------------------------
// Defensive parsing (local storage and cloud JSON are both untrusted shapes)
// ---------------------------------------------------------------------------

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

function str(value: unknown, fallback = '', max = 300): string {
  return typeof value === 'string' ? value.slice(0, max) : fallback
}

function stamp(value: unknown): string {
  return typeof value === 'string' && value.length >= 10 ? value : EPOCH
}

function dateKeyOrNull(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const key = value.slice(0, 10)
  return DATE_KEY_RE.test(key) ? key : null
}

function isRoutineId(value: unknown): value is MorningRoutineId {
  return value === 'A' || value === 'B'
}

const ILLUSTRATION_KINDS = new Set<string>(MORNING_ILLUSTRATIONS.map((i) => i.kind))

function parseExercise(raw: unknown, fallback: MorningExercise): MorningExercise | null {
  if (!isRecord(raw)) return null
  const illustration =
    typeof raw.illustration === 'string' && ILLUSTRATION_KINDS.has(raw.illustration)
      ? (raw.illustration as MorningIllustrationKind)
      : fallback.illustration
  const nameHe = str(raw.nameHe, fallback.nameHe, 80).trim()
  if (!nameHe) return null
  // The previous seed row becomes the new exercise; a row the user renamed stays.
  const upgrade = nameHe === PREVIOUS_HANDSTAND_NAME ? HANDSTAND_LIFT : null
  return {
    id: str(raw.id, fallback.id, 40) || fallback.id,
    nameHe: upgrade?.nameHe ?? nameHe,
    nameEn: upgrade?.nameEn ?? str(raw.nameEn, '', 80),
    badge: str(raw.badge, '', 30),
    target: str(raw.target, '', 30),
    description: str(raw.description, '', 300),
    tip: str(raw.tip, '', 300),
    illustration: upgrade?.illustration ?? illustration,
  }
}

function parseRoutine(raw: unknown, id: MorningRoutineId): MorningRoutineDef {
  const fallback = defaultMorningRoutine(id)
  if (!isRecord(raw)) return fallback
  const rawExercises = Array.isArray(raw.exercises) ? raw.exercises : null
  const exercises = rawExercises
    ? rawExercises
        .slice(0, 12)
        .map((row, i) =>
          parseExercise(row, fallback.exercises[i] ?? { ...fallback.exercises[0], id: `${id.toLowerCase()}${i + 1}` }),
        )
        .filter((row): row is MorningExercise => row != null)
    : fallback.exercises
  return {
    id,
    title: str(raw.title, fallback.title, 80) || fallback.title,
    meta: str(raw.meta, fallback.meta, 80),
    footerNote: str(raw.footerNote, fallback.footerNote, 300),
    exercises: exercises.length ? exercises : fallback.exercises,
    updatedAt: stamp(raw.updatedAt),
  }
}

function parseCompletions(raw: unknown): Record<string, MorningCompletion> {
  const out: Record<string, MorningCompletion> = {}
  if (!isRecord(raw)) return out
  for (const [date, value] of Object.entries(raw)) {
    if (!DATE_KEY_RE.test(date) || !isRecord(value)) continue
    out[date] = {
      done: value.done === true,
      routine: isRoutineId(value.routine) ? value.routine : undefined,
      updatedAt: stamp(value.updatedAt),
    }
  }
  return out
}

function parseEvening(raw: unknown): Record<string, EveningCheck> {
  const out: Record<string, EveningCheck> = {}
  if (!isRecord(raw)) return out
  for (const [date, value] of Object.entries(raw)) {
    if (!DATE_KEY_RE.test(date) || !isRecord(value)) continue
    out[date] = { done: value.done === true, updatedAt: stamp(value.updatedAt) }
  }
  return out
}

function parseEveningItems(raw: unknown): Record<EveningItemId, EveningItem> {
  const out = defaultEveningItems()
  if (!isRecord(raw)) return migrateEveningItems(out)
  for (const id of EVENING_ITEM_IDS) {
    const value = raw[id]
    if (!isRecord(value)) continue
    const name = str(value.name, out[id].name, 80).trim()
    const prescription = str(value.prescription, out[id].prescription, 120).trim()
    const cue = str(value.cue, out[id].cue, 160).trim()
    out[id] = {
      id,
      name: name || out[id].name,
      prescription: prescription || out[id].prescription,
      cue: cue || out[id].cue,
      dayType: value.dayType === 'push' || value.dayType === 'pull' ? value.dayType : out[id].dayType,
      updatedAt: stamp(value.updatedAt),
    }
  }
  return migrateEveningItems(out)
}

function normalizeInterval(value: unknown): number {
  const n = Math.round(Number(value))
  return Number.isFinite(n) && n >= 1 ? Math.min(365, n) : MORNING_AI_INTERVAL_DAYS
}

export function normalizeMorningState(raw: unknown): MorningRoutineState {
  const base = createDefaultMorningState()
  if (!isRecord(raw)) return base
  const routines = isRecord(raw.routines) ? raw.routines : {}
  const review = isRecord(raw.aiReview) ? raw.aiReview : {}
  return {
    startDate: dateKeyOrNull(raw.startDate) ?? base.startDate,
    startDateUpdatedAt: stamp(raw.startDateUpdatedAt),
    routines: {
      A: parseRoutine(routines.A, 'A'),
      B: parseRoutine(routines.B, 'B'),
    },
    completions: parseCompletions(raw.completions),
    weekNotes: parseWeekNotes(raw.weekNotes),
    aiReview: {
      intervalDays: normalizeInterval(review.intervalDays),
      lastReviewAt: dateKeyOrNull(review.lastReviewAt),
      updatedAt: stamp(review.updatedAt),
    },
    evening: parseEvening(raw.evening),
    eveningItems: parseEveningItems(raw.eveningItems),
  }
}

/** Per-entry last-write-wins merge, so two devices never clobber each other. */
export function mergeMorningState(
  local: MorningRoutineState,
  remote: MorningRoutineState,
): MorningRoutineState {
  const completions = { ...local.completions }
  for (const [date, entry] of Object.entries(remote.completions)) {
    const mine = completions[date]
    if (!mine || entry.updatedAt > mine.updatedAt) completions[date] = entry
  }
  const evening = { ...local.evening }
  for (const [date, entry] of Object.entries(remote.evening)) {
    const mine = evening[date]
    if (!mine || entry.updatedAt > mine.updatedAt) evening[date] = entry
  }

  let startDate = local.startDate
  let startDateUpdatedAt = local.startDateUpdatedAt
  if (remote.startDateUpdatedAt > local.startDateUpdatedAt) {
    startDate = remote.startDate
    startDateUpdatedAt = remote.startDateUpdatedAt
  } else if (
    remote.startDateUpdatedAt === local.startDateUpdatedAt &&
    remote.startDate < local.startDate
  ) {
    // Neither side set it explicitly: the earliest device's day 1 wins.
    startDate = remote.startDate
  }

  return {
    startDate,
    startDateUpdatedAt,
    routines: {
      A: remote.routines.A.updatedAt > local.routines.A.updatedAt ? remote.routines.A : local.routines.A,
      B: remote.routines.B.updatedAt > local.routines.B.updatedAt ? remote.routines.B : local.routines.B,
    },
    completions,
    weekNotes: mergeWeekNotes(local.weekNotes, remote.weekNotes),
    aiReview: remote.aiReview.updatedAt > local.aiReview.updatedAt ? remote.aiReview : local.aiReview,
    evening,
    eveningItems: {
      gripper:
        remote.eveningItems.gripper.updatedAt > local.eveningItems.gripper.updatedAt
          ? remote.eveningItems.gripper
          : local.eveningItems.gripper,
      flexbar:
        remote.eveningItems.flexbar.updatedAt > local.eveningItems.flexbar.updatedAt
          ? remote.eveningItems.flexbar
          : local.eveningItems.flexbar,
    },
  }
}

// ---------------------------------------------------------------------------
// Derived views
// ---------------------------------------------------------------------------

export function completionFor(
  state: MorningRoutineState,
  date: string,
): MorningCompletion | undefined {
  const entry = state.completions[date]
  return entry?.done ? entry : undefined
}

/** Day 1, pulled earlier if the user back-filled days before it. */
export function effectiveMorningStart(state: MorningRoutineState): string {
  let start = state.startDate
  for (const [date, entry] of Object.entries(state.completions)) {
    if (entry.done && date < start) start = date
  }
  return start
}

/** Completions in the day-mark shape used by the shared weekly builder. */
export function morningDayMarks(state: MorningRoutineState): ConsistencyDayMarks {
  const marks: ConsistencyDayMarks = {}
  for (const [date, entry] of Object.entries(state.completions)) {
    marks[date] = entry.done
      ? {
          done: true,
          workoutId: entry.routine,
          workoutName: entry.routine ? MORNING_ROUTINE_LABELS[entry.routine] : undefined,
        }
      : { done: false }
  }
  return marks
}

export function buildMorningWeeks(
  state: MorningRoutineState,
  weekStartsOn: WeekStartDay,
  weeksBack: number | 'all',
): WeekConsistency[] {
  return buildRelativeWeeklyConsistency([], effectiveMorningStart(state), {
    weeksBack,
    target: MORNING_WEEKLY_TARGET,
    dayMarks: morningDayMarks(state),
    weekStartsOn,
    weekNotes: state.weekNotes,
  })
}

/** The routine already done today, else the one that pairs with the day's workout. */
export function suggestedMorningRoutine(
  state: MorningRoutineState,
  today: string,
  dayType: DayType,
): MorningRoutineId {
  const todays = completionFor(state, today)
  if (todays?.routine) return todays.routine
  return eveningTypeFor(dayType) === 'pull' ? 'A' : 'B'
}

/**
 * Set exactly `count` completed days in a week: keeps existing days (and their
 * A/B choice), removes the latest ones first, and fills past days before future.
 */
export function completionsForWeekCount(
  weekStart: Date,
  count: number,
  completions: Record<string, MorningCompletion>,
  fallbackRoutine: MorningRoutineId,
  today = localDateKey(),
  now = new Date().toISOString(),
): Record<string, MorningCompletion> {
  const next = { ...completions }
  const dates = weekDates(weekStart)
  const n = Math.max(0, Math.min(7, Math.round(count)))
  const done = dates.filter((date) => next[date]?.done)

  if (done.length > n) {
    for (const date of done.slice(n)) {
      next[date] = { done: false, updatedAt: now }
    }
    return next
  }

  const candidates = [
    ...dates.filter((date) => !next[date]?.done && date <= today),
    ...dates.filter((date) => !next[date]?.done && date > today),
  ].slice(0, n - done.length)
  const fill = new Set(candidates)

  let last: MorningRoutineId = fallbackRoutine === 'A' ? 'B' : 'A'
  for (const date of dates) {
    const entry = next[date]
    if (entry?.done) {
      if (entry.routine) last = entry.routine
      continue
    }
    if (!fill.has(date)) continue
    const routine: MorningRoutineId = last === 'A' ? 'B' : 'A'
    next[date] = { done: true, routine, updatedAt: now }
    last = routine
  }
  return next
}

/** Week row styling for the 6/7 target with a turquoise 7/7 bonus tier. */
export function morningWeekTone(count: number): { className: string; onDark: boolean } {
  if (count >= 7) {
    return {
      className:
        'bg-gradient-to-l from-teal-500 via-teal-400 to-emerald-400 text-white border border-teal-300 shadow-md shadow-teal-500/25 font-bold',
      onDark: true,
    }
  }
  if (count === 6) return { className: 'bg-blue-600 text-white border border-blue-700', onDark: true }
  if (count === 5) return { className: 'bg-blue-400 text-white border border-blue-500', onDark: true }
  if (count >= 3) return { className: 'bg-sky-200 text-sky-950 border border-sky-300', onDark: false }
  if (count >= 1) return { className: 'bg-sky-50 text-sky-900 border border-sky-200', onDark: false }
  return { className: 'bg-white text-slate-600 border border-slate-200', onDark: false }
}

export function morningStatusLabel(count: number, inProgress = false): string {
  if (count >= 7) return 'בונוס 7/7 — מעל היעד!'
  if (count >= MORNING_WEEKLY_TARGET) return 'עמדת ביעד השבועי'
  return inProgress
    ? `בתהליך · עוד ${MORNING_WEEKLY_TARGET - count} ליעד`
    : `חסרו ${MORNING_WEEKLY_TARGET - count} ימים ליעד`
}
