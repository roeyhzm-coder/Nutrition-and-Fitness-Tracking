import type { ReactNode } from 'react'
import { useAppData } from '../../context/AppDataContext'
import { useCycleProgress } from '../../hooks/useCycleProgress'
import { useTodayKey } from '../../hooks/useTodayKey'
import { blockTimeline, formatDateHe } from '../../lib/blockCycle'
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
  note: string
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
      <p className="text-xs leading-relaxed text-muted">{note}</p>
    </section>
  )
}

/** The next few months in one card: the weight cycle and the training block. */
export function CurrentFocusCard() {
  const { skillTree } = useAppData()
  const { cycle, progress, name, week, hasTarget, bulk } = useCycleProgress()
  const t = blockTimeline(skillTree, useTodayKey())
  const badge = !hasTarget
    ? undefined
    : progress.remaining == null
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
          title={`המחזור הנוכחי (${name} · לפי משקל בלבד)`}
          label={`${name} · שבוע ${week}`}
          badge={badge}
          bar={
            <div className="space-y-2">
              <p className="text-sm tabular-nums text-slate-700">
                <bdi dir="ltr">
                  {cycle.startWeightKg.toFixed(1)} ➔{' '}
                  <span className="font-display text-lg font-extrabold text-text">{progress.current?.toFixed(1) ?? '—'}</span>
                  {hasTarget ? ` / ${cycle.targetWeightKg.toFixed(1)}` : ''}
                </bdi>{' '}
                ק״ג
              </p>
              {hasTarget ? <ProgressBar value={progress.fraction * 100} max={100} /> : null}
            </div>
          }
          note={
            bulk ? (
              `קצב יעד: ${cycle.rateMinKg.toFixed(2)}–${cycle.rateMaxKg.toFixed(2)} ק״ג בשבוע · בסיום: חיטוב קצר (4–6 שבועות)`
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
