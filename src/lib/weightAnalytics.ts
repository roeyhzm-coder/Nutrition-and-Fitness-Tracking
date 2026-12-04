/**
 * Phase-aware bodyweight trajectory: 7-day averages, weekly pace, plan deviation.
 */

import type { Phase, WeightEntry } from './types'
import { localDateKey, parseLocalDateKey } from './types'
import { weightEntryDateKey } from './weightLog'

export type WeightPhaseContext = {
  startWeight: number
  targetWeight: number
  startDate: string
  durationDays: number
  phaseType: Phase
}

export type TrajectoryStatus = 'on_track' | 'watch' | 'off_track' | 'insufficient_data'

export type WeightTrajectory = {
  avg7d: number | null
  count7d: number
  hasEnoughData: boolean
  prevAvg7d: number | null
  weeklyRate: number | null
  prevWeeklyRate: number | null
  expectedWeightToday: number | null
  deviationFromPlan: number | null
  status: TrajectoryStatus
  statusLabel: string
  targetRateLabel: string
}

const STATUS_LABEL: Record<TrajectoryStatus, string> = {
  on_track: 'במסלול ✓',
  watch: 'גבולי',
  off_track: 'חריגה',
  insufficient_data: 'נדרשות 4+ שקילות השבוע',
}

const TARGET_RATE: Record<Phase, string> = {
  bulk: '+0.15–0.40/שבוע',
  cut: '−0.65–−0.25/שבוע',
  maintain: '±0.20/שבוע',
}

function dayKeyOffset(from: string, daysBack: number): string {
  const d = parseLocalDateKey(from)
  d.setDate(d.getDate() - daysBack)
  return localDateKey(d)
}

/** Latest weigh-in per calendar day (prefer last entry of the day). */
function latestPerDay(logs: WeightEntry[]): Map<string, number> {
  const map = new Map<string, number>()
  const ordered = [...logs]
    .filter((e) => e.weightKg > 0 && Number.isFinite(e.weightKg))
    .sort((a, b) => a.loggedAt.localeCompare(b.loggedAt))
  for (const e of ordered) {
    map.set(weightEntryDateKey(e), e.weightKg)
  }
  return map
}

function averageInWindow(
  byDay: Map<string, number>,
  today: string,
  fromDaysAgo: number,
  toDaysAgo: number,
): { avg: number | null; count: number } {
  const values: number[] = []
  for (let ago = toDaysAgo; ago <= fromDaysAgo; ago++) {
    const key = dayKeyOffset(today, ago)
    const w = byDay.get(key)
    if (w != null) values.push(w)
  }
  if (!values.length) return { avg: null, count: 0 }
  return {
    avg: values.reduce((a, b) => a + b, 0) / values.length,
    count: values.length,
  }
}

export function expectedWeightOnDate(ctx: WeightPhaseContext, onDate = localDateKey()): number {
  const start = parseLocalDateKey(ctx.startDate)
  const on = parseLocalDateKey(onDate)
  const elapsed = Math.max(
    0,
    Math.round((on.getTime() - start.getTime()) / 86400000),
  )
  const t = Math.min(1, elapsed / Math.max(1, ctx.durationDays))
  return ctx.startWeight + (ctx.targetWeight - ctx.startWeight) * t
}

function classifyStatus(
  phase: Phase,
  weeklyRate: number | null,
  prevWeeklyRate: number | null,
  deviation: number | null,
  hasEnoughData: boolean,
): TrajectoryStatus {
  if (!hasEnoughData || weeklyRate == null) return 'insufficient_data'
  const absDev = deviation == null ? 0 : Math.abs(deviation)
  const prev = prevWeeklyRate

  if (phase === 'bulk') {
    if (
      (weeklyRate < 0 && prev != null && prev < 0) ||
      (weeklyRate > 0.55 && prev != null && prev > 0.55) ||
      weeklyRate > 0.75 ||
      absDev > 1.8
    ) {
      return 'off_track'
    }
    if (weeklyRate >= 0.15 && weeklyRate <= 0.4 && absDev <= 1.5) return 'on_track'
    return 'watch'
  }

  if (phase === 'cut') {
    if (
      (weeklyRate > 0 && prev != null && prev > 0) ||
      weeklyRate < -0.9 ||
      absDev > 1.8
    ) {
      return 'off_track'
    }
    if (weeklyRate >= -0.65 && weeklyRate <= -0.25 && absDev <= 1.5) return 'on_track'
    return 'watch'
  }

  // maintain
  if (Math.abs(weeklyRate) > 0.5 || absDev > 1.5) return 'off_track'
  if (Math.abs(weeklyRate) <= 0.2 && absDev <= 1.2) return 'on_track'
  return 'watch'
}

export function computeWeightTrajectory(
  logs: WeightEntry[],
  ctx: WeightPhaseContext,
  today = localDateKey(),
): WeightTrajectory {
  const byDay = latestPerDay(logs)
  // Last 7 calendar days inclusive of today → days ago 0..6
  const curr = averageInWindow(byDay, today, 6, 0)
  // Previous week: days ago 7..13
  const prev = averageInWindow(byDay, today, 13, 7)
  // Week before that: 14..20
  const older = averageInWindow(byDay, today, 20, 14)

  const weeklyRate =
    curr.avg != null && prev.avg != null ? curr.avg - prev.avg : null
  const prevWeeklyRate =
    prev.avg != null && older.avg != null ? prev.avg - older.avg : null

  const expected =
    Number.isFinite(ctx.startWeight) && Number.isFinite(ctx.targetWeight)
      ? expectedWeightOnDate(ctx, today)
      : null
  const deviation =
    curr.avg != null && expected != null ? curr.avg - expected : null
  const hasEnoughData = curr.count >= 4
  const status = classifyStatus(
    ctx.phaseType,
    weeklyRate,
    prevWeeklyRate,
    deviation,
    hasEnoughData,
  )

  return {
    avg7d: curr.avg,
    count7d: curr.count,
    hasEnoughData,
    prevAvg7d: prev.avg,
    weeklyRate,
    prevWeeklyRate,
    expectedWeightToday: expected,
    deviationFromPlan: deviation,
    status,
    statusLabel: STATUS_LABEL[status],
    targetRateLabel: TARGET_RATE[ctx.phaseType],
  }
}

/** localStorage key for the dismissible Saturday weekly check-in banner. */
export function saturdayCheckinDismissKey(weekSaturday: string) {
  return `tn.weightSaturdayCheckin.dismissed.${weekSaturday}`
}

/** YYYY-MM-DD of the Saturday of the week containing `dateKey` (Sun-start week). */
export function saturdayOfWeek(dateKey = localDateKey()): string {
  const d = parseLocalDateKey(dateKey)
  const day = d.getDay() // 0 Sun … 6 Sat
  const toSat = (6 - day + 7) % 7
  d.setDate(d.getDate() + toSat)
  return localDateKey(d)
}
