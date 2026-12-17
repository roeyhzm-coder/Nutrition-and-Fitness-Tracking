import { CircleHelp } from 'lucide-react'
import { Popover } from 'radix-ui'

/** Small `?` that opens a short guide. Another tap, or a tap outside, closes it. */
export function HelpPopover({ label, text }: { label: string; text: string }) {
  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <button
          type="button"
          aria-label={`איך מודדים: ${label}`}
          className="-my-1.5 inline-flex size-9 shrink-0 items-center justify-center rounded-full text-blue-600 transition hover:bg-blue-50 data-[state=open]:bg-blue-50"
        >
          <CircleHelp className="size-4" strokeWidth={2} aria-hidden />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          dir="rtl"
          side="top"
          sideOffset={4}
          collisionPadding={12}
          className="z-[70] w-64 max-w-[calc(100vw-24px)] rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs leading-relaxed text-slate-700 shadow-lg shadow-slate-300/60"
        >
          <p className="mb-0.5 font-bold text-slate-900">{label}</p>
          {text}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}
