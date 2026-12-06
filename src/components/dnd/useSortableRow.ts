import type { CSSProperties, HTMLAttributes, Ref } from 'react'
import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'

/** Dedupe ids for dnd-kit (duplicates get a `#n` suffix, order is kept). */
export function uniqueSortableIds(ids: readonly string[]): string[] {
  const seen = new Map<string, number>()
  return ids.map((raw) => {
    const id = raw || 'item'
    const n = seen.get(id) ?? 0
    seen.set(id, n + 1)
    return n === 0 ? id : `${id}#${n}`
  })
}

/** dnd-kit attributes + activator listeners (onPointerDown / onKeyDown / …) for a <button>. */
export type SortableHandleProps = HTMLAttributes<HTMLButtonElement> & {
  ref: Ref<HTMLButtonElement>
}

/** Row wiring: spread `rowProps` on the row, `handleProps` on the ⋮⋮ grip only. */
export function useSortableRow(id: string) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id })

  const style: CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    ...(isDragging ? { position: 'relative', zIndex: 30 } : {}),
  }

  const handleProps: SortableHandleProps = {
    ...attributes,
    ...(listeners as unknown as HTMLAttributes<HTMLButtonElement> | undefined),
    ref: setActivatorNodeRef,
  }

  return { rowProps: { ref: setNodeRef, style }, handleProps, isDragging }
}
