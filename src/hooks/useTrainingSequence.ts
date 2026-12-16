import { useCallback, useMemo } from 'react'
import { useAppData } from '../context/AppDataContext'
import { useWorkoutSession } from '../context/WorkoutSessionContext'
import type { DayChoice } from '../lib/coach'
import { planForDate, sequenceDays, sequenceWarnings, type SequenceInput } from '../lib/trainingSequence'
import { useTodayKey } from './useTodayKey'

/** Today's place in the training sequence + the manual override for the day. */
export function useTrainingSequence() {
  const { workoutDays, consistencyDayMarks, coach, updateCoach } = useAppData()
  const { workoutLogs } = useWorkoutSession()
  const today = useTodayKey()
  const input = useMemo<SequenceInput>(
    () => ({ days: workoutDays, logs: workoutLogs, marks: consistencyDayMarks, choices: coach.dayChoices }),
    [workoutDays, workoutLogs, consistencyDayMarks, coach.dayChoices],
  )
  const sequence = useMemo(() => sequenceDays(workoutDays), [workoutDays])
  const plan = useMemo(() => planForDate(input, today), [input, today])
  const warnings = useMemo(
    () => (plan.source === 'done' ? [] : sequenceWarnings(input, plan.day, today)),
    [input, plan, today],
  )
  /** Choose rest or another workout for today; `null` returns to the sequence. */
  const choose = useCallback(
    (choice: Pick<DayChoice, 'kind' | 'dayId'> | null) => {
      updateCoach((prev) => ({
        ...prev,
        dayChoices: {
          ...prev.dayChoices,
          [today]: {
            ...(choice ?? { kind: 'workout' as const, dayId: null }),
            updatedAt: new Date().toISOString(),
          },
        },
      }))
    },
    [today, updateCoach],
  )
  return { today, input, sequence, plan, warnings, choose }
}
