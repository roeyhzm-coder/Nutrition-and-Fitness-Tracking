import { ExerciseStickmanSvg } from '../ExerciseStickmanSvg'
import type { Dispatch, SetStateAction } from 'react'
import { CirclePlay, Dumbbell, Timer } from 'lucide-react'
import { METRIC_LABEL } from '../../lib/exerciseDefaults'
import {
  formMetric,
  resizeFormDefaultSets,
  type ExerciseForm,
} from '../../lib/exerciseForm'
import { getExerciseEffortMeta } from '../../lib/effortTags'
import type { DaySession, Exercise, SessionIntensity } from '../../lib/types'
import { NumericInput } from '../ui/NumericInput'
import { useAppData } from '../../context/AppDataContext'
import { ExerciseNotesAccordion } from './ExerciseNotesAccordion'
import { MetricToggle } from './MetricToggle'
import { AntagonistEditorFields } from './AntagonistPosing'

const inputClass = 'field'

type ExerciseFormFieldsProps = {
  form: ExerciseForm
  setForm: Dispatch<SetStateAction<ExerciseForm>>
}

export function ExerciseFormFields({ form, setForm }: ExerciseFormFieldsProps) {
  const bind = (key: Exclude<keyof ExerciseForm, 'defaultSets' | 'metric'>) => ({
    value: form[key],
    onChange: (e: { target: { value: string } }) =>
      setForm((p) => ({ ...p, [key]: e.target.value })),
  })
  const metric = formMetric(form)
  const durationSeconds = metric === 'seconds'
  const qtyLabel = METRIC_LABEL[metric]

  return (
    <>
      <input {...bind('name')} placeholder="שם התרגיל" className={inputClass} required />
      <p className="text-[11px] text-muted">
        ברירות מחדל — ממלאות אוטומטית את הסטים באימון הפעיל (ניתן גם לשמור מהאימון עצמו)
      </p>
      <div className="grid grid-cols-2 gap-2">
        <label className="block text-xs text-muted">
          סטים (ברירת מחדל)
          <NumericInput
            decimals={0}
            value={form.sets}
            onChange={(sets) =>
              setForm((p) => ({
                ...p,
                sets,
                defaultSets: resizeFormDefaultSets(
                  p.defaultSets,
                  Math.max(1, Number(sets) || 1),
                ),
              }))
            }
            className={`mt-1 ${inputClass}`}
          />
        </label>
        <label className="block text-xs text-muted">
          {durationSeconds ? 'זמן (תווית / שניות)' : 'חזרות (תווית / טווח)'}
          <input {...bind('reps')} placeholder="8-12 / 30 שניות" className={`mt-1 ${inputClass}`} />
        </label>
        <label className="block text-xs text-muted">
          משקל (תווית)
          <input {...bind('weight')} placeholder='משקל גוף / 10 ק"ג' className={`mt-1 ${inputClass}`} />
        </label>
        <label className="block text-xs text-muted">
          זמן מנוחה
          <input {...bind('rest')} placeholder="2-3 דקות / 60 שניות" className={`mt-1 ${inputClass}`} />
        </label>
      </div>
      <div>
        <p className="mb-1.5 text-xs text-muted">
          משקל ו{qtyLabel} לפי סט
        </p>
        <div className="grid grid-cols-[1.75rem_minmax(0,1fr)_minmax(0,1fr)] items-center gap-1.5 text-[11px] text-muted">
          <span className="text-center">#</span>
          <span className="text-center">משקל (ק״ג)</span>
          <span className="flex justify-center">
            <MetricToggle
              value={metric}
              onChange={(next) => setForm((p) => ({ ...p, metric: next }))}
            />
          </span>
        </div>
        <ul className="mt-1 space-y-1">
          {form.defaultSets.map((row, i) => (
            <li
              key={i}
              className="grid h-11 grid-cols-[1.75rem_minmax(0,1fr)_minmax(0,1fr)] items-center gap-1.5"
            >
              <span className="text-center text-sm font-semibold text-muted">{i + 1}</span>
              <NumericInput
                value={row.weightKg}
                onChange={(weightKg) =>
                  setForm((p) => ({
                    ...p,
                    defaultSets: p.defaultSets.map((s, j) =>
                      j === i ? { ...s, weightKg } : s,
                    ),
                  }))
                }
                placeholder="10"
                className={inputClass}
              />
              <NumericInput
                value={row.reps}
                onChange={(reps) =>
                  setForm((p) => ({
                    ...p,
                    defaultSets: p.defaultSets.map((s, j) =>
                      j === i ? { ...s, reps } : s,
                    ),
                  }))
                }
                placeholder={durationSeconds ? '30' : '8'}
                className={inputClass}
              />
            </li>
          ))}
        </ul>
      </div>
      <textarea
        {...bind('notes')}
        placeholder="הערות (אופציונלי)"
        rows={2}
        className={`${inputClass} resize-y`}
      />
      <AntagonistEditorFields name={form.name} />
      <input
        {...bind('mediaUrl')}
        type="url"
        dir="ltr"
        placeholder="קישור לסרטון הדגמה (אופציונלי)"
        className={inputClass}
      />
      <input
        {...bind('imageUrl')}
        dir="ltr"
        placeholder="קישור לתמונה (אופציונלי)"
        className={inputClass}
      />
    </>
  )
}

export function ExerciseDetails({
  exercise,
  session,
}: {
  exercise: Exercise
  session?: Pick<DaySession, 'name' | 'sessionIntensity' | 'sourceTemplateId'> | {
    sessionIntensity?: SessionIntensity
    name?: string
  }
}) {
  const effort = getExerciseEffortMeta(exercise, session)
  return (
    <>
      <div className="mt-1 flex flex-wrap gap-1.5 text-xs">
        <span className="rounded-lg bg-slate-100 px-2 py-0.5 text-text">
          {exercise.sets} סטים
        </span>
        <span className="rounded-lg bg-slate-100 px-2 py-0.5 text-text">
          {exercise.reps}
        </span>
        {exercise.rest ? (
          <span className="inline-flex items-center gap-1 rounded-lg bg-cyan-50 px-2 py-0.5 font-medium text-blue-600">
            <Timer className="size-3" strokeWidth={2} />
            מנוחה {exercise.rest}
          </span>
        ) : null}
        {exercise.weight ? (
          <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-0.5 text-muted">
            <Dumbbell className="size-3" strokeWidth={2} />
            {exercise.weight}
          </span>
        ) : null}
        {effort ? (
          <span className={`rounded-lg px-2 py-0.5 text-[10px] font-bold ${effort.className}`}>
            {effort.label}
          </span>
        ) : null}
      </div>
    </>
  )
}

/** Collapsed notes accordion for a plan / template exercise row (saved by name). */
export function PlanExerciseNotes({
  exercise,
  onSaved,
}: {
  exercise: Exercise
  /** Lets an editor holding a local draft mirror the saved note. */
  onSaved?: (notes: string) => void
}) {
  const { persistExerciseNote } = useAppData()
  return (
    <ExerciseNotesAccordion
      notes={exercise.notes}
      onSave={async (notes) => {
        const result = await persistExerciseNote(exercise.name, notes)
        if (result.ok) onSaved?.(notes)
        return result
      }}
      className="mt-0.5"
    />
  )
}

export function ExerciseMedia({ exercise }: { exercise: Exercise }) {
  const { imageUrl, mediaUrl, name } = exercise
  const href = mediaUrl ?? imageUrl
  return (
    <div className="flex shrink-0 flex-col items-center gap-1">
      <ExerciseStickmanSvg name={name} />
      {href ? (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={mediaUrl ? 'צפה בהדגמה' : 'פתח תמונה'}
          title={mediaUrl ? 'צפה בהדגמה' : 'פתח תמונה'}
          className="inline-flex min-h-7 items-center gap-1 rounded-lg bg-blue-50 px-2 text-[10px] font-bold text-blue-700 transition hover:bg-blue-100"
        >
          <CirclePlay className="size-3" strokeWidth={2} />
          {mediaUrl ? 'וידאו' : 'תמונה'}
        </a>
      ) : null}
    </div>
  )
}
