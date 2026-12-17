/**
 * Deload by signals instead of fixed weeks: two of three signals, or 8 loaded
 * weeks in a row without any. The block's benchmark week is not affected.
 */

import { estimated1Rm, pickBestSet, strengthKey } from './blockStrength'
import { workoutPerformedOn } from './caloriesBurned'
import type { WeekSignal, WorkoutMeta } from './coach'
import { isMiniSession, workoutKindOf } from './trainingSequence'
import { localDateKey, parseLocalDateKey, type WorkoutLog } from './types'
import { startOfCalendarWeek, type WeekStartDay } from './weeklyConsistency'

/** Drops are compared only inside the current prescription (older loads followed another plan). */
const PRESCRIPTION_START = '2026-12-16'
export const LOADED_WEEKS_LIMIT = 8
const DROP_WINDOW_DAYS = 21
const PAIN_WINDOW_DAYS = 14
const DAY_MS = 86_400_000

export type DeloadInput = {
  logs: WorkoutLog[]
  meta: Record<string, WorkoutMeta>
  weekSignals: Record<string, WeekSignal>
  weekStartsOn: WeekStartDay
  blockStart: string
  today?: string
}

export type DeloadStatus = {
  drops: string[]
  dropSignal: boolean
  painSignal: boolean
  painAreas: string[]
  lowWeekSignal: boolean
  signals: number
  loadedWeeks: number
  deloadThisWeek: boolean
  recommend: boolean
  reason: string
}

function daysBetween(from: string, to: string): number {
  return Math.round((parseLocalDateKey(to).getTime() - parseLocalDateKey(from).getTime()) / DAY_MS)
}

export function weekKeyOf(date: string, weekStartsOn: WeekStartDay, weeksBack = 0): string {
  const d = startOfCalendarWeek(parseLocalDateKey(date), weekStartsOn)
  d.setDate(d.getDate() - weeksBack * 7)
  return localDateKey(d)
}

/** Exercises whose best set fell in both of the last two sessions compared with the one before. */
function droppingExercises(input: DeloadInput, today: string): string[] {
  const series = new Map<string, { name: string; points: { date: string; score: number }[] }>()
  const logs = input.logs
    .filter((l) => {
      const date = workoutPerformedOn(l)
      return (
        date >= PRESCRIPTION_START &&
        date <= today &&
        !isMiniSession(l.workoutName) &&
        workoutKindOf(l.workoutName) !== 'combo' &&
        !input.meta[l.id]?.minimal
      )
    })
    .sort((a, b) => workoutPerformedOn(a).localeCompare(workoutPerformedOn(b)))
  for (const log of logs) {
    for (const ex of log.exercises) {
      if (ex.fixedPrescription) continue
      const best = pickBestSet(ex.sets)
      if (!best) continue
      const score = estimated1Rm(best.weightKg ?? 0, best.reps) || best.reps
      const key = strengthKey(ex.name)
      const row = series.get(key) ?? { name: ex.name, points: [] }
      row.points.push({ date: workoutPerformedOn(log), score })
      series.set(key, row)
    }
  }
  return [...series.values()].flatMap(({ name, points }) => {
    const [base, a, b] = points.slice(-3)
    if (!base || !a || !b || daysBetween(b.date, today) > DROP_WINDOW_DAYS) return []
    return a.score < base.score && b.score < base.score ? [name] : []
  })
}

/**
 * Pain reported in the latest workouts in a row, at least 48 hours apart.
 * Pain is only ever reported by choice, so a workout without a report means no pain.
 */
function jointPain(input: DeloadInput, today: string): { signal: boolean; areas: string[] } {
  const workouts = input.logs
    .filter((l) => !isMiniSession(l.workoutName) || input.meta[l.id]?.jointPain)
    .map((l) => {
      const m = input.meta[l.id]
      return { date: workoutPerformedOn(l), pain: m?.jointPain === true, area: m?.jointArea ?? '' }
    })
    .filter((a) => a.date <= today && daysBetween(a.date, today) <= PAIN_WINDOW_DAYS)
    .sort((a, b) => b.date.localeCompare(a.date))
  const streak: typeof workouts = []
  for (const a of workouts) {
    if (!a.pain) break
    streak.push(a)
  }
  const signal = streak.length >= 2 && daysBetween(streak.at(-1)!.date, streak[0]!.date) >= 2
  return { signal, areas: [...new Set(streak.map((a) => a.area).filter(Boolean))] }
}

export function deloadStatus(input: DeloadInput): DeloadStatus {
  const today = input.today ?? localDateKey()
  const thisWeek = weekKeyOf(today, input.weekStartsOn)
  const lastWeek = weekKeyOf(today, input.weekStartsOn, 1)
  const drops = droppingExercises(input, today)
  const pain = jointPain(input, today)
  const dropSignal = drops.length >= 2
  const lowWeekSignal = [thisWeek, lastWeek].some((k) => input.weekSignals[k]?.lowWeek)
  const signals = [dropSignal, pain.signal, lowWeekSignal].filter(Boolean).length

  const lastDeload = Object.entries(input.weekSignals)
    .filter(([k, s]) => s.deload && k <= thisWeek)
    .map(([k]) => k)
    .sort()
    .at(-1)
  const trainedWeeks = new Set(
    input.logs
      .filter((l) => !isMiniSession(l.workoutName) && workoutPerformedOn(l) >= input.blockStart)
      .map((l) => weekKeyOf(workoutPerformedOn(l), input.weekStartsOn)),
  )
  const loadedWeeks = [...trainedWeeks].filter((k) => k < thisWeek && (!lastDeload || k > lastDeload)).length
  const deloadThisWeek = input.weekSignals[thisWeek]?.deload === true
  const deloadRecently = deloadThisWeek || input.weekSignals[lastWeek]?.deload === true
  const bySignals = signals >= 2
  const byWeeks = loadedWeeks >= LOADED_WEEKS_LIMIT
  return {
    drops,
    dropSignal,
    painSignal: pain.signal,
    painAreas: pain.areas,
    lowWeekSignal,
    signals,
    loadedWeeks,
    deloadThisWeek,
    recommend: !deloadRecently && (bySignals || byWeeks),
    reason: bySignals ? `${signals} מתוך 3 סימנים הופיעו` : byWeeks ? `${loadedWeeks} שבועות עמוסים ברצף` : '',
  }
}

/** Export section: signals and joint-pain reports of the last four weeks. */
export function formatDeloadSection(input: DeloadInput): string {
  const today = input.today ?? localDateKey()
  const s = deloadStatus(input)
  const yes = (v: boolean) => (v ? 'כן' : 'לא')
  const lines = [
    '## סימני דילואד וכאבי מפרקים',
    '- כלל: דילואד כשמופיעים 2 מתוך 3 סימנים. בלי סימנים: אחרי 8 שבועות עמוסים. השבוע האחרון בבלוק נשאר שבוע מבחנים.',
    `- ירידה בסט העליון בשני אימונים ברצף ביותר מתרגיל אחד: ${yes(s.dropSignal)}${s.drops.length ? ` (${s.drops.join(', ')})` : ''}`,
    `- כאב מפרק מעל 48 שעות: ${yes(s.painSignal)}${s.painAreas.length ? ` (${s.painAreas.join(', ')})` : ''}`,
    `- שינה גרועה או חוסר מוטיבציה במשך שבוע: ${yes(s.lowWeekSignal)}`,
    `- שבועות עמוסים מאז תחילת הבלוק או הדילואד האחרון: ${s.loadedWeeks}`,
    `- המלצה: ${s.deloadThisWeek ? 'השבוע הוא שבוע דילואד' : s.recommend ? `דילואד השבוע (${s.reason})` : 'להמשיך כרגיל'}`,
  ]
  const pains = input.logs
    .filter((l) => input.meta[l.id]?.jointPain === true && daysBetween(workoutPerformedOn(l), today) <= 28)
    .sort((a, b) => workoutPerformedOn(b).localeCompare(workoutPerformedOn(a)))
  for (const l of pains) {
    lines.push(`- דיווח כאב ${workoutPerformedOn(l)} (${l.workoutName}): ${input.meta[l.id]!.jointArea || 'לא צוין איפה'}`)
  }
  if (!pains.length) lines.push('- לא דווח כאב מפרק בארבעת השבועות האחרונים.')
  return lines.join('\n')
}
