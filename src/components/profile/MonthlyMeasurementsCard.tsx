import { useMemo } from 'react'
import { useAppData } from '../../context/AppDataContext'
import { useBlockPeriods } from '../../hooks/useBlockPeriods'
import { useTodayKey } from '../../hooks/useTodayKey'
import { blockTimeline } from '../../lib/blockCycle'
import { blockMeasureDue, BODY_LOG_FIELDS, bodyLogDeltas, measuresByBlock, formatMeasure, formatSigned, shoulderWaistTrend } from '../../lib/bodyLog'
import { Card } from '../ui/Card'
import { BodyLogForm, BodyLogHistoryButton, deltaTone, formatDayHe } from './BodyLogHistory'

const RECENT = 3

/** Opening and latest reading of every field, block by block. */
function BlockComparison() {
  const { bodyLogHistory } = useAppData()
  const periods = useBlockPeriods()
  const blocks = useMemo(() => measuresByBlock(bodyLogHistory, periods), [bodyLogHistory, periods])
  if (!blocks.length) return null
  return (
    <details className="mb-3 rounded-2xl border border-slate-200 px-3">
      <summary className="min-h-11 cursor-pointer py-3 text-xs font-bold text-text">השוואת מדידות לפי בלוקים</summary>
      <ol className="space-y-3 pb-3">
        {blocks.map((b) => (
          <li key={`${b.name}-${b.startDate}`}>
            <p className="text-xs font-bold text-text">
              {b.name} <span className="font-normal text-muted">· מ-{formatDayHe(b.startDate)}</span>
            </p>
            <ul className="mt-1 divide-y divide-slate-100 text-xs">
              {b.fields.map((f) => {
                const delta = f.change ?? f.vsPreviousBlock
                return (
                  <li key={f.key} className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 py-1.5">
                    <span className="text-muted">{f.short}</span>
                    <span className="flex items-center gap-1.5 tabular-nums text-text">
                      <bdi dir="ltr" className="font-semibold">
                        {f.change != null ? `${f.first} ➔ ${f.last}` : f.last}
                      </bdi>
                      {delta != null ? (
                        <span className={`rounded-full px-1.5 py-0.5 text-[11px] font-bold ${deltaTone(delta, f.lowerIsBetter)}`}>
                          <bdi dir={delta === 0 ? 'rtl' : 'ltr'}>{formatSigned(delta, f.unit)}</bdi>
                          {f.change == null ? ' מהבלוק הקודם' : ''}
                        </span>
                      ) : null}
                    </span>
                  </li>
                )
              })}
            </ul>
          </li>
        ))}
      </ol>
    </details>
  )
}

/** Trend, the live calculator, latest readings and the full history table. */
export function MonthlyMeasurementsCard() {
  const { bodyLogHistory, latestBody, coach, skillTree } = useAppData()
  const timeline = blockTimeline(skillTree, useTodayKey())
  const due = blockMeasureDue(bodyLogHistory, timeline)
  const ratios = useMemo(() => shoulderWaistTrend(bodyLogHistory), [bodyLogHistory])
  const deltas = useMemo(() => bodyLogDeltas(bodyLogHistory), [bodyLogHistory])
  const recent = useMemo(() => [...bodyLogHistory].reverse().slice(0, RECENT), [bodyLogHistory])
  const trend =
    latestBody.baselineFatPct != null && latestBody.bodyFatPct != null
      ? Math.round((latestBody.bodyFatPct - latestBody.baselineFatPct) * 100) / 100
      : null

  return (
    <Card title="מדידות גוף ומחשבון אחוז שומן">
      {due ? (
        <p className="mb-3 rounded-2xl bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900">
          {due === 'start'
            ? `${timeline.label} התחיל בלי מדידת היקפים מלאה. כדאי למדוד כשנוח.`
            : `${timeline.label} מסתיים: כדאי למדוד היקפים מלאים לסיכום.`}
        </p>
      ) : null}
      <div className="mb-4 flex flex-wrap items-center gap-2 rounded-2xl bg-slate-50 px-3 py-2.5">
        <p className="font-display text-lg font-extrabold tabular-nums text-text" dir="ltr">
          {latestBody.baselineFatPct != null && latestBody.bodyFatPct != null
            ? `${formatMeasure(latestBody.baselineFatPct, '%')} ➔ ${formatMeasure(latestBody.bodyFatPct, '%')}`
            : formatMeasure(latestBody.bodyFatPct, '%')}
        </p>
        {trend != null ? (
          <span className={`rounded-full px-2 py-0.5 text-xs font-bold tabular-nums ${deltaTone(trend, true)}`} dir="ltr">
            {formatSigned(trend, '%')}
          </span>
        ) : null}
        <p className="w-full text-[11px] text-muted">
          מגמת שומן מתחילת הבלוק
          {latestBody.bodyFatDate ? ` · נמדד ב-${formatDayHe(latestBody.bodyFatDate)}` : ''}
          {latestBody.waistCm != null
            ? ` · מותן ${formatMeasure(latestBody.waistCm, 'ס"מ')}${latestBody.waistDate ? ` (${formatDayHe(latestBody.waistDate)})` : ''}`
            : ''}
          {latestBody.shoulderWaistRatio != null
            ? ` · יחס כתפיים:מותן ${latestBody.shoulderWaistRatio.toFixed(2)} (יעד ≥ ${coach.goal.shoulderWaistTarget})`
            : ''}
        </p>
      </div>

      <div className="mb-4">
        <BodyLogForm />
      </div>

      {recent.length ? (
        <>
          <p className="mb-1.5 text-xs font-semibold text-muted">מדידות אחרונות</p>
          <ol className="mb-3 space-y-2" aria-label="מדידות אחרונות">
            {recent.map((entry) => {
              const row = deltas.get(entry.id) ?? {}
              return (
                <li key={entry.id} className="rounded-2xl border border-slate-200 bg-white px-3 py-2">
                  <p className="text-sm font-bold tabular-nums text-text">
                    {formatDayHe(entry.date)}
                    {entry.note ? <span className="ms-2 text-xs font-normal text-muted">{entry.note}</span> : null}
                  </p>
                  <ul className="mt-1 flex flex-wrap gap-1.5">
                    {BODY_LOG_FIELDS.map((f) => {
                      const d = row[f.key]
                      if (!d) return null
                      return (
                        <li key={f.key} className="rounded-xl bg-slate-50 px-2 py-1 text-[11px]">
                          <span className="text-muted">{f.short} </span>
                          <span className="font-bold tabular-nums text-text">{formatMeasure(d.value, f.unit)}</span>
                          {d.vsPrevious != null ? (
                            <span
                              className={`ms-1 rounded-full px-1.5 font-bold tabular-nums ${deltaTone(d.vsPrevious, f.lowerIsBetter)}`}
                              dir="ltr"
                            >
                              {formatSigned(d.vsPrevious, f.unit)}
                            </span>
                          ) : null}
                        </li>
                      )
                    })}
                    {ratios.has(entry.id) ? (
                      <li className="rounded-xl bg-blue-50 px-2 py-1 text-[11px] text-blue-900">
                        כתפיים:מותן <span className="font-bold tabular-nums">{ratios.get(entry.id)!.value.toFixed(2)}</span>
                        {ratios.get(entry.id)!.vsPrevious ? (
                          <span className="ms-1 font-bold tabular-nums" dir="ltr">
                            {ratios.get(entry.id)!.vsPrevious! > 0 ? '+' : ''}
                            {ratios.get(entry.id)!.vsPrevious!.toFixed(2)}
                          </span>
                        ) : null}
                      </li>
                    ) : null}
                  </ul>
                </li>
              )
            })}
          </ol>
        </>
      ) : (
        <p className="mb-3 text-sm text-muted">אין מדידות עדיין.</p>
      )}

      <BlockComparison />
      <BodyLogHistoryButton />
    </Card>
  )
}
