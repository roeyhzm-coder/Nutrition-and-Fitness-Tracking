import { useMemo } from 'react'
import { useAppData } from '../../context/AppDataContext'
import { useTodayKey } from '../../hooks/useTodayKey'
import { computeWeightTrend, type TrendStatus } from '../../lib/weightAnalytics'
import { Card } from '../ui/Card'

const TONE: Record<TrendStatus, string> = {
  on_track: 'bg-emerald-50 text-emerald-900',
  watch: 'bg-slate-50 text-slate-700',
  high: 'bg-amber-50 text-amber-900',
  low: 'bg-amber-50 text-amber-900',
  rebound: 'bg-blue-50 text-blue-900',
  insufficient_data: 'bg-slate-50 text-slate-600',
}

/** 7-day average, weekly pace inside the cycle's range and the action that follows. */
export function WeightTrendCard() {
  const { weightLogs, phase, coach, consistencyWeekNotes } = useAppData()
  const today = useTodayKey()
  const { rateMinKg, rateMaxKg } = coach.cycle
  const trend = useMemo(
    () => computeWeightTrend(weightLogs, { phaseType: phase, rateMinKg, rateMaxKg, weekNotes: consistencyWeekNotes }, today),
    [weightLogs, phase, rateMinKg, rateMaxKg, consistencyWeekNotes, today],
  )
  const { rateMin, rateMax, weeklyRate } = trend

  // Scale: the target range fills the middle half of the bar.
  const span = Math.max(0.05, rateMax - rateMin)
  const from = rateMin - span / 2
  const position = weeklyRate == null ? null : Math.max(2, Math.min(98, ((weeklyRate - from) / (span * 2)) * 100))

  return (
    <Card title="מגמת משקל">
      <div className="grid grid-cols-2 gap-3">
        <div>
          <p className="text-xs text-muted">ממוצע 7 ימים · {trend.count7d} שקילות</p>
          <p className="mt-1 font-display text-2xl font-extrabold tabular-nums text-text">
            {trend.avg7d != null ? trend.avg7d.toFixed(2) : '—'}
            <span className="ms-1 text-sm font-semibold text-muted">ק״ג</span>
          </p>
        </div>
        <div>
          <p className="text-xs text-muted">קצב שבועי</p>
          <p className="mt-1 font-display text-2xl font-extrabold tabular-nums text-text">
            <span dir="ltr">{weeklyRate != null ? `${weeklyRate > 0 ? '+' : ''}${weeklyRate.toFixed(2)}` : '—'}</span>
            <span className="ms-1 text-sm font-semibold text-muted">ק״ג</span>
          </p>
        </div>
      </div>

      <div className="mt-4" dir="ltr" aria-hidden>
        <div className="relative h-2.5 rounded-full bg-slate-100">
          <div className="absolute inset-y-0 left-1/4 w-1/2 rounded-full bg-emerald-200" />
          {position != null ? (
            <span
              className="absolute top-1/2 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-blue-600 shadow"
              style={{ left: `${position}%` }}
            />
          ) : null}
        </div>
        <div className="relative mt-1 h-4 text-[11px] tabular-nums text-muted">
          <span className="absolute left-1/4 -translate-x-1/2">{rateMin.toFixed(2)}</span>
          <span className="absolute left-3/4 -translate-x-1/2">{rateMax.toFixed(2)}</span>
        </div>
      </div>

      <div className={`mt-3 rounded-xl px-3 py-2.5 text-sm ${TONE[trend.status]}`}>
        <p className="font-bold">{trend.statusLabel}</p>
        <p className="mt-0.5">{trend.action}</p>
        <p className="mt-1 text-xs opacity-80">{trend.reason}</p>
      </div>
    </Card>
  )
}
