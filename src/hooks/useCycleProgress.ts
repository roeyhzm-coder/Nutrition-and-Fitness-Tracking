import { useMemo } from 'react'
import { useAppData } from '../context/AppDataContext'
import { cycleProgress, CYCLE_NAME } from '../lib/coach'
import { sevenDayAverage } from '../lib/weightAnalytics'
import { currentWeekNumber } from '../lib/weeklyConsistency'
import { useTodayKey } from './useTodayKey'

/** The running cycle, judged by the 7-day average weight. Shared by the dashboard and the profile. */
export function useCycleProgress() {
  const { goal, phase, coach, weightLogs, weekStartsOn } = useAppData()
  const today = useTodayKey()
  const { cycle } = coach
  const progress = useMemo(() => cycleProgress(cycle, sevenDayAverage(weightLogs, today)), [cycle, weightLogs, today])
  return {
    cycle,
    progress,
    name: goal.phaseName.trim() || CYCLE_NAME[phase],
    week: currentWeekNumber(goal.startDate, weekStartsOn),
    /** Maintenance has no weight to reach. */
    hasTarget: phase !== 'maintain',
    bulk: phase === 'bulk',
  }
}
