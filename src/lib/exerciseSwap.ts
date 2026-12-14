import { canonicalExerciseKey } from './exerciseDefaults'
import type { Exercise } from './types'
import { uid } from './types'

export type ListSwapResult = { list: Exercise[]; status: 'replaced' | 'duplicate' | 'missing' }

/**
 * Exercise Library swap on one workout list: the first row that is `oldName`
 * (by canonical key / alias) becomes `next` at the SAME index; every other
 * row — order, ids, values — is returned untouched. Skill-stage rows are
 * owned by the Skill Tree and never matched. A list that already holds
 * `next` is left as is ('duplicate').
 */
export function swapExerciseInList(
  list: Exercise[],
  oldName: string,
  next: Omit<Exercise, 'id'>,
  opts: { keepId?: boolean } = {},
): ListSwapResult {
  const oldKey = canonicalExerciseKey(oldName)
  const nextKey = canonicalExerciseKey(next.name)
  const index = list.findIndex((ex) => !ex.skillStageId && canonicalExerciseKey(ex.name) === oldKey)
  if (index < 0 || !oldKey || oldKey === nextKey) return { list, status: 'missing' }
  if (list.some((ex) => canonicalExerciseKey(ex.name) === nextKey)) return { list, status: 'duplicate' }
  return {
    list: list.map((ex, i) => (i === index ? { ...structuredClone(next), id: opts.keepId ? ex.id : uid() } : ex)),
    status: 'replaced',
  }
}
