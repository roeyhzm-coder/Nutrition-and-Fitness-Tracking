import { useMemo, useState } from 'react'
import { ArrowRight, ChevronDown, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react'
import { useAppData } from '../../context/AppDataContext'
import { useWorkoutSession } from '../../context/WorkoutSessionContext'
import { useTodayKey } from '../../hooks/useTodayKey'
import { formatDateHe, formatLoad } from '../../lib/blockCycle'
import { strengthKey } from '../../lib/blockStrength'
import {
  blockWorkouts,
  nextBlockNumber,
  recordsOutsidePlan,
  summarizeBlocks,
  type BlockSummary,
  type ExerciseRecord,
} from '../../lib/blocks'
import { resolveExerciseMetric } from '../../lib/exerciseDefaults'
import { EMPTY_EXERCISE_FORM, exerciseToForm, formToExercise, type ExerciseForm } from '../../lib/exerciseForm'
import { defaultDeloadWeeks, setBlockSettings } from '../../lib/skillTree'
import { uid, type DaySession, type Exercise, type WorkoutProgram } from '../../lib/types'
import { Button } from '../ui/button'
import { IconButton } from '../ui/IconButton'
import { Modal } from '../ui/Modal'
import { ExerciseFormFields } from './ExerciseFields'
import { useFlashToast } from './ExerciseLibrarySheets'

const NEW_BLOCK_WEEKS = 12

function recordText(record: ExerciseRecord, seconds: boolean): string {
  const kind = seconds ? 'hold' : 'loaded'
  return `אחרון ${formatLoad(record.last, kind)} · שיא ${formatLoad(record.best, kind)}`
}

/** Applies `change` to the exercises of every copy of one workout in the block. */
function editWorkout(program: WorkoutProgram, workout: string, change: (list: Exercise[]) => Exercise[]): WorkoutProgram {
  return {
    ...program,
    days: program.days.map((day) => ({
      ...day,
      sessions: day.sessions.map((s) => (s.name === workout ? { ...s, exercises: change(s.exercises) } : s)),
      exercises: (day.focus || day.title) === workout ? change(day.exercises) : day.exercises,
    })),
  }
}

type ExerciseTarget = { workout: string; exercise: Exercise | null }

function BlockWorkout({
  session,
  block,
  onEdit,
  onDelete,
}: {
  session: DaySession
  block: BlockSummary
  onEdit: (target: ExerciseTarget) => void
  onDelete: (target: ExerciseTarget) => void
}) {
  const editable = !block.active
  return (
    <section className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-bold text-text">{session.name}</h3>
        {editable ? (
          <IconButton label={`הוסף תרגיל ל${session.name}`} tone="accent" onClick={() => onEdit({ workout: session.name, exercise: null })}>
            <Plus className="size-3.5" strokeWidth={1.75} />
          </IconButton>
        ) : null}
      </div>
      <ul className="mt-1 divide-y divide-slate-200">
        {session.exercises.map((ex) => {
          const record = block.records.get(strengthKey(ex.name))
          return (
            <li key={ex.id} className="flex items-center gap-1 py-2">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold leading-snug text-text">{ex.name}</p>
                <p className="mt-0.5 text-xs text-muted tabular-nums">
                  {ex.sets} × {ex.reps}
                  {' · '}
                  {record
                    ? recordText(record, resolveExerciseMetric(ex) === 'seconds')
                    : `לא תועד${ex.weight ? ` · בתוכנית: ${ex.weight}` : ''}`}
                </p>
              </div>
              {editable ? (
                <>
                  <IconButton label={`עריכת ${ex.name}`} tone="accent" onClick={() => onEdit({ workout: session.name, exercise: ex })}>
                    <Pencil className="size-3.5" strokeWidth={1.75} />
                  </IconButton>
                  <IconButton label={`מחיקת ${ex.name}`} tone="danger" onClick={() => onDelete({ workout: session.name, exercise: ex })}>
                    <Trash2 className="size-3.5" strokeWidth={1.75} />
                  </IconButton>
                </>
              ) : null}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/** Every training block with its workouts and weights: open, run again, edit, delete. */
export function BlockArchive({ onBack }: { onBack: () => void }) {
  const { workoutPrograms, activeProgramId, skillTree, updateSkillTree, openBlock, updateProgram, deleteProgram } = useAppData()
  const { workoutLogs } = useWorkoutSession()
  const today = useTodayKey()
  const flash = useFlashToast()
  const blocks = useMemo(
    () => summarizeBlocks({ programs: workoutPrograms, activeProgramId, logs: workoutLogs, tree: skillTree }),
    [workoutPrograms, activeProgramId, workoutLogs, skillTree],
  )
  const [openId, setOpenId] = useState<string | null>(null)
  const [details, setDetails] = useState<{ id: string; name: string; title: string; start: string; end: string } | null>(null)
  const [target, setTarget] = useState<(ExerciseTarget & { blockId: string }) | null>(null)
  const [form, setForm] = useState<ExerciseForm>(EMPTY_EXERCISE_FORM)

  function runAgain(block: BlockSummary) {
    const number = nextBlockNumber(workoutPrograms, workoutLogs)
    const current = blocks.find((b) => b.active)
    const question = `לפתוח את בלוק ${number} כהעתק של ${block.name}, החל מהיום, עם המשקלים האחרונים? ${current ? `${current.name} יעבור לארכיון.` : ''}`
    if (!window.confirm(question)) return
    openBlock({ sourceId: block.program.id, number, title: block.title, startDate: today, logs: workoutLogs })
    updateSkillTree((prev) =>
      setBlockSettings(prev, {
        blockLabel: `בלוק ${number}`,
        blockTitle: block.title,
        blockStartDate: today,
        blockWeeks: NEW_BLOCK_WEEKS,
        deloadWeeks: defaultDeloadWeeks(NEW_BLOCK_WEEKS),
        benchmarkWeek: NEW_BLOCK_WEEKS,
      }),
    )
    setOpenId(null)
    flash.show(`בלוק ${number} נפתח ✓`)
  }

  function remove(block: BlockSummary) {
    if (!window.confirm(`למחוק את ${block.name} מהארכיון? האימונים שביצעת נשארים בהיסטוריה.`)) return
    deleteProgram(block.program.id)
    flash.show(`${block.name} נמחק`)
  }

  return (
    <div className="space-y-3">
      <button type="button" onClick={onBack} className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-blue-700">
        <ArrowRight className="size-4" strokeWidth={2} />
        חזרה לאימונים
      </button>

      {blocks.map((block) => {
        const open = openId === block.program.id
        const extra = open ? recordsOutsidePlan(block) : []
        return (
          <section key={block.program.id} className="rounded-2xl border border-slate-200 bg-white shadow-sm shadow-slate-200/80">
            <button
              type="button"
              aria-expanded={open}
              onClick={() => setOpenId(open ? null : block.program.id)}
              className="flex w-full items-center gap-3 px-4 py-3 text-right"
            >
              <span className="min-w-0 flex-1">
                <span className="block font-display text-base font-bold text-text">
                  {block.name}
                  {block.title ? <span className="text-sm font-medium text-muted"> · {block.title}</span> : null}
                  {block.active ? <span className="ms-2 text-xs font-bold text-blue-700">פעיל</span> : null}
                </span>
                <span className="mt-0.5 block text-xs text-muted tabular-nums">
                  {block.startDate && block.endDate
                    ? `${formatDateHe(block.startDate)} עד ${formatDateHe(block.endDate)}`
                    : 'ללא תאריכים'}
                  {' · '}
                  {block.workoutCount ? `${block.workoutCount} אימונים` : 'לא תועדו אימונים'}
                </span>
              </span>
              <ChevronDown className={`size-5 shrink-0 text-muted transition-transform ${open ? 'rotate-180' : ''}`} strokeWidth={1.75} />
            </button>
            {open ? (
              <div className="space-y-3 border-t border-slate-200 p-3">
                {block.active ? (
                  <p className="text-xs text-muted">זה הבלוק הנוכחי. עורכים אותו במסך האימונים.</p>
                ) : (
                  <div className="flex gap-2">
                    <Button className="flex-1" variant="accent" onClick={() => runAgain(block)}>
                      <RotateCcw className="size-4" strokeWidth={2} />
                      הפעל מחדש
                    </Button>
                    <Button
                      variant="surface"
                      onClick={() =>
                        setDetails({
                          id: block.program.id,
                          name: block.name,
                          title: block.title,
                          start: block.startDate ?? '',
                          end: block.endDate ?? '',
                        })
                      }
                    >
                      עריכה
                    </Button>
                    <Button variant="surface" className="text-danger" onClick={() => remove(block)}>
                      מחיקה
                    </Button>
                  </div>
                )}
                {blockWorkouts(block.program).map((session) => (
                  <BlockWorkout
                    key={session.id}
                    session={session}
                    block={block}
                    onEdit={(next) => {
                      setForm(next.exercise ? exerciseToForm(next.exercise) : EMPTY_EXERCISE_FORM)
                      setTarget({ ...next, blockId: block.program.id })
                    }}
                    onDelete={({ workout, exercise }) => {
                      if (!exercise || !window.confirm(`למחוק את ${exercise.name} מ${workout}?`)) return
                      updateProgram(block.program.id, (p) =>
                        editWorkout(p, workout, (list) => list.filter((e) => e.name !== exercise.name)),
                      )
                    }}
                  />
                ))}
                {extra.length ? (
                  <section className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
                    <h3 className="text-sm font-bold text-text">תרגילים נוספים שבוצעו בבלוק</h3>
                    <ul className="mt-1 divide-y divide-slate-200">
                      {extra.map((record) => (
                        <li key={record.name} className="py-2">
                          <p className="text-sm font-semibold leading-snug text-text">{record.name}</p>
                          <p className="mt-0.5 text-xs text-muted tabular-nums">
                            {recordText(record, resolveExerciseMetric({ name: record.name }) === 'seconds')}
                          </p>
                        </li>
                      ))}
                    </ul>
                  </section>
                ) : null}
              </div>
            ) : null}
          </section>
        )
      })}

      <Modal open={details != null} title="עריכת בלוק" onClose={() => setDetails(null)}>
        {details ? (
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault()
              const block = blocks.find((b) => b.program.id === details.id)
              if (!block || !details.name.trim()) return
              updateProgram(details.id, (p) => ({
                ...p,
                name: details.name.trim(),
                block: {
                  number: block.number ?? 0,
                  title: details.title.trim(),
                  startDate: details.start || null,
                  endDate: details.end || null,
                },
              }))
              setDetails(null)
            }}
          >
            <label className="block text-xs text-muted">
              שם
              <input value={details.name} onChange={(e) => setDetails({ ...details, name: e.target.value })} className="mt-1 field" required />
            </label>
            <label className="block text-xs text-muted">
              כותרת
              <input value={details.title} onChange={(e) => setDetails({ ...details, title: e.target.value })} className="mt-1 field" />
            </label>
            <label className="block text-xs text-muted">
              התחלה
              <input type="date" value={details.start} onChange={(e) => setDetails({ ...details, start: e.target.value })} className="mt-1 field" />
            </label>
            <label className="block text-xs text-muted">
              סיום
              <input type="date" value={details.end} min={details.start} onChange={(e) => setDetails({ ...details, end: e.target.value })} className="mt-1 field" />
            </label>
            <Button type="submit" className="w-full" variant="accent">
              שמור
            </Button>
          </form>
        ) : null}
      </Modal>

      <Modal open={target != null} title={target?.exercise ? 'עריכת תרגיל' : 'הוספת תרגיל'} onClose={() => setTarget(null)}>
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault()
            const payload = formToExercise(form)
            if (!target || !payload.name) return
            const old = target.exercise
            updateProgram(target.blockId, (p) =>
              editWorkout(p, target.workout, (list) =>
                old ? list.map((ex) => (ex.name === old.name ? { ...ex, ...payload } : ex)) : [...list, { ...payload, id: uid() }],
              ),
            )
            setTarget(null)
          }}
        >
          <ExerciseFormFields form={form} setForm={setForm} originalName={target?.exercise?.name} />
          <Button type="submit" className="w-full" variant="accent">
            שמור תרגיל
          </Button>
        </form>
      </Modal>
      {flash.node}
    </div>
  )
}
