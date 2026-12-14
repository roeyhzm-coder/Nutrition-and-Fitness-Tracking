import { useCallback, useMemo } from 'react'
import { useAppData } from '../../context/AppDataContext'
import { useWorkoutSession } from '../../context/WorkoutSessionContext'
import { libraryToExercise, type LibraryExercise } from '../../data/exerciseLibrary'
import { defaultsFromExercise, type ExerciseDefaultValues } from '../../lib/exerciseDefaults'
import {
  resolveExerciseDefaults,
  type ExerciseDefaultsContext,
} from '../../lib/exerciseDefaultsResolve'
import type { Exercise } from '../../lib/types'

/**
 * Two-way swap memory, shared by every "החלף" entry point (plan rows,
 * TemplateEditor, active workout):
 * - `incoming(B)`: B's newest values — this block's / the global saved
 *   default or its last completed workout, whichever is newest; the library
 *   prescription only when the user never saved or logged B.
 * - `snapshot(A)`: A's current values (same precedence), saved as A's
 *   defaults by the caller so swapping back later restores them exactly.
 */
export function useExerciseSwap() {
  const { exerciseDefaults, activeProgram } = useAppData()
  const { workoutLogs } = useWorkoutSession()
  const ctx = useMemo<ExerciseDefaultsContext>(
    () => ({ blockId: activeProgram?.id ?? null, stored: exerciseDefaults, logs: workoutLogs }),
    [activeProgram?.id, exerciseDefaults, workoutLogs],
  )

  const incoming = useCallback(
    (item: LibraryExercise): Omit<Exercise, 'id'> => {
      const { exercise, metric } = resolveExerciseDefaults({ ...libraryToExercise(item), id: '' }, ctx)
      const { id: _id, ...rest } = exercise
      return { ...rest, metric }
    },
    [ctx],
  )

  const snapshot = useCallback(
    (ex: Exercise): ExerciseDefaultValues => {
      const { exercise, metric } = resolveExerciseDefaults(ex, ctx)
      return { ...defaultsFromExercise(exercise), metric }
    },
    [ctx],
  )

  return { incoming, snapshot }
}
