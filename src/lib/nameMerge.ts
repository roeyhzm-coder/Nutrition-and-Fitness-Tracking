/**
 * Duplicate exercise names that may split one movement's records. Candidates are
 * only offered; nothing is merged before the user approves it.
 */

import { collectProgramExerciseSlots, strengthKey } from './blockStrength'
import type { CoachState, NameMerge } from './coach'
import type { WorkoutDay, WorkoutLog } from './types'

export type MergeCandidate = {
  key: string
  /** Name that would disappear, and the name that would be kept. */
  from: string
  to: string
  fromSessions: number
  toSessions: number
}

const PRONATED_PULL_RE = /^(?=.*מתח)(?=.*(בנים|פרונציה|ניטרלית|אחיזה רחבה))(?!.*(חזה|מתפרץ|negatives|קשת))/i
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

export function mergeKey(a: string, b: string): string {
  return [a, b].sort((x, y) => x.localeCompare(y)).join(' ⇄ ')
}

/** Pairs still waiting for an answer. `logs` already carry the approved merges. */
export function mergeCandidates(
  logs: WorkoutLog[],
  days: WorkoutDay[],
  merges: Record<string, NameMerge>,
): MergeCandidate[] {
  const sessions = new Map<string, number>()
  for (const log of logs) {
    for (const name of new Set(log.exercises.map((e) => e.name.trim()))) {
      if (name) sessions.set(name, (sessions.get(name) ?? 0) + 1)
    }
  }
  const planned = new Set(collectProgramExerciseSlots(days).map((s) => s.exerciseName))
  const names = [...new Set([...sessions.keys(), ...planned])]
  const out: MergeCandidate[] = []
  for (let i = 0; i < names.length; i++) {
    for (let j = i + 1; j < names.length; j++) {
      const a = names[i]!
      const b = names[j]!
      if (!sessions.has(a) && !sessions.has(b)) continue
      if (merges[mergeKey(a, b)] || strengthKey(a) === strengthKey(b) || !similar(a, b)) continue
      // Keep the name the plan uses, else the one with more history.
      const keepA =
        planned.has(a) !== planned.has(b) ? planned.has(a) : (sessions.get(a) ?? 0) >= (sessions.get(b) ?? 0)
      const [to, from] = keepA ? [a, b] : [b, a]
      out.push({
        key: mergeKey(a, b),
        from,
        to,
        fromSessions: sessions.get(from) ?? 0,
        toSessions: sessions.get(to) ?? 0,
      })
    }
  }
  return out.sort((a, b) => b.fromSessions + b.toSessions - a.fromSessions - a.toSessions)
}

export function answerMerge(
  state: CoachState,
  pair: Pick<MergeCandidate, 'from' | 'to'>,
  status: NameMerge['status'],
): CoachState {
  return {
    ...state,
    merges: {
      ...state.merges,
      [mergeKey(pair.from, pair.to)]: { from: pair.from, to: pair.to, status, updatedAt: new Date().toISOString() },
    },
  }
}
