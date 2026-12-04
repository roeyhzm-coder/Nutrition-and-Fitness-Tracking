import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react'

export type VerticalDragState = {
  /** Current index of the item being dragged (updates as it shifts). */
  activeIndex: number
  /** Original index when the drag started. */
  originIndex: number
}

type UseVerticalListDragOptions = {
  count: number
  /** Reorder live as the pointer crosses midpoints. */
  onMove: (from: number, to: number) => void
  /** Fired once on pointer-up when the list actually changed. */
  onDrop?: (from: number, to: number) => void
}

/**
 * Pointer-based vertical list reorder. Attach `bindItem(index)` to each row and
 * `bindHandle(index)` only on the grip — `touch-none` lives on the handle so
 * the rest of the card still scrolls natively on Android PWAs.
 */
export function useVerticalListDrag({ count, onMove, onDrop }: UseVerticalListDragOptions) {
  const [drag, setDrag] = useState<VerticalDragState | null>(null)
  const itemRefs = useRef<(HTMLElement | null)[]>([])
  const dragRef = useRef<VerticalDragState | null>(null)
  const pointerIdRef = useRef<number | null>(null)

  useEffect(() => {
    dragRef.current = drag
  }, [drag])

  const setItemRef = useCallback((index: number, node: HTMLElement | null) => {
    itemRefs.current[index] = node
  }, [])

  const resolveTarget = useCallback((clientY: number, activeIndex: number) => {
    const nodes = itemRefs.current
    for (let i = 0; i < count; i++) {
      if (i === activeIndex) continue
      const el = nodes[i]
      if (!el) continue
      const rect = el.getBoundingClientRect()
      const mid = rect.top + rect.height / 2
      if (i < activeIndex && clientY < mid) return i
      if (i > activeIndex && clientY > mid) return i
    }
    return activeIndex
  }, [count])

  const endDrag = useCallback(
    (clientY?: number) => {
      const current = dragRef.current
      if (!current) return
      let finalIndex = current.activeIndex
      if (clientY != null) {
        finalIndex = resolveTarget(clientY, current.activeIndex)
        if (finalIndex !== current.activeIndex) {
          onMove(current.activeIndex, finalIndex)
        }
      }
      if (current.originIndex !== finalIndex) {
        onDrop?.(current.originIndex, finalIndex)
      }
      setDrag(null)
      dragRef.current = null
      pointerIdRef.current = null
    },
    [onDrop, onMove, resolveTarget],
  )

  const onHandlePointerDown = useCallback(
    (index: number, e: ReactPointerEvent<HTMLElement>) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return
      e.preventDefault()
      e.stopPropagation()
      const next = { activeIndex: index, originIndex: index }
      dragRef.current = next
      pointerIdRef.current = e.pointerId
      setDrag(next)
      e.currentTarget.setPointerCapture(e.pointerId)
    },
    [],
  )

  const onHandlePointerMove = useCallback(
    (e: ReactPointerEvent<HTMLElement>) => {
      const current = dragRef.current
      if (!current || pointerIdRef.current !== e.pointerId) return
      e.preventDefault()
      const target = resolveTarget(e.clientY, current.activeIndex)
      if (target === current.activeIndex) return
      onMove(current.activeIndex, target)
      const next = { ...current, activeIndex: target }
      dragRef.current = next
      setDrag(next)
    },
    [onMove, resolveTarget],
  )

  const onHandlePointerUp = useCallback(
    (e: ReactPointerEvent<HTMLElement>) => {
      if (pointerIdRef.current !== e.pointerId) return
      try {
        e.currentTarget.releasePointerCapture(e.pointerId)
      } catch {
        /* already released */
      }
      endDrag(e.clientY)
    },
    [endDrag],
  )

  const onHandlePointerCancel = useCallback(
    (e: ReactPointerEvent<HTMLElement>) => {
      if (pointerIdRef.current !== e.pointerId) return
      endDrag()
    },
    [endDrag],
  )

  function bindItem(index: number) {
    return {
      ref: (node: HTMLElement | null) => setItemRef(index, node),
      'data-drag-active': drag?.activeIndex === index ? 'true' : undefined,
    } as const
  }

  function bindHandle(index: number) {
    return {
      onPointerDown: (e: ReactPointerEvent<HTMLElement>) => onHandlePointerDown(index, e),
      onPointerMove: onHandlePointerMove,
      onPointerUp: onHandlePointerUp,
      onPointerCancel: onHandlePointerCancel,
      style: { touchAction: 'none' as const },
    }
  }

  return { drag, bindItem, bindHandle }
}

/** Move an item from `from` to `to` in a list (immutable). */
export function moveItem<T>(list: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return list
  const next = [...list]
  const [item] = next.splice(from, 1)
  next.splice(to, 0, item!)
  return next
}
