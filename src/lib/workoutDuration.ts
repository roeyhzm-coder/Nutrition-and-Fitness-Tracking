import { workoutPerformedOn } from './caloriesBurned'
import type { WorkoutMeta } from './coach'
import { localDateKey, type WorkoutLog } from './types'

const MIN_PLAUSIBLE = 5
const MAX_PLAUSIBLE = 300

/** Elapsed minutes when they can be a real workout length, else null (typed in afterwards, left open overnight). */
export function plausibleElapsedMin(startedAt: string, endedAt: string | number): number | null {
  const min = Math.round((new Date(endedAt).getTime() - new Date(startedAt).getTime()) / 60000)
  return Number.isFinite(min) && min >= MIN_PLAUSIBLE && min <= MAX_PLAUSIBLE ? min : null
}

/** Workout length in minutes: typed by the user, else measured, else unknown (never a made-up minute). */
export function workoutDurationMin(log: WorkoutLog, meta?: WorkoutMeta): number | null {
  if (meta?.durationMin != null) return Math.round(meta.durationMin)
  // Logged on another day than it was performed: the timer measured the typing.
  if (localDateKey(new Date(log.startedAt)) !== workoutPerformedOn(log)) return null
  return plausibleElapsedMin(log.startedAt, log.completedAt)
}
