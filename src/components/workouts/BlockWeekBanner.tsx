import { BatteryLow, CalendarCheck, Trophy } from 'lucide-react'
import { useAppData } from '../../context/AppDataContext'
import { useTodayKey } from '../../hooks/useTodayKey'
import { blockTimeline, formatDateHe } from '../../lib/blockCycle'

/** What kind of week this is, at the top of the workouts tab. */
export function BlockWeekBanner() {
  const { skillTree } = useAppData()
  const t = blockTimeline(skillTree, useTodayKey())
  const place = `שבוע ${t.week} מתוך ${t.weeks}`

  if (t.kind === 'deload' || t.kind === 'benchmark') {
    const deload = t.kind === 'deload'
    const Icon = deload ? BatteryLow : Trophy
    return (
      <section
        role="status"
        className={`flex items-start gap-3 rounded-2xl border px-4 py-4 ${
          deload ? 'border-cyan-200 bg-cyan-50 text-cyan-950' : 'border-amber-200 bg-amber-50 text-amber-950'
        }`}
      >
        <Icon className="mt-0.5 size-5 shrink-0" strokeWidth={2} />
        <div className="min-w-0">
          <p className="text-sm font-extrabold">
            {deload ? 'שבוע דילואד מתוכנן' : 'שבוע מבחני סיום בלוק'} ({place})
          </p>
          {deload ? <p className="mt-1 text-xs leading-relaxed">הורדת עומס (~30% פחות נפח להתאוששות)</p> : null}
        </div>
      </section>
    )
  }

  const status = !t.started
    ? `${t.label} · מתחיל ב-${formatDateHe(t.startDate)}`
    : t.finished
      ? `${t.label} · הסתיים ב-${formatDateHe(t.endDate)}`
      : `${t.label} · ${place} · שבוע אימונים רגיל`
  const nextDeload = t.deloadWeeks.find((w) => !t.started || w > t.week)
  const tag = t.finished
    ? null
    : nextDeload != null
      ? `דילואד קבוע: שבוע ${nextDeload}`
      : t.benchmarkWeek > t.week
        ? `מבחנים: שבוע ${t.benchmarkWeek}`
        : null
  return (
    <section
      role="status"
      className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm shadow-slate-200/80"
    >
      <CalendarCheck className="size-4 shrink-0 text-blue-600" strokeWidth={2} />
      <p className="min-w-0 flex-1 text-sm font-bold tabular-nums text-text">{status}</p>
      {tag ? (
        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold tabular-nums text-slate-600">{tag}</span>
      ) : null}
    </section>
  )
}
