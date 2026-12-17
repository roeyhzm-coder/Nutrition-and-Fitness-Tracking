import { useState } from 'react'
import { Flag, Pencil } from 'lucide-react'
import { useAppData } from '../../context/AppDataContext'
import { useTodayKey } from '../../hooks/useTodayKey'
import { cycleWaist, planProgress, PLAN_POINTS, type BigPlan, type TrainingCycle } from '../../lib/coach'
import { displayDecimal, formatKg, formatPct, parsePositiveDecimal } from '../../lib/numericInput'
import { parseLocalDateKey, PHASE_LABELS } from '../../lib/types'
import { currentWeekNumber } from '../../lib/weeklyConsistency'
import { Button } from '../ui/button'
import { Card } from '../ui/Card'
import { IconButton } from '../ui/IconButton'
import { Modal } from '../ui/Modal'
import { NumericInput } from '../ui/NumericInput'
import { ProgressBar } from '../ui/ProgressBar'
import { FinishPhaseModal } from './FinishPhaseModal'
import { PhaseHistoryList } from './PhaseHistoryList'

type NumberKey = Exclude<keyof TrainingCycle, 'nextStep' | 'updatedAt'>
type PlanDate = Exclude<keyof BigPlan, 'updatedAt'>

const NUMBER_FIELDS: readonly [NumberKey, string][] = [
  ['baseWaistCm', 'מותן בסיס (ס״מ)'],
  ['endWaistCm', 'מותן סיום (ס״מ)'],
  ['rateMinKg', 'קצב שבועי (ק״ג), מ-'],
  ['rateMaxKg', 'קצב שבועי (ק״ג), עד'],
  ['weeklyBonusTarget', 'בונוס אימונים בשבוע'],
]

const PLAN_DATES: readonly [PlanDate, string][] = [
  ['startDate', 'תחילת התוכנית'],
  ...PLAN_POINTS.map(([key, label]): [PlanDate, string] => [key, label]),
]

function dateHe(key: string) {
  return parseLocalDateKey(key).toLocaleDateString('he-IL')
}

function PlanForm({ onDone }: { onDone: () => void }) {
  const { goal, setGoal, coach, updateCoach } = useAppData()
  const [plan, setPlan] = useState(coach.plan)
  const [name, setName] = useState(goal.phaseName)
  const [startDate, setStartDate] = useState(goal.startDate)
  const [nextStep, setNextStep] = useState(coach.cycle.nextStep)
  const [values, setValues] = useState(
    () => Object.fromEntries(NUMBER_FIELDS.map(([k]) => [k, displayDecimal(coach.cycle[k])])) as Record<NumberKey, string>,
  )
  const [error, setError] = useState('')

  function save() {
    const numbers = {} as Record<NumberKey, number>
    for (const [key, label] of NUMBER_FIELDS) {
      const n = parsePositiveDecimal(values[key])
      if (n == null) return setError(`חסר ערך תקין: ${label}`)
      numbers[key] = n
    }
    if (!(plan.startDate < plan.milestoneDate && plan.milestoneDate < plan.targetDate)) {
      return setError('התאריכים צריכים להיות לפי הסדר: התחלה, אבן דרך, יעד סופי.')
    }
    if (numbers.rateMinKg >= numbers.rateMaxKg) return setError('הקצב התחתון חייב להיות קטן מהעליון.')
    if (numbers.baseWaistCm >= numbers.endWaistCm) return setError('מותן הסיום חייב להיות גדול ממותן הבסיס.')
    const updatedAt = new Date().toISOString()
    setGoal({ ...goal, phaseName: name.trim() || goal.phaseName, startDate })
    updateCoach((prev) => ({
      ...prev,
      plan: { ...plan, updatedAt },
      cycle: { ...numbers, nextStep: nextStep.trim(), updatedAt },
    }))
    onDone()
  }

  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault()
        save()
      }}
    >
      {PLAN_DATES.map(([key, label]) => (
        <label key={key} className="block text-xs text-muted">
          {label}
          <input
            type="date"
            required
            value={plan[key]}
            onChange={(e) => setPlan((p) => ({ ...p, [key]: e.target.value }))}
            className="mt-1 field"
          />
        </label>
      ))}
      <p className="border-t border-slate-200 pt-3 text-sm font-bold text-text">המחזור הנוכחי</p>
      <label className="block text-xs text-muted">
        שם המחזור
        <input value={name} onChange={(e) => setName(e.target.value)} className="mt-1 field" />
      </label>
      <label className="block text-xs text-muted">
        תחילת המחזור
        <input type="date" required value={startDate} onChange={(e) => setStartDate(e.target.value)} className="mt-1 field" />
      </label>
      <div className="grid grid-cols-2 gap-2">
        {NUMBER_FIELDS.map(([key, label]) => (
          <label key={key} className="block text-xs text-muted">
            {label}
            <NumericInput value={values[key]} onChange={(v) => setValues((p) => ({ ...p, [key]: v }))} />
          </label>
        ))}
      </div>
      <label className="block text-xs text-muted">
        מה בא אחרי המחזור
        <input value={nextStep} onChange={(e) => setNextStep(e.target.value)} className="mt-1 field" />
      </label>
      {error ? (
        <p role="alert" className="text-xs text-red-600">
          {error}
        </p>
      ) : null}
      <Button type="submit" variant="accent" className="w-full">
        שמור
      </Button>
    </form>
  )
}

function Row({ label, value, date }: { label: string; value: string | null; date?: string | null }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-muted">{label}</dt>
      <dd className="font-semibold tabular-nums text-text">
        {value ?? '—'}
        {value && date ? <span className="ms-1 text-xs font-normal text-muted">({dateHe(date)})</span> : null}
      </dd>
    </div>
  )
}

/** The whole road: days, milestone, target, and one line on the cycle that runs now. */
export function BigPlanCard() {
  const { goal, phase, coach, latestBody, bodyLogHistory, weightLogs, weekStartsOn } = useAppData()
  const today = useTodayKey()
  const [editing, setEditing] = useState(false)
  const [finishing, setFinishing] = useState(false)
  const { cycle, plan } = coach
  const progress = planProgress(plan, today)
  const bulk = phase === 'bulk'
  const waist = cycleWaist(bodyLogHistory, goal.startDate, cycle.endWaistCm)
  const latestWeight = [...weightLogs].sort((a, b) => a.loggedAt.localeCompare(b.loggedAt)).at(-1)

  return (
    <Card
      title="התוכנית הגדולה"
      action={
        <IconButton label="עריכת התוכנית" tone="accent" onClick={() => setEditing(true)}>
          <Pencil className="size-4" strokeWidth={1.75} />
        </IconButton>
      }
    >
      <p className="font-display text-lg font-extrabold tabular-nums text-text">
        יום {progress.day.toLocaleString('en-US')} מתוך {progress.total.toLocaleString('en-US')}
      </p>
      <div className="mt-2">
        <ProgressBar value={progress.day} max={progress.total} />
      </div>
      <ul className="mt-3 space-y-1.5 text-sm">
        {PLAN_POINTS.map(([key, label]) => (
          <li key={key} className="flex justify-between gap-3">
            <span className="font-semibold text-text">{label}</span>
            <span className="tabular-nums text-muted">
              {dateHe(plan[key])}
              {plan[key] <= today ? ' ✓' : ''}
            </span>
          </li>
        ))}
      </ul>

      <p className="mt-3 border-t border-slate-200 pt-3 text-sm font-semibold tabular-nums text-text">
        {goal.phaseName}
        {bulk ? ` · מותן ${waist.latest != null ? formatKg(waist.latest) : '—'} מתוך ${formatKg(cycle.endWaistCm)} ס״מ` : ''}
      </p>
      {bulk && waist.streak > 0 ? (
        <p className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-900">
          {waist.reached
            ? `הגעת לתנאי הסיום בשתי מדידות רצופות. השלב הבא: ${cycle.nextStep}.`
            : 'מדידה אחת הגיעה ליעד. אם גם המדידה הבאה תגיע, המחזור מסתיים.'}
        </p>
      ) : null}

      <details className="mt-1">
        <summary className="min-h-11 cursor-pointer py-3 text-xs font-semibold text-blue-600">פרטי המחזור</summary>
        <dl className="space-y-1.5 text-sm">
          <Row label={PHASE_LABELS[phase]} value={`שבוע ${currentWeekNumber(goal.startDate, weekStartsOn)}`} />
          <Row label="התחלה" value={dateHe(goal.startDate)} />
          {bulk ? <Row label="מותן בסיס" value={`${formatKg(cycle.baseWaistCm)} ס״מ`} /> : null}
          <Row
            label="מותן אחרון"
            value={latestBody.waistCm != null ? `${formatKg(latestBody.waistCm)} ס״מ` : null}
            date={latestBody.waistDate}
          />
          <Row
            label="אחוז שומן אחרון"
            value={latestBody.bodyFatPct != null ? `${formatPct(latestBody.bodyFatPct)}%` : null}
            date={latestBody.bodyFatDate}
          />
          <Row
            label="שקילה אחרונה"
            value={latestWeight ? `${formatKg(latestWeight.weightKg)} ק״ג` : null}
            date={latestWeight?.loggedAt.slice(0, 10)}
          />
        </dl>
        {bulk ? (
          <p className="mt-3 text-sm text-slate-700">
            המחזור מסתיים כשהמותן {formatKg(cycle.endWaistCm)} ס״מ ומעלה בשתי מדידות רצופות. אחריו: {cycle.nextStep}.
          </p>
        ) : null}
        <Button className="mt-3 w-full" variant="surface" onClick={() => setFinishing(true)}>
          <Flag className="size-4" strokeWidth={1.75} />
          סיום המחזור והתחלת חדש
        </Button>
        <PhaseHistoryList />
      </details>

      <Modal open={editing} title="עריכת התוכנית" onClose={() => setEditing(false)}>
        <PlanForm onDone={() => setEditing(false)} />
      </Modal>
      <FinishPhaseModal open={finishing} onClose={() => setFinishing(false)} />
    </Card>
  )
}
