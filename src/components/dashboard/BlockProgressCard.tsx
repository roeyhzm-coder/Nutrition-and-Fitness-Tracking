import { Link } from 'react-router-dom'
import { useAppData } from '../../context/AppDataContext'
import { useTodayKey } from '../../hooks/useTodayKey'
import { blockTimeline, formatDateHe } from '../../lib/blockCycle'
import { ProgressBar } from '../ui/ProgressBar'

/** Where the training block stands today; opens the block management in Workouts. */
export function BlockProgressCard() {
  const { skillTree } = useAppData()
  const t = blockTimeline(skillTree, useTodayKey())
  return (
    <Link
      to="/workouts#block"
      aria-label={`${t.name}, ניהול הבלוק`}
      className="block rounded-2xl border border-slate-200 bg-white p-4 shadow-sm shadow-slate-200/80 transition hover:border-blue-200"
    >
      <p className="text-sm font-bold tabular-nums text-text">
        {t.started
          ? `${t.label} · יום ${t.day} מתוך ${t.totalDays} · שבוע ${t.week} מתוך ${t.weeks}`
          : `${t.label} · מתחיל ב-${formatDateHe(t.startDate)}`}
      </p>
      <div className="my-2.5">
        <ProgressBar value={t.started ? t.day : 0} max={t.totalDays} color={t.due ? 'warn' : 'primary'} />
      </div>
      <p className="text-xs tabular-nums text-muted">
        {t.due ? 'הגיע הזמן למבדקי סיום · ' : ''}סיום: {formatDateHe(t.endDate)}
      </p>
    </Link>
  )
}
