import type { ReactNode } from 'react'
import { exerciseWeightLabel } from '../../lib/exerciseDefaults'
import type { Exercise } from '../../lib/types'
import { ExerciseMedia } from './ExerciseFields'

/** One exercise at a glance: figure, name, sets × reps, saved weight, rest. */
export function ExerciseSummary({ exercise, actions }: { exercise: Exercise; actions?: ReactNode }) {
  const weight = exerciseWeightLabel(exercise)
  return (
    <div className="flex w-full items-start gap-2.5 text-right">
      <ExerciseMedia exercise={exercise} />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold leading-snug text-text">
          {exercise.name}
        </p>
        <p className="mt-1 flex flex-wrap gap-x-2 gap-y-0.5 text-xs tabular-nums text-slate-700">
          <span className="font-semibold">
            {exercise.sets} × {exercise.reps}
          </span>
          {weight ? <span>{weight}</span> : null}
          {exercise.rest ? <span className="text-muted">מנוחה {exercise.rest}</span> : null}
        </p>
      </div>
      {actions}
    </div>
  )
}
