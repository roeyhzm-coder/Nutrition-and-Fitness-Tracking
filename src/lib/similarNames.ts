/**
 * Finds an existing exercise behind a newly typed name, so the same movement
 * never gets a second name (which would split its records).
 */

import { resolveExerciseAlias } from './exerciseAliases'
import { canonicalExerciseKey } from './exerciseDefaults'

const PRONATED_PULL_RE = /^(?=.*מתח)(?=.*(בנים|פרונציה))(?!.*(חזה|מתפרץ|negatives|קשת))/i
const STOP_WORDS = new Set(['עם', 'על', 'של', 'את', 'משקולות', 'משקולת', 'משקל', 'יד', 'ידיים', 'כבד', 'נקי', 'תרגיל'])
/** Words that make two similar names different exercises. */
const DIFFERENT_RE =
  /אחת|מתפרץ|מתפרצות|מתפרצת|שלילי|חיובי|בשיפוע|קשת|מוגבהות|קופצ|negatives|90|גומיי|סופינציה|פרונציה|חזה|קיר|l-?sit/gi

function words(name: string): Set<string> {
  return new Set(
    name
      .normalize('NFKC')
      .replace(/\([^)]*\)/g, ' ')
      .toLocaleLowerCase('he')
      .replace(/שמיכה/g, 'סמיכה')
      .replace(/["'״׳.,:+/\-–]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length > 1 && !STOP_WORDS.has(w)),
  )
}

function markers(name: string): string {
  return [...new Set(name.replace(/\([^)]*\)/g, ' ').toLowerCase().match(DIFFERENT_RE) ?? [])].sort().join('|')
}

function similar(a: string, b: string): boolean {
  if (PRONATED_PULL_RE.test(a) && PRONATED_PULL_RE.test(b)) return true
  if (markers(a) !== markers(b)) return false
  const x = words(a)
  const y = words(b)
  const shared = [...x].filter((w) => y.has(w)).length
  if (shared < 2) return false
  return shared === Math.min(x.size, y.size) || shared / (x.size + y.size - shared) >= 0.6
}

/** Current names that look like `name`; empty when the name itself already exists. */
export function similarNames(name: string, known: readonly string[], limit = 3): string[] {
  const typed = name.trim()
  if (typed.length < 3) return []
  // An old name that was merged leads straight to the name that replaced it.
  const current = resolveExerciseAlias(typed)
  if (current !== typed) return [current]
  const byKey = new Map<string, string>()
  for (const raw of known) {
    const other = resolveExerciseAlias(raw.trim())
    const key = canonicalExerciseKey(other)
    if (other && !byKey.has(key)) byKey.set(key, other)
  }
  if (byKey.has(canonicalExerciseKey(typed))) return []
  return [...byKey.values()].filter((other) => similar(typed, other)).slice(0, limit)
}
