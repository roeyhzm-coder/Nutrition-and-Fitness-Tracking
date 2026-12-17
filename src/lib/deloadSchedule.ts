/** Fixed deload weeks of the block, plus the joint pain the user reported. */

import { blockTimeline } from './blockCycle'
import { workoutPerformedOn } from './caloriesBurned'
import type { WorkoutMeta } from './coach'
import type { SkillTreeState } from './skillTree'
import { localDateKey, parseLocalDateKey, type WorkoutLog } from './types'

const PAIN_WINDOW_DAYS = 28

export function formatDeloadSection(input: {
  tree: SkillTreeState
  logs: WorkoutLog[]
  meta: Record<string, WorkoutMeta>
  today?: string
}): string {
  const today = input.today ?? localDateKey()
  const t = blockTimeline(input.tree, today)
  const weeks =
    t.deloadWeeks.length > 1
      ? `שבועות ${t.deloadWeeks.slice(0, -1).join(', ')} ו-${t.deloadWeeks.at(-1)}`
      : t.deloadWeeks.length
        ? `שבוע ${t.deloadWeeks[0]}`
        : 'אין'
  const status = !t.started
    ? 'הבלוק עוד לא התחיל'
    : t.finished
      ? 'הבלוק הסתיים'
      : `שבוע ${t.week} מתוך ${t.weeks}, ${t.kind === 'deload' ? 'שבוע דילואד (~30% פחות נפח)' : t.kind === 'benchmark' ? 'שבוע מבחני סיום' : 'שבוע אימונים רגיל'}`
  const since = parseLocalDateKey(today)
  since.setDate(since.getDate() - PAIN_WINDOW_DAYS)
  const from = localDateKey(since)
  const pains = input.logs
    .filter((l) => input.meta[l.id]?.jointPain === true && workoutPerformedOn(l) >= from && workoutPerformedOn(l) <= today)
    .sort((a, b) => workoutPerformedOn(b).localeCompare(workoutPerformedOn(a)))
  return [
    '## דילואד ומבחנים',
    `- דילואד קבוע ב${t.label}: ${weeks} · שבוע מבחנים: ${t.benchmarkWeek} · סטטוס השבוע הנוכחי: ${status}`,
    ...pains.map(
      (l) => `- דיווח כאב מפרק ${workoutPerformedOn(l)} (${l.workoutName}): ${input.meta[l.id]!.jointArea || 'לא צוין איפה'}`,
    ),
  ].join('\n')
}
