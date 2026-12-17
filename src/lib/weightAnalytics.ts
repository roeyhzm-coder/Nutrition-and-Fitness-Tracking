/**
 * Bodyweight trend: 7-day averages, the weekly pace against the cycle's range
 * and the one action that follows from it. A single unusual week never triggers
 * an alarm; only two weeks in a row do.
 */

import type { Phase, WeightEntry } from './types'
import { localDateKey, parseLocalDateKey } from './types'
import type { ConsistencyWeekNotes } from './weeklyConsistency'
import { weightEntryDateKey } from './weightLog'

export type WeightTrendContext = {
  phaseType: Phase
  /** Range of the active bulk cycle, kg per week. */
  rateMinKg: number
  rateMaxKg: number
  /** Weekly notes keyed by the week's first day; a week marked as sick pauses advice. */
  weekNotes?: ConsistencyWeekNotes
}

export type TrendStatus = 'on_track' | 'watch' | 'high' | 'low' | 'rebound' | 'insufficient_data'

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
  /** Why this action (or no action) is shown. */
  reason: string
  targetRateLabel: string
}

/** The user's rule, with the healthy pace of the current cycle. */
export const weightDecisionRule = (rate: { rateMinKg: number; rateMaxKg: number }): string =>
  `קצב תקין בעלייה: ${rate.rateMinKg.toFixed(2)}–${rate.rateMaxKg.toFixed(2)} ק"ג בשבוע. קצב גבוה שבועיים ברצף ← להוריד מנת פחמימה קבועה אחת ביום. קצב נמוך שבועיים ברצף ← להוסיף מנה קבועה אחת. אחרי ירידה של יותר מ-1 ק"ג בממוצע 7 ימים או שבוע מחלה בשלושת השבועות האחרונים ← אין פעולה.`

const STATUS_LABEL: Record<TrendStatus, string> = {
  on_track: 'בטווח',
  watch: 'שבוע אחד מחוץ לטווח',
  high: 'חריגה: קצב גבוה שבועיים',
  low: 'קצב נמוך שבועיים',
  rebound: 'חזרה למשקל אחרי ירידה',
  insufficient_data: 'אין מספיק שקילות',
}

const ACTION: Record<TrendStatus, string> = {
  on_track: 'ממשיכים בלי שינוי.',
  watch: 'לא משנים כלום. בודקים שוב בשבוע הבא.',
  high: 'להוריד מנת פחמימה קבועה אחת ביום.',
  low: 'להוסיף מנה קבועה אחת ביום.',
  rebound: 'אין פעולה.',
  insufficient_data: 'צריך לפחות 4 שקילות בשבוע, שבועיים ברצף.',
}

/** A week needs this many weigh-ins for its average to count. */
const MIN_WEIGH_INS = 4
const MIN_PREVIOUS_WEIGH_INS = 3
/** Rounding slack, so 0.2004 kg is not "above 0.20". */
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

/** Average of the 7 days that end `daysBack` days before today. */
function averageEnding(byDay: Map<string, number>, today: string, daysBack: number) {
  const values: number[] = []
  for (let ago = daysBack; ago < daysBack + 7; ago++) {
    const w = byDay.get(dayKeyOffset(today, ago))
    if (w != null) values.push(w)
  }
  return {
    avg: values.length ? values.reduce((a, b) => a + b, 0) / values.length : null,
    count: values.length,
  }
}

/** Average of the 7 days that end `weeksBack` weeks before today. */
const weekAverage = (byDay: Map<string, number>, today: string, weeksBack: number) => averageEnding(byDay, today, weeksBack * 7)

/** A drop above this inside the window means the weight is still coming back. */
const REBOUND_DROP_KG = 1
const REBOUND_WINDOW_DAYS = 21
const SICK_WORDS = new Set(['חולה', 'חולים', 'חליתי', 'מחלה', 'מחלת', 'חום', 'שפעת', 'קורונה', 'וירוס', 'הצטננות', 'צינון', 'sick', 'ill', 'flu', 'covid'])

function shortDate(key: string): string {
  return `${Number(key.slice(8, 10))}.${Number(key.slice(5, 7))}`
}

function isSickNote(text: string): boolean {
  return text
    .toLowerCase()
    .split(/[^\p{L}]+/u)
    .some((w) => SICK_WORDS.has(w) || SICK_WORDS.has(w.replace(/^[הובל]/, '')))
}

/**
 * Largest fall between two 7-day averages, both made only of days inside the
 * window. Single weigh-ins are never compared: a daily swing is not a drop.
 */
function largestAverageDrop(byDay: Map<string, number>, today: string) {
  let peak: { date: string; kg: number } | null = null
  let drop: { kg: number; from: string; to: string } | null = null
  for (let ago = REBOUND_WINDOW_DAYS - 7; ago >= 0; ago--) {
    const { avg: kg, count } = averageEnding(byDay, today, ago)
    if (kg == null || count < MIN_PREVIOUS_WEIGH_INS) continue
    const date = dayKeyOffset(today, ago)
    if (!peak || kg >= peak.kg) peak = { date, kg }
    else if (peak.kg - kg > (drop?.kg ?? 0)) drop = { kg: peak.kg - kg, from: peak.date, to: date }
  }
  return drop
}

/** Why advice is paused, or null when nothing in the last three weeks explains the pace. */
function reboundReason(byDay: Map<string, number>, notes: ConsistencyWeekNotes | undefined, today: string): string | null {
  const from = dayKeyOffset(today, REBOUND_WINDOW_DAYS - 1)
  const sick = Object.entries(notes ?? {})
    .filter(([start, note]) => start <= today && dayKeyOffset(start, -6) >= from && isSickNote(note.text))
    .map(([start]) => start)
    .sort()
    .at(-1)
  const drop = largestAverageDrop(byDay, today)
  const parts = [
    sick ? `השבוע של ${shortDate(sick)} סומן כמחלה` : '',
    drop && drop.kg > REBOUND_DROP_KG + EPS
      ? `ממוצע 7 הימים ירד ב-${drop.kg.toFixed(1)} ק"ג בין ${shortDate(drop.from)} ל-${shortDate(drop.to)}`
      : '',
  ].filter(Boolean)
  return parts.length ? `${parts.join(', ו')}. הקצב בשלושת השבועות האחרונים לא מעיד על התזונה.` : null
}

function signed(value: number): string {
  return `${value > 0 ? '+' : ''}${value.toFixed(2)}`
}

/**
 * 7-day average ending at `asOf`. Without a weigh-in in those days, the last
 * 7-day average that exists before it.
 */
export function sevenDayAverage(logs: WeightEntry[], asOf: string): { avg: number | null; count: number } {
  const byDay = latestPerDay(logs)
  const now = averageEnding(byDay, asOf, 0)
  if (now.count) return now
  const last = [...byDay.keys()].filter((day) => day <= asOf).sort().at(-1)
  return last ? averageEnding(byDay, last, 0) : now
}

/** The two dashboard numbers: this week's average and its change from the week before. */
export function weeklyWeightChange(logs: WeightEntry[], today: string): { average: number | null; change: number | null } {
  const byDay = latestPerDay(logs)
  const average = weekAverage(byDay, today, 0).avg
  const previous = weekAverage(byDay, today, 1).avg
  return { average, change: average != null && previous != null ? average - previous : null }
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
  // A cut is meant to go down, so a drop there is not something to recover from.
  const rebound = ctx.phaseType === 'cut' ? null : reboundReason(byDay, ctx.weekNotes, today)
  if (rebound && status !== 'insufficient_data') status = 'rebound'

  const range = `${signed(min)} עד ${signed(max)}`
  const pace = weeklyRate == null ? '' : signed(weeklyRate)
  const reason: Record<TrendStatus, string> = {
    on_track: `הקצב השבועי ${pace} ק"ג נמצא בטווח ${range}.`,
    watch: `הקצב השבועי ${pace} ק"ג מחוץ לטווח ${range}, אבל רק שבוע אחד. המלצה מופיעה אחרי שבועיים ברצף.`,
    high: `שבועיים ברצף מעל ${signed(max)} ק"ג: ${signed(prevWeeklyRate ?? 0)} ואז ${pace}.`,
    low: `שבועיים ברצף מתחת ל-${signed(min)} ק"ג: ${signed(prevWeeklyRate ?? 0)} ואז ${pace}.`,
    rebound: rebound ?? '',
    insufficient_data: `יש ${curr.count} שקילות ב-7 הימים האחרונים ו-${prev.count} ב-7 שלפניהם.`,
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
    reason: reason[status],
    targetRateLabel: `${signed(min)} עד ${signed(max)} ק"ג בשבוע`,
  }
}
