import { getDeviceId } from './appStateSync'
import { isSupabaseConfigured, supabase } from './supabase'
import { isSyncCheckId } from './syncCheckId'
import type {
  FoodLogEntry,
  GoalSettings,
  MacroTargets,
  Phase,
  PhaseHistoryEntry,
  WeightEntry,
} from './types'
import { isPhase, todayKey, uid } from './types'
import { sevenDayAverage } from './weightAnalytics'

function dayStart(date: string) {
  const d = new Date(`${date}T00:00:00`)
  d.setHours(0, 0, 0, 0)
  return d
}

/** Inclusive day count between two YYYY-MM-DD dates (min 1). */
export function daysBetween(startDate: string, endDate: string) {
  const diff = Math.round(
    (dayStart(endDate).getTime() - dayStart(startDate).getTime()) / 86400000,
  )
  return Math.max(1, diff + 1)
}

export type PhaseSummary = Omit<PhaseHistoryEntry, 'id'>

export function summarizePhase(input: {
  phase: Phase
  goal: GoalSettings
  macroTargets: MacroTargets
  weightLogs: WeightEntry[]
  foodLogs: FoodLogEntry[]
  /** 7-day average the cycle opened with. */
  cycleTargetWeightKg?: number
  cycleTargetEndDate?: string
  cycleStartWeightKg?: number | null
  bodyLog?: readonly { date: string; waistCm: number | null }[]
  endDate?: string
}): PhaseSummary {
  const startDate = input.goal.startDate
  const endDate = input.endDate ?? todayKey()
  const inRange = (iso: string) => {
    const day = iso.slice(0, 10)
    return day >= startDate && day <= endDate
  }

  const weights = [...input.weightLogs].sort((a, b) =>
    a.loggedAt.localeCompare(b.loggedAt),
  )
  const weightsInRange = weights.filter((w) => inRange(w.loggedAt))
  const lastBefore = weights
    .filter((w) => w.loggedAt.slice(0, 10) < startDate)
    .at(-1)
  const round = (kg: number | null) => (kg == null ? null : Math.round(kg * 100) / 100)
  const startWeightKg =
    input.cycleStartWeightKg ??
    weightsInRange[0]?.weightKg ??
    lastBefore?.weightKg ??
    input.goal.startWeightKg ??
    null
  const endWeightKg = weightsInRange.length ? round(sevenDayAverage(weightsInRange, endDate).avg) : null
  const waists = [...(input.bodyLog ?? [])]
    .filter((e) => e.waistCm != null && e.date <= endDate)
    .sort((a, b) => a.date.localeCompare(b.date))
  const startWaist = waists.filter((e) => e.date <= startDate).at(-1) ?? waists[0]
  const endWaist = waists.at(-1)
  const fatsInRange = weightsInRange.filter((w) => w.bodyFatPct != null)
  const lastFatBefore = weights
    .filter((w) => w.loggedAt.slice(0, 10) < startDate && w.bodyFatPct != null)
    .at(-1)
  const startBodyFatPct =
    fatsInRange[0]?.bodyFatPct ?? lastFatBefore?.bodyFatPct ?? null
  const endBodyFatPct = fatsInRange.at(-1)?.bodyFatPct ?? null

  const caloriesByDay = new Map<string, number>()
  for (const f of input.foodLogs) {
    if (!inRange(f.loggedAt)) continue
    const day = f.loggedAt.slice(0, 10)
    caloriesByDay.set(day, (caloriesByDay.get(day) ?? 0) + f.calories)
  }
  const dailyTotals = [...caloriesByDay.values()]
  const avgCalories = dailyTotals.length
    ? Math.round(dailyTotals.reduce((a, b) => a + b, 0) / dailyTotals.length)
    : null

  return {
    phase: input.phase,
    startDate,
    endDate,
    plannedDays: input.cycleTargetEndDate
      ? Math.max(1, daysBetween(startDate, input.cycleTargetEndDate) - 1)
      : input.goal.totalDays,
    actualDays: daysBetween(startDate, endDate),
    name: input.goal.phaseName,
    startWeightKg,
    endWeightKg,
    startWaistCm: startWaist?.waistCm ?? null,
    endWaistCm: endWaist && endWaist !== startWaist ? endWaist.waistCm : null,
    startBodyFatPct,
    endBodyFatPct,
    avgCalories,
    targetWeightKg: input.cycleTargetWeightKg ?? input.goal.targetWeightKg,
    macroTargets: input.macroTargets,
    result: 'completed',
  }
}

export function createHistoryEntry(summary: PhaseSummary): PhaseHistoryEntry {
  return { ...summary, id: uid() }
}

type PhaseHistoryRow = {
  id: string
  device_id: string
  phase: string
  start_date: string
  end_date: string
  planned_days: number
  actual_days: number
  start_weight_kg: number | null
  end_weight_kg: number | null
  avg_calories: number | null
  target_weight_kg: number | null
  macro_targets: MacroTargets
}

function toRow(entry: PhaseHistoryEntry, deviceId: string): PhaseHistoryRow {
  return {
    id: entry.id,
    device_id: deviceId,
    phase: entry.phase,
    start_date: entry.startDate,
    end_date: entry.endDate,
    planned_days: entry.plannedDays,
    actual_days: entry.actualDays,
    start_weight_kg: entry.startWeightKg,
    end_weight_kg: entry.endWeightKg,
    avg_calories: entry.avgCalories,
    target_weight_kg: entry.targetWeightKg,
    macro_targets: entry.macroTargets,
  }
}

function fromRow(row: PhaseHistoryRow): PhaseHistoryEntry {
  const num = (v: number | string | null) => (v == null ? null : Number(v))
  return {
    id: row.id,
    phase: isPhase(row.phase) ? row.phase : 'bulk',
    startDate: row.start_date,
    endDate: row.end_date,
    plannedDays: Number(row.planned_days),
    actualDays: Number(row.actual_days),
    startWeightKg: num(row.start_weight_kg),
    endWeightKg: num(row.end_weight_kg),
    startBodyFatPct: num(
      (row as PhaseHistoryRow & { start_body_fat_pct?: number | null })
        .start_body_fat_pct ?? null,
    ),
    endBodyFatPct: num(
      (row as PhaseHistoryRow & { end_body_fat_pct?: number | null })
        .end_body_fat_pct ?? null,
    ),
    name:
      (row as PhaseHistoryRow & { name?: string | null }).name ?? undefined,
    result:
      (row as PhaseHistoryRow & { result?: PhaseHistoryEntry['result'] })
        .result ?? 'completed',
    avgCalories: num(row.avg_calories),
    targetWeightKg: num(row.target_weight_kg),
    macroTargets: row.macro_targets,
  }
}

export function sortHistory(entries: PhaseHistoryEntry[]) {
  return [...entries].sort((a, b) => a.startDate.localeCompare(b.startDate))
}

/** Returns null when Supabase or the phases_history table is unavailable. */
export async function pullPhaseHistory(): Promise<PhaseHistoryEntry[] | null> {
  if (!isSupabaseConfigured || !supabase) return null
  const { data, error } = await supabase.from('phases_history').select('*')
  if (error || !data) return null
  return (data as PhaseHistoryRow[]).filter((row) => !isSyncCheckId(row.id)).map(fromRow)
}

export async function pushPhaseHistory(
  entries: PhaseHistoryEntry[],
): Promise<boolean> {
  if (!isSupabaseConfigured || !supabase || entries.length === 0) return false
  const deviceId = getDeviceId()
  const { error } = await supabase
    .from('phases_history')
    .upsert(
      entries.map((e) => toRow(e, deviceId)),
      { onConflict: 'id' },
    )
  return !error
}

export async function deleteRemotePhaseHistory(id: string): Promise<boolean> {
  if (!isSupabaseConfigured || !supabase) return false
  const { error } = await supabase
    .from('phases_history')
    .delete()
    .eq('id', id)
  return !error
}
