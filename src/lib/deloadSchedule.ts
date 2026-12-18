/** Fixed deload weeks of the block and where this week stands. */

import { blockTimeline } from './blockCycle'
import type { SkillTreeState } from './skillTree'
import { localDateKey } from './types'

export function formatDeloadSection(input: { tree: SkillTreeState; today?: string }): string {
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
  return [
    '## דילואד ומבחנים',
    `- דילואד קבוע ב${t.label}: ${weeks} · שבוע מבחנים: ${t.benchmarkWeek} · סטטוס השבוע הנוכחי: ${status}`,
  ].join('\n')
}
