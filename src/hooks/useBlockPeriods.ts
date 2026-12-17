import { useMemo } from 'react'
import { useAppData } from '../context/AppDataContext'
import { useWorkoutSession } from '../context/WorkoutSessionContext'
import { summarizeBlocks } from '../lib/blocks'
import type { BlockPeriod } from '../lib/bodyLog'

/** Name and first day of every block that has started, for comparing measurements between blocks. */
export function useBlockPeriods(): BlockPeriod[] {
  const { workoutPrograms, activeProgramId, skillTree } = useAppData()
  const { workoutLogs } = useWorkoutSession()
  return useMemo(
    () =>
      summarizeBlocks({ programs: workoutPrograms, activeProgramId, logs: workoutLogs, tree: skillTree }).flatMap((b) =>
        b.startDate ? [{ name: b.name, startDate: b.startDate }] : [],
      ),
    [workoutPrograms, activeProgramId, workoutLogs, skillTree],
  )
}
