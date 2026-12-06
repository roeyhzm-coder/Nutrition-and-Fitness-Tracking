import { useCallback, type ReactNode } from 'react'
import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  MeasuringStrategy,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
  type Modifier,
} from '@dnd-kit/core'
import {
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'

const restrictToVerticalAxis: Modifier = ({ transform }) => ({ ...transform, x: 0 })

type SortableListProps = {
  /** Unique ids in render order (see uniqueSortableIds). */
  ids: string[]
  /** Fired once on drop when the item actually moved. */
  onMove: (from: number, to: number) => void
  children: ReactNode
}

/**
 * Vertical sortable list. Only the grip handle (useSortableRow().handleProps)
 * starts a drag, so the rest of each row keeps native page scrolling on
 * Android PWAs. Auto-scrolls the nearest scrollable ancestor near its edges.
 */
export function SortableList({ ids, onMove, children }: SortableListProps) {
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 4 } }),
    // The handle is `touch-action: none`, so a tiny distance is enough and
    // the card follows the finger right away.
    useSensor(TouchSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  const handleDragEnd = useCallback(
    (event: DragEndEvent) => {
      const { active, over } = event
      if (!over) return
      const from = ids.indexOf(String(active.id))
      const to = ids.indexOf(String(over.id))
      if (from < 0 || to < 0 || from === to) return
      onMove(from, to)
    },
    [ids, onMove],
  )

  const position = (id: string | number) => ids.indexOf(String(id)) + 1

  return (
    <DndContext
      accessibility={{
        screenReaderInstructions: {
          draggable: 'לשינוי סדר: רווח להרמה, חצים להזזה, רווח להנחה, Escape לביטול.',
        },
        announcements: {
          onDragStart: ({ active }) => `הורם פריט ${position(active.id)} מתוך ${ids.length}`,
          onDragOver: ({ active, over }) =>
            over
              ? `פריט ${position(active.id)} מעל מיקום ${position(over.id)}`
              : `פריט ${position(active.id)} מחוץ לרשימה`,
          onDragEnd: ({ active, over }) =>
            over
              ? `פריט ${position(active.id)} הונח במיקום ${position(over.id)}`
              : `פריט ${position(active.id)} הונח`,
          onDragCancel: ({ active }) => `הגרירה בוטלה, פריט ${position(active.id)} חזר למקומו`,
        },
      }}
      sensors={sensors}
      collisionDetection={closestCenter}
      modifiers={[restrictToVerticalAxis]}
      measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
      autoScroll={{ threshold: { x: 0, y: 0.18 }, acceleration: 14 }}
      onDragEnd={handleDragEnd}
    >
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        {children}
      </SortableContext>
    </DndContext>
  )
}
