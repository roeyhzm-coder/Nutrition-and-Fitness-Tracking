/**
 * Exercise renames. An old display name resolves to its current name
 * everywhere exercises are matched by name (saved defaults, workout history,
 * notes), so a rename never resets saved weights or splits history.
 */
export const EXERCISE_RENAMES: readonly { from: RegExp; to: string }[] = [
  { from: /^מתח באחיזה ניטרלית או רחבה(\s*\(נפח מבוקר\))?$/, to: 'מתח בנים' },
]

function cleanName(name: string): string {
  return name.normalize('NFKC').trim().replace(/\s+/g, ' ')
}

/** Current display name for `name` (unchanged when it was never renamed). */
export function resolveExerciseAlias(name: string): string {
  const text = cleanName(name)
  for (const rename of EXERCISE_RENAMES) if (rename.from.test(text)) return rename.to
  return name
}

/** True when `name` is an old name that has since been renamed. */
export function isRenamedExerciseName(name: string): boolean {
  return resolveExerciseAlias(name) !== name
}
