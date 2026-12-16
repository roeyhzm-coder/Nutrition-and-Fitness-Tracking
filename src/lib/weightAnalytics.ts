/**
 * Bodyweight trend: 7-day averages, the weekly pace against the cycle's range
 * and the one action that follows from it. A single unusual week never triggers
 * an alarm; only two weeks in a row do.
 */

import type { Phase, WeightEntry } from './types'
import { localDateKey, parseLocalDateKey } from './types'
import { weightEntryDateKey } from './weightLog'

export type WeightTrendContext = {
  phaseType: Phase
  /** Range of the active bulk cycle, kg per week. */
  rateMinKg: number
  rateMaxKg: number
}

export type TrendStatus = 'on_track' | 'watch' | 'high' | 'low' | 'insufficient_data'

export type WeightTrend = {
  avg7d: number | null
  count7d: number
  weeklyRate: number | null
  prevWeeklyRate: number | null
  rateMin: number
  rateMax: number
  status: TrendStatus
  statusLabel: string
  action: string
  targetRateLabel: string
}

export const WEIGHT_DECISION_RULE =
  'קצב גבוה שבועיים ← להוריד מנת פחמימה קבועה אחת ביום. קצב נמוך שבועיים ← להוסיף מנה קבועה אחת.'

const STATUS_LABEL: Record<TrendStatus, string> = {
  on_track: 'בטווח',
  watch: 'שבוע אחד מחוץ לטווח',
  high: 'חריגה: קצב גבוה שבועיים',
  low: 'קצב נמוך שבועיים',
  insufficient_data: 'אין מספיק שקילות',
}

const ACTION: Record<TrendStatus, string> = {
  on_track: 'ממשיכים בלי שינוי.',
  watch: 'לא משנים כלום. בודקים שוב בשבוע הבא.',
  high: 'להוריד מנת פחמימה קבועה אחת ביום.',
  low: 'להוסיף מנה קבועה אחת ביום.',
  insufficient_data: 'צריך לפחות 4 שקילות בשבוע, שבועיים ברצף.',
}

/** A week needs this many weigh-ins for its average to count. */
const MIN_WEIGH_INS = 4
const MIN_PREVIOUS_WEIGH_INS = 3
/** Rounding slack, so 0.2504 kg is not "above 0.25". */
const EPS = 0.005

function rangeFor(ctx: WeightTrendContext): { min: number; max: number } {
  if (ctx.phaseType === 'cut') return { min: -0.65, max: -0.25 }
  if (ctx.phaseType === 'maintain') return { min: -0.2, max: 0.2 }
  return { min: ctx.rateMinKg, max: ctx.rateMaxKg }
}

function dayKeyOffset(from: string, daysBack: number): string {
  const d = parseLocalDateKey(from)
  d.setDate(d.getDate() - daysBack)
  return localDateKey(d)
}

/** Latest weigh-in per calendar day (prefer last entry of the day). */
function latestPerDay(logs: WeightEntry[]): Map<string, number> {
  const map = new Map<string, number>()
  const ordered = logs
    .filter((e) => e.weightKg > 0 && Number.isFinite(e.weightKg))
    .sort((a, b) => a.loggedAt.localeCompare(b.loggedAt))
  for (const e of ordered) map.set(weightEntryDateKey(e), e.weightKg)
  return map
}

/** Average of the 7 days that end `weeksBack` weeks before today. */
function weekAverage(byDay: Map<string, number>, today: string, weeksBack: number) {
  const values: number[] = []
  for (let ago = weeksBack * 7; ago < weeksBack * 7 + 7; ago++) {
    const w = byDay.get(dayKeyOffset(today, ago))
    if (w != null) values.push(w)
  }
  return {
    avg: values.length ? values.reduce((a, b) => a + b, 0) / values.length : null,
    count: values.length,
  }
}

function signed(value: number): string {
  return `${value > 0 ? '+' : ''}${value.toFixed(2)}`
}

export function computeWeightTrend(
  logs: WeightEntry[],
  ctx: WeightTrendContext,
  today = localDateKey(),
): WeightTrend {
  const byDay = latestPerDay(logs)
  const [curr, prev, older] = [0, 1, 2].map((w) => weekAverage(byDay, today, w)) as [
    ReturnType<typeof weekAverage>,
    ReturnType<typeof weekAverage>,
    ReturnType<typeof weekAverage>,
  ]
  const weeklyRate = curr.avg != null && prev.avg != null ? curr.avg - prev.avg : null
  const prevWeeklyRate = prev.avg != null && older.avg != null ? prev.avg - older.avg : null
  const { min, max } = rangeFor(ctx)

  let status: TrendStatus = 'insufficient_data'
  if (weeklyRate != null && curr.count >= MIN_WEIGH_INS && prev.count >= MIN_PREVIOUS_WEIGH_INS) {
    const high = (r: number) => r > max + EPS
    const low = (r: number) => r < min - EPS
    const prevUsable = prevWeeklyRate != null && older.count >= MIN_PREVIOUS_WEIGH_INS
    if (!high(weeklyRate) && !low(weeklyRate)) status = 'on_track'
    else if (prevUsable && high(weeklyRate) && high(prevWeeklyRate)) status = 'high'
    else if (prevUsable && low(weeklyRate) && low(prevWeeklyRate)) status = 'low'
    else status = 'watch'
  }

  return {
    avg7d: curr.avg,
    count7d: curr.count,
    weeklyRate,
    prevWeeklyRate,
    rateMin: min,
    rateMax: max,
    status,
    statusLabel: STATUS_LABEL[status],
    action: ACTION[status],
    targetRateLabel: `${signed(min)} עד ${signed(max)} ק"ג בשבוע`,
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
