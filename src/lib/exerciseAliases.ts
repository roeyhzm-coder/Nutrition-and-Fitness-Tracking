/**
 * Exercise renames. An old display name resolves to its current name
 * everywhere exercises are matched by name (saved defaults, workout history,
 * notes), so a rename never resets saved weights or splits history.
 */
export const EXERCISE_RENAMES: readonly { from: RegExp; to: string }[] = [
  // Approved by the user on 2026-12-16. The neutral / wide grip pull-up stays a separate exercise.
  { from: /^מתח כבד בפרונציה(\s*\(פירמידה הפוכה\))?$/, to: 'מתח בנים' },
  // Approved by the user on 2026-12-17.
  { from: /^מתח פרונציה$/, to: 'מתח בנים' },
  { from: /^שכיבות [סש]מיכה מתפרצות בשיפוע שלילי$/, to: 'שכיבות סמיכה מתפרצות בשיפוע שלילי (ניתוק מלא)' },
  { from: /^ג['׳’]אמפ סקוואט$/, to: "ג'אמפ סקוואט עם משקולות יד (Dumbbell Jump Squat)" },
]

function cleanName(name: string): string {
  return name.normalize('NFKC').trim().replace(/\s+/g, ' ')
}

/** Merges the user approved ("these two names are one exercise"), old → kept name. */
let approvedMerges: ReadonlyMap<string, string> = new Map()

/** Register the approved merges (called by AppData whenever they change). */
export function setApprovedMerges(merges: readonly { from: string; to: string }[]): void {
  approvedMerges = new Map(merges.map((m) => [cleanName(m.from), m.to]))
}

/** Current display name for `name` (unchanged when it was never renamed). */
export function resolveExerciseAlias(name: string): string {
  let current = name
  const seen = new Set<string>()
  for (;;) {
    const text = cleanName(current)
    if (seen.has(text)) return current
    seen.add(text)
    const next = EXERCISE_RENAMES.find((r) => r.from.test(text))?.to ?? approvedMerges.get(text)
    if (!next) return current
    current = next
  }
}

/** True when `name` is an old name that has since been renamed. */
export function isRenamedExerciseName(name: string): boolean {
  return resolveExerciseAlias(name) !== name
}
