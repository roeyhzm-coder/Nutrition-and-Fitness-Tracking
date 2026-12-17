import { useMemo, useState } from 'react'
import { useAppData } from '../../context/AppDataContext'
import {
  parseDecimal,
  parsePositiveDecimal,
} from '../../lib/numericInput'
import { useTodayKey } from '../../hooks/useTodayKey'
import { shiftDateKey } from '../../lib/aiCheckin'
import { CYCLE_NAME } from '../../lib/coach'
import { sevenDayAverage } from '../../lib/weightAnalytics'
import { summarizePhase } from '../../lib/phaseHistory'
import type { MacroTargets, Phase } from '../../lib/types'
import { PHASE_LABELS, PHASES } from '../../lib/types'
import { Button } from '../ui/button'
import { Modal } from '../ui/Modal'
import { NumericInput } from '../ui/NumericInput'

type FinishPhaseModalProps = {
  open: boolean
  onClose: () => void
  /** Phase picked for the new cycle; by default a cut follows a bulk. */
  nextPhase?: Phase
}

type Form = {
  phase: Phase
  phaseName: string
  targetEndDate: string
  targetWeightKg: string
  targetBodyFatPct: string
} & Record<keyof MacroTargets, string>

const MACRO_FIELDS: ReadonlyArray<[keyof MacroTargets, string]> = [
  ['calories', 'קלוריות'],
  ['protein', 'חלבון (ג׳)'],
  ['carbs', 'פחמימה (ג׳)'],
  ['fats', 'שומן (ג׳)'],
]

const DURATION_PRESETS = [28, 35, 42, 189]

const inputClass = 'mt-1 field'

function fmt(value: number | null, unit: string) {
  return value != null ? `${value}${unit}` : 'לא צוין'
}

function parseOptional(raw: string) {
  return parsePositiveDecimal(raw)
}

export function FinishPhaseModal({ open, onClose, nextPhase }: FinishPhaseModalProps) {
  const {
    phase,
    goal,
    macroTargets,
    macroPresets,
    weightLogs,
    foodLogs,
    finishPhase,
    coach,
    bodyLogHistory,
  } = useAppData()
  const today = useTodayKey()
  const openingPhase = nextPhase ?? (phase === 'bulk' ? 'cut' : 'bulk')
  /** A cut or a maintenance is short; a bulk gets the length of the first one. */
  const suggestedEnd = (next: Phase) => shiftDateKey(today, next === 'bulk' ? 189 : 35)
  const average = useMemo(() => sevenDayAverage(weightLogs, today).avg, [weightLogs, today])
  const [error, setError] = useState('')

  const summary = useMemo(
    () =>
      summarizePhase({
        phase,
        goal,
        macroTargets,
        weightLogs,
        foodLogs,
        cycleStartWeightKg: coach.cycle.startWeightKg,
        cycleTargetEndDate: coach.cycle.targetEndDate,
        bodyLog: bodyLogHistory,
      }),
    [phase, goal, macroTargets, weightLogs, foodLogs, coach.cycle.startWeightKg, coach.cycle.targetEndDate, bodyLogHistory],
  )

  /** A cut takes off 2–2.5 kg; the next bulk is one 5 kg step, up to the final goal. */
  function suggestedTarget(next: Phase): string {
    if (average == null || next === 'maintain') return ''
    const kg = next === 'cut' ? average - 2.5 : Math.min(average + 5, goal.masterTargetWeightKg ?? Infinity)
    return kg > average || next === 'cut' ? String(Math.round(kg * 10) / 10) : ''
  }

  const initialForm = (next: Phase): Form => {
    const m = macroPresets[next]
    return {
      phase: next,
      phaseName: '',
      targetEndDate: suggestedEnd(next),
      targetWeightKg: suggestedTarget(next),
      targetBodyFatPct: '',
      calories: String(m.calories),
      protein: String(m.protein),
      carbs: String(m.carbs),
      fats: String(m.fats),
    }
  }

  const [form, setForm] = useState<Form>(() => initialForm(openingPhase))
  const [wasOpen, setWasOpen] = useState(open)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) {
      setError('')
      setForm(initialForm(openingPhase))
    }
  }

  function selectPhase(next: Phase) {
    const m = macroPresets[next]
    setForm((p) => ({
      ...p,
      phase: next,
      targetWeightKg: suggestedTarget(next),
      targetEndDate: suggestedEnd(next),
      calories: String(m.calories),
      protein: String(m.protein),
      carbs: String(m.carbs),
      fats: String(m.fats),
    }))
  }

  const weightChange =
    summary.startWeightKg != null && summary.endWeightKg != null
      ? summary.endWeightKg - summary.startWeightKg
      : null

  return (
    <Modal
      open={open}
      title="סיום המחזור והתחלת חדש"
      onClose={onClose}
      wide
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          const target = parseOptional(form.targetWeightKg)
          if (form.phase !== 'maintain' && target == null) return setError('חסר משקל יעד למחזור החדש.')
          if (average != null && target != null && form.phase === 'bulk' && target <= average) {
            return setError('בעלייה, משקל היעד חייב להיות גבוה מהממוצע הנוכחי.')
          }
          if (average != null && target != null && form.phase === 'cut' && target >= average) {
            return setError('בחיטוב, משקל היעד חייב להיות נמוך מהממוצע הנוכחי.')
          }
          if (form.targetEndDate <= today) return setError('תאריך היעד חייב להיות אחרי היום.')
          finishPhase({
            phase: form.phase,
            phaseName: form.phaseName.trim() || undefined,
            targetEndDate: form.targetEndDate,
            targetWeightKg: form.phase === 'maintain' ? null : target,
            targetBodyFatPct: parseOptional(form.targetBodyFatPct),
            macros: {
              calories: parseDecimal(form.calories) ?? 0,
              protein: parseDecimal(form.protein) ?? 0,
              carbs: parseDecimal(form.carbs) ?? 0,
              fats: parseDecimal(form.fats) ?? 0,
            },
          })
          onClose()
        }}
      >
        <section className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
          <p className="mb-2 text-xs font-semibold text-muted">
            סיכום המחזור שמסתיים (יישמר להיסטוריה)
          </p>
          <p className="font-display text-lg font-bold text-text">
            {[summary.name?.trim(), PHASE_LABELS[summary.phase]].filter(Boolean).join(' · ')}
          </p>
          <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs">
            <dt className="text-muted">תאריכים</dt>
            <dd className="text-text">
              {new Date(summary.startDate).toLocaleDateString('he-IL')} –{' '}
              {new Date(summary.endDate).toLocaleDateString('he-IL')}
            </dd>
            <dt className="text-muted">ימים בפועל</dt>
            <dd className="text-text">
              {summary.actualDays} (מתוכנן {summary.plannedDays})
            </dd>
            <dt className="text-muted">ממוצע 7 ימים, התחלה וסיום</dt>
            <dd className="text-text">
              <bdi dir="ltr" className="tabular-nums">
                {summary.startWeightKg?.toFixed(1) ?? '—'} ➔ {summary.endWeightKg?.toFixed(1) ?? '—'}
              </bdi>{' '}
              ק״ג
              {weightChange != null ? (
                <>
                  {' '}
                  (<bdi dir="ltr">{`${weightChange > 0 ? '+' : ''}${weightChange.toFixed(1)}`}</bdi>)
                </>
              ) : null}
            </dd>
            <dt className="text-muted">ממוצע קלוריות</dt>
            <dd className="text-text">{fmt(summary.avgCalories, ' קק״ל')}</dd>
          </dl>
        </section>

        <section className="space-y-3">
          <p className="text-xs font-semibold text-muted">המחזור החדש</p>
          <div className="grid grid-cols-3 gap-1.5 rounded-2xl bg-slate-50 p-1.5">
            {PHASES.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => selectPhase(p)}
                className={[
                  'min-h-11 rounded-xl px-3 py-2 text-sm font-bold transition',
                  form.phase === p
                    ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/20'
                    : 'text-muted hover:bg-slate-100 hover:text-text',
                ].join(' ')}
              >
                {PHASE_LABELS[p]}
              </button>
            ))}
          </div>

          <label className="block text-xs text-muted">
            שם המחזור החדש
            <input
              value={form.phaseName}
              onChange={(e) =>
                setForm((p) => ({ ...p, phaseName: e.target.value }))
              }
              placeholder={CYCLE_NAME[form.phase]}
              className={inputClass}
            />
          </label>
          <label className="block text-xs text-muted">
            תאריך יעד לסיום
            <input
              type="date"
              required
              value={form.targetEndDate}
              onChange={(e) => setForm((p) => ({ ...p, targetEndDate: e.target.value }))}
              className={inputClass}
            />
          </label>
          <div className="flex gap-1.5">
            {DURATION_PRESETS.map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setForm((p) => ({ ...p, targetEndDate: shiftDateKey(today, d) }))}
                className={[
                  'min-h-11 min-w-0 flex-1 rounded-2xl px-1 transition',
                  form.targetEndDate === shiftDateKey(today, d)
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-100 text-muted hover:text-text',
                ].join(' ')}
              >
                <span className="text-xs">{d / 7} שבועות</span>
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-2">
            {form.phase !== 'maintain' ? (
              <label className="block text-xs text-muted">
                משקל יעד (ק״ג)
                <NumericInput
                  value={form.targetWeightKg}
                  onChange={(targetWeightKg) =>
                    setForm((p) => ({ ...p, targetWeightKg }))
                  }
                  placeholder="לא צוין"
                  className={inputClass}
                />
              </label>
            ) : null}
            <label className="block text-xs text-muted">
              אחוז שומן יעד
              <NumericInput
                value={form.targetBodyFatPct}
                onChange={(targetBodyFatPct) =>
                  setForm((p) => ({ ...p, targetBodyFatPct }))
                }
                placeholder="לא צוין"
                className={inputClass}
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {MACRO_FIELDS.map(([key, label]) => (
              <label key={key} className="block text-xs text-muted">
                {label}
                <NumericInput
                  decimals={2}
                  value={form[key]}
                  onChange={(next) => setForm((p) => ({ ...p, [key]: next }))}
                  className={inputClass}
                />
              </label>
            ))}
          </div>
        </section>

        <p className="text-[11px] text-muted">
          המחזור החדש מתחיל היום. הגדרת היעד נשארת כמו שהיא, ויעדי המאקרו מתעדכנים.
        </p>

        {error ? (
          <p role="alert" className="text-xs text-red-600">
            {error}
          </p>
        ) : null}

        <Button type="submit" className="w-full" variant="accent">
          התחל מחזור {PHASE_LABELS[form.phase]}
        </Button>
      </form>
    </Modal>
  )
}
