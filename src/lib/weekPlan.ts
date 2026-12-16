import type { WorkoutDay, WorkoutTemplate } from './types'

export const INDEPENDENT_WORKOUT = {
  id: 'independent',
  name: 'אימון עצמאי',
} as const

export const CARDIO_WORKOUT = {
  id: 'cardio',
  name: 'אימון אירובי',
} as const

export type ConsistencyWorkoutOption = {
  id: string
  name: string
}

/** Short label for a weekday: workout name, rest, or empty. */
export function dayPlanLabel(day: WorkoutDay) {
  if (day.isRest) return 'מנוחה'
  if (day.sessions.length) return day.sessions.map((s) => s.name).join(' + ')
  if (day.exercises.length) return 'מותאם'
  return '—'
}

export function estimatedCaloriesForDay(
  day: WorkoutDay,
  templates: WorkoutTemplate[],
): number | null {
  const sum = day.sessions.reduce((total, session) => {
    const fromTemplate = templates.find((t) => t.id === session.sourceTemplateId)
      ?.estimatedCalories
    return total + (session.estimatedCalories ?? fromTemplate ?? 0)
  }, 0)
  return sum > 0 ? sum : null
}

export function consistencyWorkoutOptions(
  templates: WorkoutTemplate[],
): ConsistencyWorkoutOption[] {
  const options = templates.map((t) => ({ id: t.id, name: t.name }))
  const extras: ConsistencyWorkoutOption[] = [
    { id: INDEPENDENT_WORKOUT.id, name: INDEPENDENT_WORKOUT.name },
    { id: CARDIO_WORKOUT.id, name: CARDIO_WORKOUT.name },
  ]
  for (const extra of extras) {
    if (!options.some((o) => o.id === extra.id || o.name === extra.name)) {
      options.push(extra)
    }
  }
  return options
}
