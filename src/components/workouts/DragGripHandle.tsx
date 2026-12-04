import { GripVertical } from 'lucide-react'
import type { HTMLAttributes } from 'react'

type DragGripHandleProps = HTMLAttributes<HTMLButtonElement> & {
  label?: string
}

/**
 * Touch-friendly ⋮⋮ grip — `touch-none` only here so the rest of the card
 * keeps native vertical scroll on Android PWAs.
 */
export function DragGripHandle({
  label = 'גרור לשינוי סדר',
  className = '',
  style,
  ...props
}: DragGripHandleProps) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={[
        'touch-none select-none inline-flex size-11 shrink-0 cursor-grab items-center justify-center rounded-2xl text-slate-400 transition',
        'hover:bg-slate-100 hover:text-slate-600 active:cursor-grabbing active:bg-sky-50 active:text-sky-700',
        className,
      ].join(' ')}
      style={{ touchAction: 'none', ...style }}
      {...props}
    >
      <GripVertical className="size-5" strokeWidth={2.25} aria-hidden />
    </button>
  )
}
