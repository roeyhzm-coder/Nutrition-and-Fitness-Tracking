import { useMemo } from 'react'
import { BatteryLow } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useAppData } from '../../context/AppDataContext'
import { useWorkoutSession } from '../../context/WorkoutSessionContext'
import { useTodayKey } from '../../hooks/useTodayKey'
import { deloadStatus, LOADED_WEEKS_LIMIT, weekKeyOf } from '../../lib/deloadSignals'
import { Card } from '../ui/Card'

function useDeload() {
  const { coach, weekStartsOn, skillTree } = useAppData()
  const { workoutLogs } = useWorkoutSession()
  const today = useTodayKey()
  const status = useMemo(
    () =>
      deloadStatus({
        logs: workoutLogs,
        meta: coach.workoutMeta,
        weekSignals: coach.weekSignals,
        weekStartsOn,
        blockStart: skillTree.blockStartDate,
        today,
      }),
    [workoutLogs, coach.workoutMeta, coach.weekSignals, weekStartsOn, skillTree.blockStartDate, today],
  )
  return { status, weekKey: weekKeyOf(today, weekStartsOn) }
}

/** Dashboard line, shown only while a deload is recommended. */
export function DeloadNotice() {
  const { status } = useDeload()
  if (!status.recommend) return null
  return (
    <Link
      to="/workouts"
      className="flex items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900"
    >
      <BatteryLow className="size-4 shrink-0" strokeWidth={2} />
      מומלץ שבוע דילואד: {status.reason}
    </Link>
  )
}

function Signal({ on, label, detail }: { on: boolean; label: string; detail?: string }) {
  return (
    <li className="flex items-start gap-2 text-sm">
      <span aria-hidden className={`mt-1.5 size-2 shrink-0 rounded-full ${on ? 'bg-amber-500' : 'bg-slate-300'}`} />
      <span className="min-w-0 flex-1 text-text">
        {label}
        {detail ? <span className="block text-xs text-muted">{detail}</span> : null}
      </span>
      <span className={`shrink-0 text-xs font-semibold ${on ? 'text-amber-700' : 'text-muted'}`}>{on ? 'כן' : 'לא'}</span>
    </li>
  )
}

function toggleClass(on: boolean) {
  return [
    'min-h-11 rounded-2xl px-3 text-xs font-semibold transition',
    on ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200',
  ].join(' ')
}

/** Three deload signals, the loaded-weeks count and two weekly toggles. */
export function DeloadCard() {
  const { coach, updateCoach } = useAppData()
  const { status, weekKey } = useDeload()
  const week = coach.weekSignals[weekKey]
  const lowWeek = week?.lowWeek ?? false
  const deload = week?.deload ?? false

  function toggle(patch: { lowWeek?: boolean; deload?: boolean }) {
    updateCoach((prev) => ({
      ...prev,
      weekSignals: {
        ...prev.weekSignals,
        [weekKey]: { lowWeek, deload, ...patch, updatedAt: new Date().toISOString() },
      },
    }))
  }

  return (
    <Card title="דילואד לפי סימנים">
      <p
        className={`mb-3 rounded-xl px-3 py-2 text-sm font-semibold ${
          status.recommend ? 'bg-amber-50 text-amber-900' : 'bg-slate-50 text-slate-700'
        }`}
      >
        {status.deloadThisWeek
          ? 'השבוע הוא שבוע דילואד.'
          : status.recommend
            ? `מומלץ דילואד השבוע: ${status.reason}.`
            : 'אפשר להמשיך כרגיל.'}
      </p>
      <ul className="space-y-2">
        <Signal
          on={status.dropSignal}
          label="ירידה בסט העליון בשני אימונים ברצף, ביותר מתרגיל אחד"
          detail={status.drops.length ? status.drops.join(', ') : undefined}
        />
        <Signal
          on={status.painSignal}
          label="כאב מפרק מעל 48 שעות"
          detail={status.painAreas.length ? status.painAreas.join(', ') : undefined}
        />
        <Signal on={status.lowWeekSignal} label="שבוע של שינה גרועה או חוסר מוטיבציה" />
      </ul>
      <p className="mt-3 text-xs text-muted">
        שבועות עמוסים ברצף: {status.loadedWeeks} מתוך {LOADED_WEEKS_LIMIT}. שניים מתוך שלושת הסימנים מספיקים להמלצה.
      </p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button type="button" aria-pressed={lowWeek} onClick={() => toggle({ lowWeek: !lowWeek })} className={toggleClass(lowWeek)}>
          שינה גרועה / בלי חשק השבוע
        </button>
        <button type="button" aria-pressed={deload} onClick={() => toggle({ deload: !deload })} className={toggleClass(deload)}>
          השבוע דילואד
        </button>
      </div>
    </Card>
  )
}
