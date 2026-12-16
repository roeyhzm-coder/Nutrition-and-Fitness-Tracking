import { useState } from 'react'
import { Flag, Pencil } from 'lucide-react'
import { useAppData } from '../../context/AppDataContext'
import type { TrainingCycle } from '../../lib/coach'
import { displayDecimal, formatKg, formatPct, parsePositiveDecimal } from '../../lib/numericInput'
import { parseLocalDateKey, PHASE_LABELS } from '../../lib/types'
import { currentWeekNumber } from '../../lib/weeklyConsistency'
import { Button } from '../ui/button'
import { Card } from '../ui/Card'
import { IconButton } from '../ui/IconButton'
import { Modal } from '../ui/Modal'
import { NumericInput } from '../ui/NumericInput'
import { ProgressBar } from '../ui/ProgressBar'

type NumberKey = Exclude<keyof TrainingCycle, 'nextStep' | 'updatedAt'>

const NUMBER_FIELDS: readonly [NumberKey, string][] = [
  ['baseWaistCm', 'מותן בסיס (ס״מ)'],
  ['weeklyBonusTarget', 'בונוס אימונים בשבוע'],
  ['endWaistMinCm', 'מותן סיום, מ-'],
  ['endWaistMaxCm', 'מותן סיום, עד'],
  ['endBodyFatMinPct', 'שומן סיום (%), מ-'],
  ['endBodyFatMaxPct', 'שומן סיום (%), עד'],
  ['rateMinKg', 'קצב שבועי (ק״ג), מ-'],
  ['rateMaxKg', 'קצב שבועי (ק״ג), עד'],
]

function dateHe(key: string) {
  return parseLocalDateKey(key).toLocaleDateString('he-IL')
}

function CycleForm({ onDone }: { onDone: () => void }) {
  const { goal, setGoal, coach, updateCoach } = useAppData()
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
    if (
      numbers.rateMinKg >= numbers.rateMaxKg ||
      numbers.endWaistMinCm > numbers.endWaistMaxCm ||
      numbers.endBodyFatMinPct > numbers.endBodyFatMaxPct
    ) {
      return setError('הערך התחתון חייב להיות קטן מהעליון.')
    }
    setGoal({ ...goal, phaseName: name.trim() || goal.phaseName, startDate })
    updateCoach((prev) => ({
      ...prev,
      cycle: { ...numbers, nextStep: nextStep.trim(), updatedAt: new Date().toISOString() },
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
      <label className="block text-xs text-muted">
        שם המחזור
        <input value={name} onChange={(e) => setName(e.target.value)} className="mt-1 field" />
      </label>
      <label className="block text-xs text-muted">
        תאריך התחלה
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

/** Active cycle: when it started, what ends it and how close the waist is. */
export function CycleCard({ onFinish }: { onFinish: () => void }) {
  const { goal, phase, coach, latestBody, weightLogs, weekStartsOn } = useAppData()
  const [editing, setEditing] = useState(false)
  const { cycle } = coach
  const bulk = phase === 'bulk'
  const waist = latestBody.waistCm
  const gained = waist != null ? Math.max(0, waist - cycle.baseWaistCm) : 0
  // The opening measurement describes the start of the cycle; it can't end it.
  const during = (date: string | null) => date != null && date > goal.startDate
  const reached =
    (waist != null && during(latestBody.waistDate) && waist >= cycle.endWaistMinCm) ||
    (latestBody.bodyFatPct != null && during(latestBody.bodyFatDate) && latestBody.bodyFatPct >= cycle.endBodyFatMinPct)
  const latestWeight = [...weightLogs].sort((a, b) => a.loggedAt.localeCompare(b.loggedAt)).at(-1)

  return (
    <Card
      title="המחזור הנוכחי"
      action={
        <IconButton label="עריכת מחזור" tone="accent" onClick={() => setEditing(true)}>
          <Pencil className="size-4" strokeWidth={1.75} />
        </IconButton>
      }
    >
      <p className="font-display text-lg font-extrabold text-text">{goal.phaseName}</p>
      <p className="mt-0.5 text-xs text-muted">
        {PHASE_LABELS[phase]} · שבוע {currentWeekNumber(goal.startDate, weekStartsOn)} · התחיל ב-{dateHe(goal.startDate)}
      </p>

      {bulk ? (
        <>
          <div className="mt-4 flex items-baseline justify-between text-xs text-muted">
            <span>מותן בסיס {formatKg(cycle.baseWaistCm)}</span>
            <span>
              סיום {formatKg(cycle.endWaistMinCm)}–{formatKg(cycle.endWaistMaxCm)} ס״מ
            </span>
          </div>
          <div className="mt-1.5">
            <ProgressBar
              value={gained}
              max={Math.max(0.1, cycle.endWaistMinCm - cycle.baseWaistCm)}
              color={reached ? 'warn' : 'primary'}
            />
          </div>
        </>
      ) : null}

      <dl className="mt-3 space-y-1.5 text-sm">
        <div className="flex justify-between gap-3">
          <dt className="text-muted">מותן אחרון</dt>
          <dd className="font-semibold tabular-nums text-text">
            {waist != null ? `${formatKg(waist)} ס״מ` : '—'}
            {latestBody.waistDate ? <span className="ms-1 text-xs font-normal text-muted">({dateHe(latestBody.waistDate)})</span> : null}
          </dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-muted">אחוז שומן אחרון</dt>
          <dd className="font-semibold tabular-nums text-text">
            {latestBody.bodyFatPct != null ? `${formatPct(latestBody.bodyFatPct)}%` : '—'}
            {latestBody.bodyFatDate ? <span className="ms-1 text-xs font-normal text-muted">({dateHe(latestBody.bodyFatDate)})</span> : null}
          </dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-muted">שקילה אחרונה</dt>
          <dd className="font-semibold tabular-nums text-text">
            {latestWeight ? `${formatKg(latestWeight.weightKg)} ק״ג` : '—'}
            {latestWeight ? (
              <span className="ms-1 text-xs font-normal text-muted">({dateHe(latestWeight.loggedAt.slice(0, 10))})</span>
            ) : null}
          </dd>
        </div>
      </dl>

      {bulk ? (
        <p className={`mt-3 rounded-xl px-3 py-2 text-sm ${reached ? 'bg-amber-50 font-semibold text-amber-900' : 'bg-slate-50 text-slate-700'}`}>
          {reached
            ? `הגעת לתנאי הסיום. השלב הבא: ${cycle.nextStep}.`
            : `המחזור מסתיים כשהמותן מגיע ל-${formatKg(cycle.endWaistMinCm)} ס״מ או השומן ל-${formatPct(cycle.endBodyFatMinPct)}%. אחריו: ${cycle.nextStep}.`}
        </p>
      ) : null}

      <Button className="mt-3 w-full" variant="surface" onClick={onFinish}>
        <Flag className="size-4" strokeWidth={1.75} />
        סיום המחזור והתחלת חדש
      </Button>

      <Modal open={editing} title="עריכת מחזור" onClose={() => setEditing(false)}>
        <CycleForm onDone={() => setEditing(false)} />
      </Modal>
    </Card>
  )
}
