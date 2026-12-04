import { useMemo, useState } from 'react'
import { CircleCheck, Scale } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useAppData } from '../../context/AppDataContext'
import { formatKg, parsePositiveDecimal } from '../../lib/numericInput'
import { localDateKey } from '../../lib/types'
import {
  computeWeightTrajectory,
  saturdayCheckinDismissKey,
  saturdayOfWeek,
} from '../../lib/weightAnalytics'
import { sortWeightEntriesDesc, weightEntryOn } from '../../lib/weightLog'
import { Button } from '../ui/button'
import { Card } from '../ui/Card'
import { NumericInput } from '../ui/NumericInput'

function fmtSignedKg(value: number | null | undefined, digits = 2) {
  if (value == null || !Number.isFinite(value)) return '—'
  const sign = value > 0 ? '+' : ''
  return `${sign}${value.toFixed(digits)}`
}

const STATUS_PILL: Record<string, string> = {
  on_track: 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200',
  watch: 'bg-amber-50 text-amber-900 ring-1 ring-amber-200',
  off_track: 'bg-rose-50 text-rose-800 ring-1 ring-rose-200',
  insufficient_data: 'bg-slate-100 text-slate-600 ring-1 ring-slate-200',
}

export function DailyWeightCard() {
  const { weightLogs, addWeight, updateWeight, goal, phase } = useAppData()
  const today = localDateKey()
  const latest = sortWeightEntriesDesc(weightLogs).find((e) => e.weightKg > 0)
  const todayEntry = weightEntryOn(weightLogs, today)
  const [date, setDate] = useState(today)
  const [weight, setWeight] = useState('')
  const [saved, setSaved] = useState(false)
  const [statusOpen, setStatusOpen] = useState(false)
  const updatingToday = date === today && !!todayEntry

  const trajectory = useMemo(() => {
    const startWeight = goal.startWeightKg ?? 71
    const targetWeight = goal.targetWeightKg ?? 77
    return computeWeightTrajectory(weightLogs, {
      startWeight,
      targetWeight,
      startDate: goal.startDate,
      durationDays: goal.totalDays || 210,
      phaseType: phase,
    }, today)
  }, [weightLogs, goal, phase, today])

  const isSaturday = new Date().getDay() === 6
  const satKey = saturdayOfWeek(today)
  const dismissKey = saturdayCheckinDismissKey(satKey)
  const [saturdayDismissed, setSaturdayDismissed] = useState(() => {
    try {
      return localStorage.getItem(dismissKey) === '1'
    } catch {
      return false
    }
  })
  const showSaturdayBanner =
    isSaturday && trajectory.hasEnoughData && trajectory.status !== 'insufficient_data' && !saturdayDismissed

  function dismissSaturday() {
    try {
      localStorage.setItem(dismissKey, '1')
    } catch {
      /* ignore */
    }
    setSaturdayDismissed(true)
  }

  return (
    <Card
      title="שקילה יומית"
      action={
        <span className="flex items-center gap-1 text-xs text-muted">
          <Scale className="size-3.5 text-blue-600" strokeWidth={1.75} />
          {latest ? `${formatKg(latest.weightKg)} ק״ג` : 'אין מדידה'}
        </span>
      }
    >
      <div className="mb-3 space-y-2 rounded-2xl border border-slate-200 bg-slate-50/80 px-3 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-sm font-extrabold tabular-nums text-text">
            ממוצע 7 ימים:{' '}
            {trajectory.avg7d != null ? `${trajectory.avg7d.toFixed(2)} ק״ג` : '—'}
          </p>
          {trajectory.weeklyRate != null ? (
            <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-bold tabular-nums text-slate-700 ring-1 ring-slate-200">
              {fmtSignedKg(trajectory.weeklyRate)} ק״ג/שבוע
            </span>
          ) : null}
          <button
            type="button"
            onClick={() => setStatusOpen((v) => !v)}
            className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${STATUS_PILL[trajectory.status] ?? STATUS_PILL.insufficient_data}`}
          >
            {trajectory.statusLabel}
          </button>
        </div>
        {statusOpen ? (
          <p className="text-[11px] leading-snug text-muted">
            צפוי להיום:{' '}
            {trajectory.expectedWeightToday != null
              ? `${trajectory.expectedWeightToday.toFixed(1)} ק״ג`
              : '—'}{' '}
            · סטייה: {fmtSignedKg(trajectory.deviationFromPlan, 1)} ק״ג · טווח יעד:{' '}
            {trajectory.targetRateLabel}
          </p>
        ) : null}
      </div>

      {showSaturdayBanner ? (
        <div
          className={[
            'mb-3 rounded-2xl px-3 py-2.5 text-xs leading-snug ring-1',
            trajectory.status === 'on_track'
              ? 'bg-emerald-50 text-emerald-900 ring-emerald-200'
              : trajectory.status === 'watch'
                ? 'bg-amber-50 text-amber-950 ring-amber-200'
                : 'bg-rose-50 text-rose-900 ring-rose-200',
          ].join(' ')}
        >
          <div className="flex items-start justify-between gap-2">
            <p className="font-extrabold">בדיקה שבועית · שבת</p>
            <button
              type="button"
              onClick={dismissSaturday}
              className="shrink-0 text-[10px] font-semibold opacity-70 hover:opacity-100"
            >
              סגור
            </button>
          </div>
          <p className="mt-1">
            {trajectory.status === 'on_track'
              ? 'הממוצע השבועי במסלול — ממשיכים כרגיל ללא שינוי בתפריט.'
              : trajectory.status === 'watch'
                ? 'הקצב מעט גבולי השבוע — המתן שבוע נוסף לפני שינוי קלוריות.'
                : 'יצאת מאיזון מול התוכנית — מומלץ להתייעץ עם ה-AI לכיול תזונה.'}
          </p>
          {trajectory.status === 'off_track' ? (
            <Link
              to="/export"
              className="mt-2 inline-flex min-h-9 items-center rounded-xl bg-rose-700 px-3 text-[11px] font-bold text-white"
            >
              ייצוא ל-AI
            </Link>
          ) : null}
        </div>
      ) : null}

      {todayEntry ? (
        <p
          role="status"
          className="mb-3 flex items-center gap-2 rounded-2xl border border-emerald-300 bg-emerald-50 px-3 py-2.5 text-sm font-bold text-emerald-800"
        >
          <CircleCheck className="size-5 shrink-0 text-emerald-600" strokeWidth={2.25} />
          <span>
            ✓ שקילה להיום הוזנה בהצלחה (
            <span className="tabular-nums">{formatKg(todayEntry.weightKg)}</span> ק״ג)
          </span>
        </p>
      ) : (
        <p className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-muted">
          <span className="size-1.5 rounded-full bg-slate-400" aria-hidden />
          טרם הוזנה שקילה להיום
        </p>
      )}
      <form
        className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_1fr_auto]"
        onSubmit={(e) => {
          e.preventDefault()
          const w = parsePositiveDecimal(weight)
          if (w == null) return
          if (updatingToday && todayEntry) updateWeight(todayEntry.id, { weightKg: w })
          else addWeight({ weightKg: w, loggedAt: date })
          setWeight('')
          setSaved(true)
          window.setTimeout(() => setSaved(false), 2000)
        }}
      >
        <label className="block text-xs text-muted">
          תאריך
          <input
            type="date"
            value={date}
            max={today}
            onChange={(e) => setDate(e.target.value)}
            className="mt-1 field"
            required
          />
        </label>
        <label className="block text-xs text-muted">
          {updatingToday ? 'משקל מעודכן להיום (ק״ג)' : 'משקל (ק״ג)'}
          <NumericInput
            value={weight}
            onChange={setWeight}
            placeholder={
              updatingToday && todayEntry
                ? formatKg(todayEntry.weightKg)
                : latest
                  ? formatKg(latest.weightKg)
                  : '70.00'
            }
            required
          />
        </label>
        <div className="flex items-end">
          <Button
            type="submit"
            variant={updatingToday ? 'surface' : 'accent'}
            className="w-full min-w-24 sm:w-auto"
          >
            {saved ? 'נשמר ✓' : updatingToday ? 'עדכן שקילה של היום' : 'שמור שקילה'}
          </Button>
        </div>
      </form>
    </Card>
  )
}
