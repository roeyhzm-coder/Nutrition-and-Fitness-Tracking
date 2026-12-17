import type { ReactNode } from 'react'
import { useAppData } from '../../context/AppDataContext'
import { useCycleProgress } from '../../hooks/useCycleProgress'
import { useTodayKey } from '../../hooks/useTodayKey'
import { blockTimeline, formatDateHe } from '../../lib/blockCycle'
import { daysLeftLabel, formatFullDate, paceHint, paceLabel, type CyclePace } from '../../lib/coach'
import { Card } from '../ui/Card'
import { ProgressBar } from '../ui/ProgressBar'

function Section({
  title,
  label,
  badge,
  bar,
  note,
}: {
  title: string
  label: ReactNode
  badge?: string
  bar: ReactNode
  note: ReactNode
}) {
  return (
    <section className="space-y-2">
      <p className="text-xs font-semibold text-muted">{title}</p>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
        <p className="text-sm font-bold tabular-nums text-text">{label}</p>
        {badge ? (
          <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-bold tabular-nums text-blue-700">{badge}</span>
        ) : null}
      </div>
      {bar}
      <div className="text-xs leading-relaxed text-muted">{note}</div>
    </section>
  )
}

const PACE_CLASS: Record<NonNullable<CyclePace['status']>, string> = {
  on_pace: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
  ahead: 'bg-amber-50 text-amber-900 ring-amber-200',
  behind: 'bg-sky-50 text-sky-900 ring-sky-200',
}

/** The next few months in one card: the weight cycle and the training block. */
export function CurrentFocusCard() {
  const { skillTree } = useAppData()
  const { cycle, progress, pace, name, hasTarget, bulk } = useCycleProgress()
  const t = blockTimeline(skillTree, useTodayKey())
  const hint = paceHint(pace, bulk)
  const toGo =
    progress.remaining == null
      ? 'אין עדיין שקילות'
      : progress.reached
        ? 'הגעת ליעד ✓'
        : progress.remaining === 0
          ? 'ביעד, צריך 4 שקילות ב-7 ימים'
          : `עוד ${progress.remaining.toFixed(1)} ק״ג ליעד`

  return (
    <Card title="מיקוד ותקופה נוכחית">
      <div className="space-y-5">
        <Section
          title="המחזור הנוכחי (לפי ממוצע 7 ימים)"
          label={`${name} · שבוע ${pace.week} מתוך ${pace.weeks}`}
          badge={`עד ${formatFullDate(cycle.targetEndDate)} (${daysLeftLabel(pace.daysLeft)})`}
          bar={
            <div className="space-y-2">
              <p className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm tabular-nums text-slate-700">
                <span>
                  <bdi dir="ltr">
                    {cycle.startWeightKg.toFixed(1)} ➔{' '}
                    <span className="font-display text-lg font-extrabold text-text">{progress.current?.toFixed(1) ?? '—'}</span>
                    {hasTarget ? ` / ${cycle.targetWeightKg.toFixed(1)}` : ''}
                  </bdi>{' '}
                  ק״ג
                </span>
                {hasTarget ? <span className="text-xs font-semibold text-slate-700">{toGo}</span> : null}
              </p>
              {hasTarget ? <ProgressBar value={progress.fraction * 100} max={100} /> : null}
            </div>
          }
          note={
            hasTarget ? (
              <>
                {pace.status ? (
                  <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-bold ring-1 ${PACE_CLASS[pace.status]}`}>
                    {paceLabel(pace)}
                  </span>
                ) : null}
                <p className="mt-1.5">
                  {hint ? `${hint} ` : ''}המסלול להיום: <span className="tabular-nums">{pace.expectedKg.toFixed(1)}</span> ק״ג.
                </p>
              </>
            ) : (
              `בסיום: ${cycle.nextStep}`
            )
          }
        />
        <div className="border-t border-slate-200 pt-5">
          <Section
            title={`${t.label}${t.kind ? ' הפעיל' : ''} (${t.weeks} שבועות)`}
            label={
              t.finished
                ? `הבלוק הסתיים ב-${formatDateHe(t.endDate)}`
                : t.started
                  ? `שבוע ${t.week} מתוך ${t.weeks} · ${t.daysLeft === 0 ? 'היום האחרון' : t.daysLeft === 1 ? 'עוד יום אחד' : `עוד ${t.daysLeft} ימים`}`
                  : `מתחיל ב-${formatDateHe(t.startDate)}`
            }
            badge={t.kind === 'deload' ? 'שבוע דילואד' : t.kind === 'benchmark' ? 'שבוע מבחנים' : undefined}
            bar={<ProgressBar value={t.started ? t.week : 0} max={t.weeks} color="accent" />}
            note={`${t.deloadWeeks.length ? `דילואד מתוכנן: שבועות ${t.deloadWeeks.join(', ')} · ` : ''}מבחנים: ${t.benchmarkWeek}`}
          />
        </div>
      </div>
    </Card>
  )
}
