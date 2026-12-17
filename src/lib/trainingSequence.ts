/**
 * Training sequence: the single source of truth for "which workout is next".
 * The active program holds an ordered list of workouts; the next workout is the
 * one after the last workout performed, whatever the weekday. A manual choice
 * (another workout, or rest) overrides a single date. Routines, the dashboard,
 * the workouts page and the AI export all read the day type from here.
 */

import { workoutPerformedOn } from './caloriesBurned'
import type { DayChoice } from './coach'
import { dayAllExercises, localDateKey, parseLocalDateKey, type WorkoutDay, type WorkoutLog } from './types'
import { blockNumberInName } from './workoutNames'
import { parseDayMark, type ConsistencyDayMarks } from './weeklyConsistency'

export type WorkoutKind = 'pull' | 'push' | 'combo'
export type DayType = WorkoutKind | 'rest'

export const DAY_TYPE_LABELS: Record<DayType, string> = {
  pull: 'משיכה',
  push: 'דחיפה ורגליים',
  combo: 'משולב',
  rest: 'מנוחה',
}

export const MINI_SESSION_PREFIX = 'מיני-סשן'
/** More training days in a row than this triggers a soft warning. */
export const MAX_TRAINING_STREAK = 3

/** Rest-day mini-sessions are logged but never count as a workout. */
export function isMiniSession(name: string): boolean {
  return name.trim().startsWith(MINI_SESSION_PREFIX)
}

/** Type of a workout by its name (legacy names like "משיכה 3" included). */
export function workoutKindOf(name: string): WorkoutKind | null {
  if (isMiniSession(name)) return null
  if (/משולב|combo|full\s*body/i.test(name)) return 'combo'
  if (/דחיפה|רגליים|push|legs?\b/i.test(name)) return 'push'
  if (/משיכה|pull/i.test(name)) return 'pull'
  return null
}

export function dayWorkoutName(day: WorkoutDay): string {
  return day.sessions.map((s) => s.name).join(' + ') || day.focus || day.title
}

export function dayKind(day: WorkoutDay): WorkoutKind | null {
  return workoutKindOf(dayWorkoutName(day)) ?? workoutKindOf(day.focus ?? '')
}

/** Training slots of the program in order (rest slots are only spacers). */
export function sequenceDays(days: WorkoutDay[] | null | undefined): WorkoutDay[] {
  return [...(days ?? [])]
    .filter((d) => !d.isRest && dayAllExercises(d).length > 0)
    .sort((a, b) => a.dayNumber - b.dayNumber)
}

export type SequenceInput = {
  days: WorkoutDay[] | null | undefined
  logs: WorkoutLog[]
  marks?: ConsistencyDayMarks
  choices?: Record<string, DayChoice>
}

type Session = { date: string; name: string }

/** Performed workouts, oldest first: logs, plus days ticked by hand without a log. */
function performedSessions({ logs, marks }: SequenceInput): Session[] {
  const out: (Session & { at: string })[] = []
  const logged = new Set<string>()
  for (const log of logs) {
    if (isMiniSession(log.workoutName)) continue
    const date = workoutPerformedOn(log)
    logged.add(date)
    out.push({ date, name: log.workoutName, at: log.completedAt })
  }
  for (const [date, raw] of Object.entries(marks ?? {})) {
    const mark = parseDayMark(raw)
    if (!mark?.done || logged.has(date)) continue
    const name = mark.workoutName ?? ''
    if (isMiniSession(name)) continue
    out.push({ date, name, at: '' })
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.at.localeCompare(b.at))
}

function cleaned(name: string): string {
  return name.normalize('NFKC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('he')
}

/** Position of a performed workout in the sequence: exact name, else first of its type (same block only). */
function positionOf(sequence: WorkoutDay[], name: string): number {
  const exact = sequence.findIndex((d) => cleaned(dayWorkoutName(d)) === cleaned(name))
  if (exact >= 0) return exact
  // A workout of an earlier block: a new block starts from its first workout.
  const block = blockNumberInName(name)
  if (block != null && sequence.some((d) => (blockNumberInName(dayWorkoutName(d)) ?? block) !== block)) return -1
  const kind = workoutKindOf(name)
  return kind ? sequence.findIndex((d) => dayKind(d) === kind) : -1
}

function nextAfter(sequence: WorkoutDay[], sessions: Session[], before: string): WorkoutDay | null {
  if (!sequence.length) return null
  for (let i = sessions.length - 1; i >= 0; i--) {
    const s = sessions[i]!
    if (s.date >= before) continue
    const at = positionOf(sequence, s.name)
    if (at >= 0) return sequence[(at + 1) % sequence.length]!
  }
  return sequence[0]!
}

export type DayPlanInfo = {
  date: string
  type: DayType
  /** Planned (or performed) workout of the sequence; null on a rest day. */
  day: WorkoutDay | null
  /** Workout that waits next in the sequence, also on a rest day. */
  next: WorkoutDay | null
  source: 'done' | 'choice' | 'sequence'
}

/** Plan of one date: performed workout, else the manual choice, else the next in line. */
export function planForDate(input: SequenceInput, date = localDateKey()): DayPlanInfo {
  const sequence = sequenceDays(input.days)
  const sessions = performedSessions(input)
  const next = nextAfter(sequence, sessions, date)
  const done = sessions.filter((s) => s.date === date).at(-1)
  if (done) {
    const at = positionOf(sequence, done.name)
    return {
      date,
      type: workoutKindOf(done.name) ?? 'push',
      day: at >= 0 ? sequence[at]! : null,
      next: at >= 0 ? sequence[(at + 1) % sequence.length]! : next,
      source: 'done',
    }
  }
  const choice = input.choices?.[date]
  if (choice?.kind === 'rest') return { date, type: 'rest', day: null, next, source: 'choice' }
  const chosen = choice?.dayId ? sequence.find((d) => d.id === choice.dayId) : undefined
  const day = chosen ?? next
  return {
    date,
    type: day ? (dayKind(day) ?? 'push') : 'rest',
    day,
    next: day,
    source: chosen ? 'choice' : 'sequence',
  }
}

function shiftDate(date: string, by: number): string {
  const d = parseLocalDateKey(date)
  d.setDate(d.getDate() + by)
  return localDateKey(d)
}

/** Soft, non-blocking scheduling hints for doing `day` on `date`. */
export function sequenceWarnings(input: SequenceInput, day: WorkoutDay | null, date = localDateKey()): string[] {
  if (!day) return []
  const sessions = performedSessions(input).filter((s) => s.date < date)
  const dates = new Set(sessions.map((s) => s.date))
  const out: string[] = []
  let streak = 0
  while (dates.has(shiftDate(date, -1 - streak))) streak++
  if (streak >= MAX_TRAINING_STREAK) {
    out.push(`כבר ${streak} ימי אימון ברצף. מומלץ יום מנוחה היום.`)
  }
  const kind = dayKind(day)
  const yesterday = shiftDate(date, -1)
  if (kind === 'pull' && sessions.some((s) => s.date === yesterday && workoutKindOf(s.name) === 'pull')) {
    out.push('אתמול היה אימון משיכה כבד. עדיף לא לעשות שניים בימים צמודים.')
  }
  if (kind === 'combo' && input.choices?.[shiftDate(date, 1)]?.kind !== 'rest') {
    out.push('עדיף לעשות את המשולב יום לפני מנוחה.')
  }
  return out
}

/** "משיכה A3 ← דחיפה A3 ← …" */
export function sequenceLine(days: WorkoutDay[] | null | undefined): string {
  return sequenceDays(days).map(dayWorkoutName).join(' ← ')
}
