import { useMemo } from 'react'
import { useAppData } from '../context/AppDataContext'
import { cyclePace, cycleProgress, CYCLE_NAME } from '../lib/coach'
import { sevenDayAverage } from '../lib/weightAnalytics'
import { useTodayKey } from './useTodayKey'

/** The running cycle, judged by the 7-day average weight and its end date. Shared by the dashboard and the profile. */
export function useCycleProgress() {
  const { goal, phase, coach, weightLogs } = useAppData()
  const today = useTodayKey()
  const { cycle } = coach
  const average = useMemo(() => sevenDayAverage(weightLogs, today), [weightLogs, today])
  return {
    cycle,
    progress: cycleProgress(cycle, average),
    pace: cyclePace(cycle, goal.startDate, average.avg, today),
    name: goal.phaseName.trim() || CYCLE_NAME[phase],
    /** Maintenance has no weight to reach. */
    hasTarget: phase !== 'maintain',
    bulk: phase === 'bulk',
  }
}
