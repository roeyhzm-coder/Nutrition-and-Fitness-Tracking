import {
  blockExerciseKey,
  canonicalExerciseKey,
  defaultsFromHistory,
  exercisePatchFromDefaults,
  exercisePatchFromStoredValues,
  normalizeDefaultSets,
  resolveExerciseMetric,
} from './exerciseDefaults'
import type { ExerciseDefaultsMap, StoredExerciseDefaults } from './exerciseDefaultsStore'
import type { Exercise, ExerciseMetric, LoggedExercise, WorkoutLog } from './types'

/** Which tier supplied an exercise's starting sets. */
export type ExerciseDefaultsSource = 'block' | 'global' | 'definition' | 'history' | 'seed'

export type ExerciseDefaultsContext = {
  /** Program (block) the workout belongs to. */
  blockId?: string | null
  stored: ExerciseDefaultsMap
  logs: WorkoutLog[]
}

export type ResolvedExerciseDefaults = {
  exercise: Exercise
  metric: ExerciseMetric
  source: ExerciseDefaultsSource
}

function usableRow(row: StoredExerciseDefaults | undefined): row is StoredExerciseDefaults {
  return !!row && !row.notesOnly
}

function fromRow(
  ex: Exercise,
  row: StoredExerciseDefaults,
  source: ExerciseDefaultsSource,
): ResolvedExerciseDefaults {
  return { exercise: { ...ex, ...exercisePatchFromStoredValues(row, ex) }, metric: row.metric, source }
}

/**
 * Starting sets for an exercise — the newest user action wins:
 * - saved "save as default" row: this block's own row, else the global row
 *   (a definition edited in a program / template editor after it wins)
 * - the most recent completed workout that logged this exercise, when it was
 *   finished after that saved default / stamped definition
 * - the static program / seed definition only when neither exists.
 * Logged sets fill values; the saved / prescribed set count is kept when the
 * last session logged fewer sets.
 */
export function resolveExerciseDefaults(
  ex: Exercise,
  ctx: ExerciseDefaultsContext,
): ResolvedExerciseDefaults {
  if (ex.fixedPrescription) {
    return { exercise: ex, metric: resolveExerciseMetric(ex), source: 'definition' }
  }
  const block = ctx.blockId ? ctx.stored[blockExerciseKey(ctx.blockId, ex.name)] : undefined
  const global = ctx.stored[canonicalExerciseKey(ex.name)]

  // One rule for every tier: the newest user action wins. A definition stamped
  // after a saved row (program / template edit, a freshly placed skill-stage
  // target) outranks it; this block's own row outranks the global one.
  const defAt = ex.defaultsUpdatedAt ?? ''
  let base: ResolvedExerciseDefaults
  let baseAt: string
  if (usableRow(block) && !(defAt > block.updatedAt)) {
    base = fromRow(ex, block, 'block')
    baseAt = block.updatedAt
  } else if (
    usableRow(global) &&
    !(defAt > global.updatedAt) &&
    !(usableRow(block) && block.updatedAt >= global.updatedAt)
  ) {
    base = fromRow(ex, global, 'global')
    baseAt = global.updatedAt
  } else {
    base = {
      exercise: ex,
      metric: resolveExerciseMetric(ex),
      source: ex.defaultsUpdatedAt ? 'definition' : 'seed',
    }
    baseAt = ex.defaultsUpdatedAt ?? ''
  }

  const history = defaultsFromHistory(ctx.logs, ex.name)
  if (!history || history.completedAt <= baseAt) return base

  const metric = history.metric ?? base.metric
  const count = Math.max(history.values.sets, base.exercise.sets || 1)
  const defaultSets = normalizeDefaultSets(
    history.values.defaultSets,
    count,
    history.values.weightKg,
    history.values.reps,
  )
  const patch = exercisePatchFromDefaults({ ...history.values, sets: count, defaultSets, metric })
  // Keep the prescription labels; only the numbers come from the last session.
  return {
    exercise: {
      ...base.exercise,
      ...patch,
      reps: base.exercise.reps,
      weight: base.exercise.weight,
      metric,
    },
    metric,
    source: 'history',
  }
}

/**
 * Re-align an active workout with its day's current exercise lineup after a
 * template switch (e.g. דחיפה → משיכה) or an exercise added / removed in the
 * plan. Matching is by exercise id, then by canonical key for exercises with
 * completed sets; every other exercise is hydrated fresh, so no uncommitted
 * value ever carries over by array position.
 *
 * The user's in-workout order is never undone: the lineup is compared as a
 * set of ids (a drag-reorder alone returns null), and exercises kept from the
 * current workout stay in their current relative order.
 */
export function reconcileWorkoutExercises(
  current: LoggedExercise[],
  next: Exercise[],
  hydrate: (ex: Exercise) => LoggedExercise,
): LoggedExercise[] | null {
  const byId = new Map(current.map((l) => [l.exerciseId, l]))
  const nextIds = new Set(next.map((ex) => ex.id))
  const sameMembers =
    current.length === next.length &&
    nextIds.size === next.length &&
    current.every((l) => nextIds.has(l.exerciseId))
  if (sameMembers) return null
  const committedByKey = new Map<string, LoggedExercise>()
  for (const logged of current) {
    const key = canonicalExerciseKey(logged.name)
    if (logged.sets.some((s) => s.done) && !committedByKey.has(key)) {
      committedByKey.set(key, logged)
    }
  }

  const aligned = next.map((ex) => {
    const same = byId.get(ex.id)
    if (same) return { kept: true, logged: same }
    const key = canonicalExerciseKey(ex.name)
    const committed = committedByKey.get(key)
    if (committed) {
      committedByKey.delete(key)
      return { kept: false, logged: { ...committed, exerciseId: ex.id } }
    }
    return { kept: false, logged: hydrate(ex) }
  })
  // Kept exercises fill their slots in the user's current order; new ones
  // land at their lineup position.
  const keptInCurrentOrder = current.filter((l) => nextIds.has(l.exerciseId))
  let k = 0
  return aligned.map((slot) => (slot.kept ? (keptInCurrentOrder[k++] ?? slot.logged) : slot.logged))
}
