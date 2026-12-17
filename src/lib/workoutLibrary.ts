import { isMiniSession } from './trainingSequence'
import type { WorkoutTemplate } from './types'
import { blockNumberInName } from './workoutNames'

export type TemplateGroup = {
  id: string
  /** null = workouts that belong to no block. */
  block: number | null
  label: string
  templates: WorkoutTemplate[]
}

/** Library by block: the active one first, then newest to oldest, then everything else. Rest-day focus sessions stay out. */
export function groupTemplates(templates: readonly WorkoutTemplate[], activeBlock: number | null): TemplateGroup[] {
  const byBlock = new Map<number | null, WorkoutTemplate[]>()
  if (activeBlock != null) byBlock.set(activeBlock, [])
  for (const t of templates) {
    if (isMiniSession(t.name)) continue
    const block = blockNumberInName(t.name)
    byBlock.set(block, [...(byBlock.get(block) ?? []), t])
  }
  const blocks = [...byBlock.keys()].filter((b): b is number => b != null)
  blocks.sort((a, b) => Number(b === activeBlock) - Number(a === activeBlock) || b - a)
  return [
    ...blocks.map((b) => ({
      id: `block-${b}`,
      block: b,
      label: b === activeBlock ? `בלוק ${b} (פעיל)` : `בלוק ${b}`,
      templates: byBlock.get(b) ?? [],
    })),
    { id: 'other', block: null, label: 'אחר / מותאם אישית', templates: byBlock.get(null) ?? [] },
  ]
}
