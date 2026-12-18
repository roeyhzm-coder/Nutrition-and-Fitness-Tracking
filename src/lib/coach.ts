/**
 * Synced coaching state: goal definition, current cycle, fixed habits, sequence
 * overrides, workout extras (minimum version / real duration), weekly signals,
 * approved name merges and progress photos.
 *
 * Rides inside `consistency_day_marks` under COACH_PAYLOAD_KEY, like the other
 * newer features, so it needs no schema change. Every entry carries its own
 * `updatedAt` and is merged last-write-wins; deletions are tombstones.
 */

import {
  GOAL_DEFINITION_SEED,
  withNewEquipment,
  withStairStepMethod,
  withTrainingConstitution,
  withUpdatedGoal,
} from '../data/goalDefinition'
import { DEFAULT_FOCUS_WEEKLY_TARGET, SEED_FOCUS_SESSIONS, SINGLE_FOCUS, SINGLE_FOCUS_AT, type FocusExercise, type StoredFocusSession } from '../data/focusSessionSeed'
import { daysBetween } from './aiCheckin'
import type { FocusCompletion } from './focusSessions'
import { localDateKey, uid, type Phase, type PhaseHistoryEntry, type SetLog } from './types'

export const COACH_STORAGE_KEY = 'tn.coach.v1'
const EPOCH = '1970-01-01T00:00:00.000Z'
/** The user's revised target and method (2026-12-17) replace values stored before them, once. */
const GOAL_REVISED_AT = '2026-12-17T07:00:00.000Z'
/** Cycles saved before this ended by waist; they become weight cycles, once. */
const WEIGHT_CYCLE_AT = '2026-12-17T12:00:00.000Z'

export type GoalDefinition = {
  text: string
  shoulderWaistTarget: number
  /** Storage path of the optional anchor photo. Never exported. */
  anchorPhoto: string | null
  /** Equipment items already added to `text` (1 = parallettes + liquid chalk), so a later deletion stays. */
  equipmentRev?: number
  updatedAt: string
}

/** Weights and pace of the active cycle; its name and start date live on GoalSettings. */
export type TrainingCycle = {
  startWeightKg: number
  /** The cycle ends when the 7-day average weight reaches this. */
  targetWeightKg: number
  /** Hard date to reach the target weight by; the pace is judged against it. */
  targetEndDate: string
  nextStep: string
  rateMinKg: number
  rateMaxKg: number
  /** Workouts that count as a successful week / the bonus on top of it. */
  weeklyBonusTarget: number
  updatedAt: string
}

/** The long road: from the start date, through the milestone, to the final target. */
export type BigPlan = {
  startDate: string
  milestoneDate: string
  targetDate: string
  updatedAt: string
}

export const PLAN_POINTS = [
  ['milestoneDate', 'אבן דרך'],
  ['targetDate', 'יעד סופי'],
] as const

/** What the milestone stands for; the final target's numbers are part of the goal settings. */
export const PLAN_MILESTONE = { weightKg: 77, bodyFatPct: 10 } as const

export type HabitCategory = 'training' | 'recovery' | 'nutrition' | 'health'

export const HABIT_CATEGORIES: readonly HabitCategory[] = ['training', 'recovery', 'nutrition', 'health']

export const HABIT_CATEGORY_META: Record<HabitCategory, { label: string; chip: string }> = {
  training: { label: 'אימון', chip: 'bg-blue-50 text-blue-700' },
  recovery: { label: 'התאוששות', chip: 'bg-cyan-50 text-cyan-700' },
  nutrition: { label: 'תזונה', chip: 'bg-emerald-50 text-emerald-700' },
  health: { label: 'בריאות', chip: 'bg-violet-50 text-violet-700' },
}

/** A fixed lifestyle habit: declarative only, no daily check and no reminders. */
export type LifeHabit = {
  id: string
  name: string
  amount: string
  trigger: string
  category: HabitCategory
  startDate: string
  archivedAt: string | null
  /** Optional training volume outside workouts, per side / leg. */
  muscle: string
  repsPerSide: number | null
  timesPerDay: number | null
  order: number
  deleted?: boolean
  updatedAt: string
}

/** Extras of one logged workout, keyed by the log id. */
export type WorkoutMeta = {
  minimal: boolean
  /** Retired check-in: old entries stay readable; nothing asks for it or shows it any more. */
  jointPain: boolean | null
  jointArea: string
  /** Actual duration when the start / end stamps cannot give it. */
  durationMin: number | null
  updatedAt: string
}

/** Manual choice for a calendar day: rest, or a specific workout of the sequence. */
export type DayChoice = { kind: 'rest' | 'workout'; dayId: string | null; updatedAt: string }

/** "Bad sleep / no motivation all week", keyed by the week's first day. */
export type WeekSignal = {
  lowWeek: boolean
  /** The user ran a deload in this week: the loaded-weeks count restarts. */
  deload: boolean
  updatedAt: string
}

/** The user's answer on a duplicate-name candidate: `from` becomes `to`, or stays separate. */
export type NameMerge = {
  from: string
  to: string
  status: 'merged' | 'separate'
  updatedAt: string
}

export type PhotoAngle = 'front' | 'side' | 'back'
export const PHOTO_ANGLES: readonly PhotoAngle[] = ['front', 'side', 'back']
export const PHOTO_ANGLE_LABELS: Record<PhotoAngle, string> = { front: 'קדימה', side: 'צד', back: 'גב' }

export type ProgressPhoto = {
  date: string
  angle: PhotoAngle
  path: string
  deleted?: boolean
  updatedAt: string
}

export type CoachState = {
  goal: GoalDefinition
  plan: BigPlan
  cycle: TrainingCycle
  habits: Record<string, LifeHabit>
  workoutMeta: Record<string, WorkoutMeta>
  dayChoices: Record<string, DayChoice>
  weekSignals: Record<string, WeekSignal>
  merges: Record<string, NameMerge>
  photos: Record<string, ProgressPhoto>
  /** Deleted workout logs (id → time), so another device never restores them. */
  deletedLogs: Record<string, { updatedAt: string }>
  /** Finished cycles (`entry: null` = deleted). */
  phases: Record<string, { entry: PhaseHistoryEntry | null; updatedAt: string }>
  /** Single sets logged from the plan screen, outside a full workout. */
  quickSets: Record<string, { set: SetLog; updatedAt: string }>
  /** Rest-day focus sessions, and their completed days keyed `session|date`. */
  focusSessions: Record<string, StoredFocusSession>
  focusDone: Record<string, FocusCompletion>
  focusTarget: { perWeek: number; updatedAt: string }
  weekStart: { day: number; updatedAt: string }
}

function seedHabit(
  n: number,
  input: Pick<LifeHabit, 'name' | 'amount' | 'trigger' | 'category'> &
    Partial<Pick<LifeHabit, 'muscle' | 'repsPerSide' | 'timesPerDay'>>,
): LifeHabit {
  return {
    id: `habit-seed-${n}`,
    muscle: '',
    repsPerSide: null,
    timesPerDay: null,
    ...input,
    startDate: '2026-12-16',
    archivedAt: null,
    order: n,
    updatedAt: EPOCH,
  }
}

const SEED_HABITS: readonly LifeHabit[] = [
  seedHabit(1, {
    name: 'הרמות עקב על רגל אחת',
    amount: '15 לכל רגל, ~3 פעמים ביום',
    trigger: 'אחרי כל ארוחה',
    category: 'training',
    muscle: 'שוקיים',
    repsPerSide: 15,
    timesPerDay: 3,
  }),
  seedHabit(2, {
    name: 'עמידה על רגל אחת',
    amount: 'דקה לכל רגל, פעמיים ביום',
    trigger: 'בצחצוח שיניים',
    category: 'training',
  }),
  seedHabit(3, {
    name: 'מקלחת קרה',
    amount: 'דקה אחת',
    trigger: 'בסוף המקלחת',
    category: 'recovery',
  }),
]

/** Name and follow-up of a cycle by its type, used when the user types nothing else. */
export const CYCLE_NAME: Record<Phase, string> = { bulk: 'עלייה איטית', cut: 'חיטוב קצר', maintain: 'שימור' }
export const CYCLE_NEXT_STEP: Record<Phase, string> = {
  bulk: 'חיטוב קצר (4–6 שבועות), ירידה של 2–2.5 ק"ג',
  cut: 'עלייה איטית חדשה, מדרגה אחת גבוה יותר',
  maintain: 'עלייה איטית חדשה',
}

const GOAL_EQUIPMENT_REV = 1

export function createDefaultCoach(): CoachState {
  return {
    goal: {
      text: GOAL_DEFINITION_SEED,
      shoulderWaistTarget: 1.6,
      anchorPhoto: null,
      equipmentRev: GOAL_EQUIPMENT_REV,
      updatedAt: EPOCH,
    },
    plan: { startDate: '2026-10-08', milestoneDate: '2028-12-31', targetDate: '2030-06-30', updatedAt: EPOCH },
    cycle: {
      startWeightKg: 71,
      targetWeightKg: 76,
      targetEndDate: '2027-04-15',
      nextStep: CYCLE_NEXT_STEP.bulk,
      rateMinKg: 0.1,
      rateMaxKg: 0.2,
      weeklyBonusTarget: 5,
      updatedAt: EPOCH,
    },
    habits: Object.fromEntries(SEED_HABITS.map((h) => [h.id, h])),
    workoutMeta: {},
    dayChoices: {},
    weekSignals: {},
    merges: {},
    photos: {},
    deletedLogs: {},
    phases: {},
    quickSets: {},
    focusSessions: Object.fromEntries(SEED_FOCUS_SESSIONS.map((s) => [s.id, s])),
    focusDone: {},
    focusTarget: { perWeek: DEFAULT_FOCUS_WEEKLY_TARGET, updatedAt: EPOCH },
    weekStart: { day: 0, updatedAt: EPOCH },
  }
}

// ---------------------------------------------------------------------------
// Parsing
// ---------------------------------------------------------------------------

type Raw = Record<string, unknown>

function obj(value: unknown): Raw {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Raw) : {}
}
function str(value: unknown, max: number, fallback = ''): string {
  return typeof value === 'string' ? value.slice(0, max) : fallback
}
function positive(value: unknown, fallback: number): number {
  const n = Number(value)
  return value != null && Number.isFinite(n) && n > 0 ? n : fallback
}
function positiveOrNull(value: unknown): number | null {
  const n = Number(value)
  return value != null && Number.isFinite(n) && n > 0 ? n : null
}
function stamp(value: unknown): string {
  return typeof value === 'string' && !Number.isNaN(Date.parse(value)) ? value : EPOCH
}
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
function dateKey(value: unknown, fallback: string): string {
  return typeof value === 'string' && DATE_RE.test(value) ? value : fallback
}
function parseMap<T>(raw: unknown, parse: (entry: Raw, key: string) => T | null): Record<string, T> {
  const out: Record<string, T> = {}
  for (const [key, value] of Object.entries(obj(raw))) {
    const parsed = parse(obj(value), key)
    if (parsed) out[key] = parsed
  }
  return out
}

function parseHabit(o: Raw, key: string): LifeHabit | null {
  const name = str(o.name, 120).trim()
  if (!name) return null
  return {
    id: key,
    name,
    amount: str(o.amount, 120),
    trigger: str(o.trigger, 120),
    category: HABIT_CATEGORIES.includes(o.category as HabitCategory) ? (o.category as HabitCategory) : 'health',
    startDate: dateKey(o.startDate, localDateKey()),
    archivedAt: typeof o.archivedAt === 'string' ? o.archivedAt : null,
    muscle: str(o.muscle, 40),
    repsPerSide: positiveOrNull(o.repsPerSide),
    timesPerDay: positiveOrNull(o.timesPerDay),
    order: Number.isFinite(Number(o.order)) ? Number(o.order) : 99,
    ...(o.deleted === true ? { deleted: true } : {}),
    updatedAt: stamp(o.updatedAt),
  }
}

function parseFocusExercise(raw: unknown, index: number): FocusExercise | null {
  const o = obj(raw)
  const name = str(o.name, 160).trim()
  if (!name) return null
  return {
    id: str(o.id, 80) || `ex-${index + 1}`,
    name,
    sets: Math.max(1, Math.round(positive(o.sets, 1))),
    repsOrDuration: str(o.repsOrDuration, 120),
    notes: str(o.notes, 500),
  }
}

function parseFocusSession(o: Raw, key: string): StoredFocusSession | null {
  const title = str(o.title, 80).trim()
  if (!title) return null
  const updatedAt = stamp(o.updatedAt)
  const single = updatedAt < SINGLE_FOCUS_AT ? SINGLE_FOCUS[key] : undefined
  return {
    id: key,
    skillTrackId: str(o.skillTrackId, 80),
    title,
    enabled: single ?? o.enabled !== false,
    exercises: (Array.isArray(o.exercises) ? o.exercises : []).flatMap((e, i) => parseFocusExercise(e, i) ?? []),
    ...(o.deleted === true ? { deleted: true } : {}),
    updatedAt,
  }
}

export function normalizeCoach(raw: unknown): CoachState {
  const base = createDefaultCoach()
  const o = obj(raw)
  const g = obj(o.goal)
  const c = obj(o.cycle)
  const p = obj(o.plan)
  // Only the revised plan has a target date.
  const old = p.targetDate == null && Boolean(o.goal ?? o.plan ?? o.cycle)
  const revised = (entry: Raw) => {
    const at = stamp(entry.updatedAt)
    return old && at < GOAL_REVISED_AT ? GOAL_REVISED_AT : at
  }
  // Only weight cycles have a target weight.
  const byWaist = c.targetWeightKg == null && Boolean(o.goal ?? o.plan ?? o.cycle)
  const weightCycle = (at: string) => (byWaist && at < WEIGHT_CYCLE_AT ? WEIGHT_CYCLE_AT : at)
  const goalText = typeof g.text !== 'string' ? base.goal.text : old ? withUpdatedGoal(g.text) : g.text
  const definition = withTrainingConstitution(byWaist ? withStairStepMethod(goalText) : goalText)
  const equipped = typeof g.equipmentRev === 'number' && g.equipmentRev >= GOAL_EQUIPMENT_REV
  const w = obj(o.weekStart)
  const f = obj(o.focusTarget)
  const day = Number(w.day)
  return {
    goal: {
      text: (equipped ? definition : withNewEquipment(definition)).slice(0, 20_000),
      shoulderWaistTarget: positive(g.shoulderWaistTarget, base.goal.shoulderWaistTarget),
      anchorPhoto: typeof g.anchorPhoto === 'string' ? g.anchorPhoto : null,
      equipmentRev: GOAL_EQUIPMENT_REV,
      updatedAt: weightCycle(revised(g)),
    },
    plan: old
      ? { ...base.plan, updatedAt: revised(p) }
      : {
          startDate: dateKey(p.startDate, base.plan.startDate),
          milestoneDate: dateKey(p.milestoneDate, base.plan.milestoneDate),
          targetDate: dateKey(p.targetDate, base.plan.targetDate),
          updatedAt: stamp(p.updatedAt),
        },
    cycle: {
      startWeightKg: positive(c.startWeightKg, base.cycle.startWeightKg),
      targetWeightKg: positive(c.targetWeightKg, base.cycle.targetWeightKg),
      targetEndDate: dateKey(c.targetEndDate, base.cycle.targetEndDate),
      nextStep: old || (byWaist && str(c.nextStep, 160).includes('מותן')) ? base.cycle.nextStep : str(c.nextStep, 160, base.cycle.nextStep),
      rateMinKg: old ? base.cycle.rateMinKg : positive(c.rateMinKg, base.cycle.rateMinKg),
      rateMaxKg: old ? base.cycle.rateMaxKg : positive(c.rateMaxKg, base.cycle.rateMaxKg),
      weeklyBonusTarget: Math.min(7, Math.round(positive(c.weeklyBonusTarget, base.cycle.weeklyBonusTarget))),
      updatedAt: weightCycle(revised(c)),
    },
    habits: { ...base.habits, ...parseMap(o.habits, parseHabit) },
    workoutMeta: parseMap(o.workoutMeta, (m) => ({
      minimal: m.minimal === true,
      jointPain: typeof m.jointPain === 'boolean' ? m.jointPain : null,
      jointArea: str(m.jointArea, 120),
      durationMin: positiveOrNull(m.durationMin),
      updatedAt: stamp(m.updatedAt),
    })),
    dayChoices: parseMap(o.dayChoices, (d, key) =>
      DATE_RE.test(key)
        ? {
            kind: d.kind === 'rest' ? 'rest' : 'workout',
            dayId: typeof d.dayId === 'string' ? d.dayId : null,
            updatedAt: stamp(d.updatedAt),
          }
        : null,
    ),
    weekSignals: parseMap(o.weekSignals, (s, key) =>
      DATE_RE.test(key) ? { lowWeek: s.lowWeek === true, deload: s.deload === true, updatedAt: stamp(s.updatedAt) } : null,
    ),
    merges: parseMap(o.merges, (m) => {
      const from = str(m.from, 160).trim()
      const to = str(m.to, 160).trim()
      if (!from || !to) return null
      return { from, to, status: m.status === 'merged' ? 'merged' : 'separate', updatedAt: stamp(m.updatedAt) }
    }),
    photos: parseMap(o.photos, (p) => {
      const path = str(p.path, 300)
      if (!path || typeof p.date !== 'string' || !DATE_RE.test(p.date)) return null
      if (!PHOTO_ANGLES.includes(p.angle as PhotoAngle)) return null
      return {
        date: p.date,
        angle: p.angle as PhotoAngle,
        path,
        ...(p.deleted === true ? { deleted: true } : {}),
        updatedAt: stamp(p.updatedAt),
      }
    }),
    deletedLogs: parseMap(o.deletedLogs, (d) => ({ updatedAt: stamp(d.updatedAt) })),
    phases: parseMap(o.phases, (p) => {
      const entry = p.entry && typeof p.entry === 'object' ? (p.entry as PhaseHistoryEntry) : null
      return { entry: entry && typeof entry.startDate === 'string' ? entry : null, updatedAt: stamp(p.updatedAt) }
    }),
    quickSets: parseMap(o.quickSets, (q, key) => {
      const s = obj(q.set)
      const name = str(s.exerciseName, 160).trim()
      if (!name || typeof s.loggedAt !== 'string' || Number.isNaN(Date.parse(s.loggedAt))) return null
      return {
        set: {
          id: key,
          exerciseId: str(s.exerciseId, 120),
          exerciseName: name,
          dayId: str(s.dayId, 120),
          weightKg: Number(s.weightKg) || 0,
          reps: Number(s.reps) || 0,
          rpe: Number(s.rpe) || 0,
          loggedAt: s.loggedAt,
        },
        updatedAt: stamp(q.updatedAt),
      }
    }),
    focusSessions: { ...base.focusSessions, ...parseMap(o.focusSessions, parseFocusSession) },
    focusDone: parseMap(o.focusDone, (d) => ({ done: d.done === true, updatedAt: stamp(d.updatedAt) })),
    focusTarget: {
      perWeek: Math.min(7, Math.max(1, Math.round(positive(f.perWeek, base.focusTarget.perWeek)))),
      updatedAt: stamp(f.updatedAt),
    },
    weekStart: {
      day: Number.isInteger(day) && day >= 0 && day <= 6 ? day : 0,
      updatedAt: stamp(w.updatedAt),
    },
  }
}

// ---------------------------------------------------------------------------
// Sync merge
// ---------------------------------------------------------------------------

function newer<T extends { updatedAt: string }>(a: T, b: T): T {
  return b.updatedAt > a.updatedAt ? b : a
}
function mergeMap<T extends { updatedAt: string }>(a: Record<string, T>, b: Record<string, T>): Record<string, T> {
  const out = { ...a }
  for (const [key, value] of Object.entries(b)) out[key] = out[key] ? newer(out[key]!, value) : value
  return out
}

export function mergeCoach(local: CoachState, remote: CoachState): CoachState {
  return {
    goal: newer(local.goal, remote.goal),
    plan: newer(local.plan, remote.plan),
    cycle: newer(local.cycle, remote.cycle),
    habits: mergeMap(local.habits, remote.habits),
    workoutMeta: mergeMap(local.workoutMeta, remote.workoutMeta),
    dayChoices: mergeMap(local.dayChoices, remote.dayChoices),
    weekSignals: mergeMap(local.weekSignals, remote.weekSignals),
    merges: mergeMap(local.merges, remote.merges),
    photos: mergeMap(local.photos, remote.photos),
    deletedLogs: mergeMap(local.deletedLogs, remote.deletedLogs),
    phases: mergeMap(local.phases, remote.phases),
    quickSets: mergeMap(local.quickSets, remote.quickSets),
    focusSessions: mergeMap(local.focusSessions, remote.focusSessions),
    focusDone: mergeMap(local.focusDone, remote.focusDone),
    focusTarget: newer(local.focusTarget, remote.focusTarget),
    weekStart: newer(local.weekStart, remote.weekStart),
  }
}

// ---------------------------------------------------------------------------
// Plan and cycle
// ---------------------------------------------------------------------------

/** "Day X of N" between the plan's start and the final target. */
export function planProgress(plan: BigPlan, today: string): { day: number; total: number } {
  const total = Math.max(1, daysBetween(plan.startDate, plan.targetDate))
  return { day: Math.max(0, Math.min(total, daysBetween(plan.startDate, today) + 1)), total }
}

/** Weigh-ins a 7-day average needs before it can end a cycle. */
export const CYCLE_MIN_WEIGH_INS = 4

export type CycleProgress = {
  current: number | null
  /** Kg still to go, in the direction of the target; 0 once it is reached. */
  remaining: number | null
  /** Share of the way from the start weight to the target, 0–1. */
  fraction: number
  reached: boolean
}

/** Where the cycle stands, by the 7-day average weight alone. */
export function cycleProgress(
  cycle: Pick<TrainingCycle, 'startWeightKg' | 'targetWeightKg'>,
  average: { avg: number | null; count: number },
): CycleProgress {
  if (average.avg == null) return { current: null, remaining: null, fraction: 0, reached: false }
  const span = cycle.targetWeightKg - cycle.startWeightKg
  const up = span >= 0
  // Compared as shown, to one decimal, so "76.0 / 76.0" always counts as reached.
  const current = Math.round(average.avg * 10) / 10
  const remaining = Math.max(0, Math.round((up ? cycle.targetWeightKg - current : current - cycle.targetWeightKg) * 10) / 10)
  return {
    current: average.avg,
    remaining,
    fraction: remaining === 0 ? 1 : span ? Math.max(0, Math.min(1, (average.avg - cycle.startWeightKg) / span)) : 0,
    reached: remaining === 0 && average.count >= CYCLE_MIN_WEIGH_INS,
  }
}

/** Kg from the straight line that still count as "on pace". */
export const PACE_TOLERANCE_KG = 0.35

/** The nutrition phase is the direction of the cycle, so the two can never disagree. */
export function cyclePhase(cycle: Pick<TrainingCycle, 'startWeightKg' | 'targetWeightKg'>): Phase {
  if (cycle.targetWeightKg > cycle.startWeightKg) return 'bulk'
  return cycle.targetWeightKg < cycle.startWeightKg ? 'cut' : 'maintain'
}

export type CyclePace = {
  totalDays: number
  daysLeft: number
  week: number
  weeks: number
  expectedKg: number
  /** Kg ahead (+) or behind (−) of the line, in the direction of the target; null without a weigh-in. */
  aheadKg: number | null
  status: 'on_pace' | 'ahead' | 'behind' | null
}

/** The cycle against the straight line from its start weight to the target on `targetEndDate`. */
export function cyclePace(
  cycle: Pick<TrainingCycle, 'startWeightKg' | 'targetWeightKg' | 'targetEndDate'>,
  startDate: string,
  average: number | null,
  today: string,
): CyclePace {
  const totalDays = Math.max(1, daysBetween(startDate, cycle.targetEndDate))
  const elapsed = Math.max(0, Math.min(totalDays, daysBetween(startDate, today)))
  const weeks = Math.ceil(totalDays / 7)
  const span = cycle.targetWeightKg - cycle.startWeightKg
  const expectedKg = cycle.startWeightKg + span * (elapsed / totalDays)
  const diff = average == null ? null : average - expectedKg
  const aheadKg = diff == null ? null : span < 0 ? -diff : diff
  return {
    totalDays,
    daysLeft: daysBetween(today, cycle.targetEndDate),
    week: Math.min(weeks, Math.floor(elapsed / 7) + 1),
    weeks,
    expectedKg,
    aheadKg,
    status:
      aheadKg == null
        ? null
        : Math.abs(aheadKg) <= PACE_TOLERANCE_KG + 1e-9
          ? 'on_pace'
          : aheadKg > 0
            ? 'ahead'
            : 'behind',
  }
}

/** One wording for the screens and the export. */
export function paceLabel(pace: CyclePace): string {
  if (pace.status == null || pace.aheadKg == null) return 'אין עדיין שקילות'
  if (pace.status === 'on_pace') return '✓ בקצב הנכון ליעד'
  const kg = Math.abs(pace.aheadKg).toFixed(1)
  return pace.status === 'ahead' ? `↑ מקדים ב-${kg} ק"ג מהמסלול` : `↓ מאחור ב-${kg} ק"ג מהמסלול`
}

/** What to do about the pace, for a gain or a cut. */
export function paceHint(pace: CyclePace, bulk: boolean): string | null {
  if (pace.status === 'ahead') return bulk ? 'כדאי להאט מעט: להוריד מנת פחמימה קטנה.' : 'הירידה מהירה מדי: להוסיף מעט אוכל.'
  if (pace.status === 'behind') return bulk ? 'כדאי להוסיף מעט אוכל ביום.' : 'כדאי להוריד מעט אוכל ביום.'
  return null
}

/** "עוד 119 ימים" / "היום" / "התאריך עבר לפני 3 ימים" */
export function daysLeftLabel(days: number): string {
  if (days > 1) return `עוד ${days} ימים`
  if (days === 1) return 'עוד יום אחד'
  if (days === 0) return 'היום'
  return days === -1 ? 'התאריך עבר אתמול' : `התאריך עבר לפני ${-days} ימים`
}

/** 2027-04-15 → 15.04.2027 */
export function formatFullDate(date: string): string {
  return date.split('-').reverse().join('.')
}

// ---------------------------------------------------------------------------
// Habits
// ---------------------------------------------------------------------------

export type LifeHabitInput = Pick<
  LifeHabit,
  'name' | 'amount' | 'trigger' | 'category' | 'muscle' | 'repsPerSide' | 'timesPerDay'
>

export function liveHabits(state: CoachState): LifeHabit[] {
  return Object.values(state.habits)
    .filter((h) => !h.deleted)
    .sort((a, b) => a.order - b.order || a.name.localeCompare(b.name, 'he'))
}

export function withHabit(state: CoachState, input: LifeHabitInput, id?: string): CoachState {
  const key = id ?? uid()
  const previous = state.habits[key]
  const order = previous?.order ?? Math.max(0, ...Object.values(state.habits).map((h) => h.order)) + 1
  return {
    ...state,
    habits: {
      ...state.habits,
      [key]: {
        startDate: previous?.startDate ?? localDateKey(),
        archivedAt: previous?.archivedAt ?? null,
        ...input,
        id: key,
        order,
        updatedAt: new Date().toISOString(),
      },
    },
  }
}

export function patchHabit(
  state: CoachState,
  id: string,
  patch: Partial<Pick<LifeHabit, 'archivedAt' | 'deleted'>>,
): CoachState {
  const habit = state.habits[id]
  if (!habit) return state
  return {
    ...state,
    habits: { ...state.habits, [id]: { ...habit, ...patch, updatedAt: new Date().toISOString() } },
  }
}

/** "נפח אימון מחוץ לאימונים: שוקיים ~45 חזרות לרגל ביום (~315 בשבוע)" */
export function outsideVolumeLine(habits: LifeHabit[]): string | null {
  const perMuscle = new Map<string, number>()
  for (const h of habits) {
    if (h.archivedAt || !h.muscle.trim() || !h.repsPerSide || !h.timesPerDay) continue
    const key = h.muscle.trim()
    perMuscle.set(key, (perMuscle.get(key) ?? 0) + h.repsPerSide * h.timesPerDay)
  }
  if (!perMuscle.size) return null
  const parts = [...perMuscle].map(([m, reps]) => `${m} ~${reps} חזרות לרגל ביום (~${reps * 7} בשבוע)`)
  return `נפח אימון מחוץ לאימונים: ${parts.join(' · ')}`
}

export function formatHabitsSection(state: CoachState): string {
  const all = liveHabits(state)
  const active = all.filter((h) => !h.archivedAt)
  const lines = ['## הרגלי אורח חיים קבועים']
  if (!active.length) lines.push('- אין הרגלים פעילים.')
  for (const h of active) {
    const when = h.trigger.trim() ? ` · מתי: ${h.trigger.trim()}` : ''
    lines.push(
      `- [${HABIT_CATEGORY_META[h.category].label}] ${h.name}: ${h.amount || 'ללא כמות'}${when} · מאז ${h.startDate}`,
    )
  }
  const volume = outsideVolumeLine(active)
  if (volume) lines.push(`- ${volume}`)
  return lines.join('\n')
}

/** Photos that are still stored, newest month first. */
export function livePhotos(state: CoachState): ProgressPhoto[] {
  return Object.values(state.photos)
    .filter((p) => !p.deleted)
    .sort((a, b) => b.date.localeCompare(a.date) || PHOTO_ANGLES.indexOf(a.angle) - PHOTO_ANGLES.indexOf(b.angle))
}

/**
 * One-time import of data that used to live only on this device: the week's
 * first day and custom habits. Ids are stable, so two devices never duplicate.
 */
export function importLocalOnlyData(
  state: CoachState,
  local: { weekStart: unknown; habits: unknown },
): CoachState {
  const now = new Date().toISOString()
  let next = state
  const day = Number(local.weekStart)
  if (Number.isInteger(day) && day > 0 && day <= 6 && state.weekStart.updatedAt === EPOCH) {
    next = { ...next, weekStart: { day, updatedAt: now } }
  }
  if (Array.isArray(local.habits)) {
    const habits = { ...next.habits }
    for (const row of local.habits) {
      const { id, label } = obj(row)
      if (typeof id !== 'string' || typeof label !== 'string' || !label.trim()) continue
      const key = `habit-old-${id}`
      if (habits[key]) continue
      const order = Math.max(0, ...Object.values(habits).map((h) => h.order)) + 1
      habits[key] = {
        id: key,
        name: label.trim().slice(0, 120),
        amount: '',
        trigger: '',
        category: 'health',
        startDate: localDateKey(),
        archivedAt: null,
        muscle: '',
        repsPerSide: null,
        timesPerDay: null,
        order,
        updatedAt: now,
      }
    }
    next = { ...next, habits }
  }
  return next
}
