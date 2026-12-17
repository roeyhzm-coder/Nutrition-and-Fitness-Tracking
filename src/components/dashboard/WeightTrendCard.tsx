import { useMemo } from 'react'
import { useAppData } from '../../context/AppDataContext'
import { useTodayKey } from '../../hooks/useTodayKey'
import { weeklyWeightChange } from '../../lib/weightAnalytics'
import { Card } from '../ui/Card'

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs text-muted">{label}</p>
      <p className="mt-1 font-display text-2xl font-extrabold tabular-nums text-text">
        <span dir="ltr">{value}</span>
        <span className="ms-1 text-sm font-semibold text-muted">ק״ג</span>
      </p>
    </div>
  )
}

/** Two numbers only. The advice that follows from them appears in the AI export. */
export function WeightTrendCard() {
  const { weightLogs } = useAppData()
  const today = useTodayKey()
  const { average, change } = useMemo(() => weeklyWeightChange(weightLogs, today), [weightLogs, today])
  return (
    <Card title="מגמת משקל">
      <div className="grid grid-cols-2 gap-3">
        <Figure label="ממוצע 7 ימים" value={average != null ? average.toFixed(2) : '—'} />
        <Figure label="שינוי שבועי" value={change != null ? `${change > 0 ? '+' : ''}${change.toFixed(2)}` : '—'} />
      </div>
    </Card>
  )
}
