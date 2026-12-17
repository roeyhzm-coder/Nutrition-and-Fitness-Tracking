import { useMemo } from 'react'
import { useAppData } from '../../context/AppDataContext'
import { useWorkoutSession } from '../../context/WorkoutSessionContext'
import { EXERCISE_LIBRARY } from '../../data/exerciseLibrary'
import { customLibraryExercises } from '../../lib/exerciseLibraryStore'
import { similarNames } from '../../lib/similarNames'
import { dayAllExercises } from '../../lib/types'

/** While naming an exercise: offers an existing one with a similar name, so records never split. */
export function SimilarNameHint({
  name,
  ignore = '',
  onPick,
}: {
  name: string
  /** Name of the exercise being edited: nothing to suggest until it changes. */
  ignore?: string
  onPick: (name: string) => void
}) {
  const { customExercises, workoutTemplates, workoutDays } = useAppData()
  const { workoutLogs } = useWorkoutSession()
  const known = useMemo(
    () => [
      ...workoutDays.flatMap((d) => dayAllExercises(d).map((e) => e.name)),
      ...workoutTemplates.flatMap((t) => t.exercises.map((e) => e.name)),
      ...workoutLogs.flatMap((l) => l.exercises.map((e) => e.name)),
      ...customLibraryExercises(customExercises).map((e) => e.name),
      ...EXERCISE_LIBRARY.map((e) => e.name),
    ],
    [workoutDays, workoutTemplates, workoutLogs, customExercises],
  )
  const matches = useMemo(() => (name.trim() === ignore.trim() ? [] : similarNames(name, known)), [name, ignore, known])
  if (!matches.length) return null
  return (
    <div className="rounded-xl bg-amber-50 p-2.5 text-xs text-amber-900" role="status">
      <p className="font-semibold">כבר יש תרגיל דומה. להשתמש בו?</p>
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        {matches.map((match) => (
          <button
            key={match}
            type="button"
            onClick={() => onPick(match)}
            className="min-h-11 rounded-xl bg-white px-3 text-right font-semibold text-amber-900 ring-1 ring-amber-200"
          >
            {match}
          </button>
        ))}
      </div>
    </div>
  )
}
