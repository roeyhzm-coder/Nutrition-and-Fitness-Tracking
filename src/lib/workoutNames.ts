/**
 * Workout names: kind, letter when a block has more than one of that kind, and
 * the block number ("משיכה A3", "משולב 3").
 */

/** Names Block 3 used for its workouts until 2026-12-17 (no other block ever had them). */
const BLOCK_3_NAMES: Readonly<Record<string, string>> = {
  'משיכה A': 'משיכה A3',
  'משיכה B': 'משיכה B3',
  'דחיפה ורגליים A': 'דחיפה A3',
  'דחיפה ורגליים B': 'דחיפה B3',
  משולב: 'משולב 3',
}

/** Short name of a Block 3 workout; every other name is returned as it is. */
export function currentWorkoutName(name: string): string {
  return BLOCK_3_NAMES[name.trim()] ?? name
}

/** "משיכה A3" → 3, "דחיפה 2" → 2, no number → null. */
export function blockNumberInName(name: string): number | null {
  const m = name.trim().match(/^(?:משיכה|דחיפה|משולב)[^\d]*(\d+)$/)
  return m ? Number(m[1]) : null
}

/** Names of a block's workouts, in order, renumbered for another block. */
export function renumberWorkoutNames(names: readonly string[], block: number): string[] {
  const kinds = names.map((name) => name.trim().match(/^(משיכה|דחיפה|משולב)(?:\s+ורגליים)?(?:\s+[A-Z])?\s*\d*$/)?.[1])
  const seen = new Map<string, number>()
  return names.map((name, i) => {
    const kind = kinds[i]
    if (!kind) return name
    const index = seen.get(kind) ?? 0
    seen.set(kind, index + 1)
    const letter = kinds.filter((k) => k === kind).length > 1 ? String.fromCharCode(65 + index) : ''
    return `${kind} ${letter}${block}`
  })
}
