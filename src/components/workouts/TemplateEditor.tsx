import { useCallback, useEffect, useState } from 'react'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import type { Exercise, WorkoutDay, WorkoutTemplate } from '../../lib/types'
import { uid } from '../../lib/types'
import { useAppData } from '../../context/AppDataContext'
import { moveItem, useVerticalListDrag } from '../../hooks/useVerticalListDrag'
import { exerciseDefaultsKey } from '../../lib/exerciseDefaultsStore'
import type { ExerciseForm } from '../../lib/exerciseForm'
import {
  EMPTY_EXERCISE_FORM,
  exerciseToForm,
  formToExercise,
} from '../../lib/exerciseForm'
import { Button } from '../ui/button'
import { IconButton } from '../ui/IconButton'
import { Modal } from '../ui/Modal'
import { DragGripHandle } from './DragGripHandle'
import {
  ExerciseDetails,
  ExerciseFormFields,
  PlanExerciseNotes,
  ExerciseMedia,
} from './ExerciseFields'
import { AntagonistStrip, AntagonistToggle } from './AntagonistPosing'

type TemplateEditorProps = {
  open: boolean
  template: WorkoutTemplate | null
  isCreating?: boolean
  seedExercises?: Exercise[]
  workoutDays: WorkoutDay[]
  onClose: () => void
  onSave: (template: {
    id?: string
    name: string
    exercises: Exercise[]
    estimatedCalories?: number | null
  }) => void
  onDelete?: (id: string) => void
  onApplyToDay: (
    templateId: string,
    dayId: string,
    exercises: Exercise[],
  ) => void
}

const emptyEx = (): Exercise => ({
  id: uid(),
  name: '',
  sets: 3,
  reps: '8–10',
  notes: '',
})

export function TemplateEditor({
  open,
  template,
  isCreating = false,
  seedExercises = [],
  workoutDays,
  onClose,
  onSave,
  onDelete,
  onApplyToDay,
}: TemplateEditorProps) {
  const [name, setName] = useState('')
  const [estimatedCalories, setEstimatedCalories] = useState('')
  const [exercises, setExercises] = useState<Exercise[]>([])
  const [editingEx, setEditingEx] = useState<Exercise | null>(null)
  const [exForm, setExForm] = useState<ExerciseForm>(EMPTY_EXERCISE_FORM)
  const [applyOpen, setApplyOpen] = useState(false)
  const { persistExerciseNote } = useAppData()

  /** Notes are name-keyed: keep every draft copy of the exercise in step. */
  function mirrorNote(exerciseName: string, notes: string) {
    const key = exerciseDefaultsKey(exerciseName)
    const notesUpdatedAt = new Date().toISOString()
    setExercises((prev) =>
      prev.map((e) =>
        exerciseDefaultsKey(e.name) === key
          ? { ...e, notes: notes.trim() || undefined, notesUpdatedAt }
          : e,
      ),
    )
  }

  useEffect(() => {
    if (!open) return
    if (template) {
      setName(template.name)
      setEstimatedCalories(
        template.estimatedCalories != null ? String(template.estimatedCalories) : '',
      )
      setExercises(structuredClone(template.exercises))
      return
    }
    if (isCreating) {
      setName('')
      setEstimatedCalories('')
      setExercises(
        seedExercises.length
          ? structuredClone(seedExercises).map((e) => ({ ...e, id: uid() }))
          : [],
      )
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- seed only when opening / switching template
  }, [open, template?.id, isCreating])

  const onLiveMove = useCallback((from: number, to: number) => {
    setExercises((prev) => moveItem(prev, from, to))
  }, [])

  const { drag, bindItem, bindHandle } = useVerticalListDrag({
    count: exercises.length,
    onMove: onLiveMove,
  })

  function saveEx() {
    const payload: Exercise = {
      id: editingEx?.id ?? uid(),
      ...formToExercise(exForm),
      notesUpdatedAt: editingEx?.notesUpdatedAt,
    }
    if (!payload.name) return
    // A note edited in the form is saved by name, like the accordion.
    if (editingEx && (payload.notes ?? '') !== (editingEx.notes ?? '').trim()) {
      payload.notesUpdatedAt = new Date().toISOString()
      void persistExerciseNote(payload.name, payload.notes ?? '')
    }
    setExercises((prev) => {
      const exists = prev.some((e) => e.id === payload.id)
      return exists
        ? prev.map((e) => (e.id === payload.id ? payload : e))
        : [...prev, payload]
    })
    setEditingEx(null)
    setExForm(EMPTY_EXERCISE_FORM)
  }

  return (
    <>
      <Modal
        open={open}
        title={isCreating ? 'תבנית אימון חדשה' : 'עריכת תבנית אימון'}
        onClose={onClose}
        wide
      >
        <div className="space-y-4">
          <label className="block text-xs text-muted">
            שם התבנית
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1 field"
              placeholder="למשל דחיפה עליון"
              required
            />
          </label>

          <div className="flex items-center justify-between">
            <p className="text-sm font-semibold text-text">תרגילים</p>
            <IconButton
              label="הוסף תרגיל"
              tone="accent"
              onClick={() => {
                setEditingEx(emptyEx())
                setExForm(EMPTY_EXERCISE_FORM)
              }}
            >
              <Plus className="size-4" strokeWidth={1.75} />
            </IconButton>
          </div>

          {exercises.length === 0 ? (
            <p className="text-sm text-muted">אין תרגילים. הוסף תרגיל ראשון.</p>
          ) : (
            <ul className="space-y-2">
              {exercises.map((ex, index) => {
                const itemBind = bindItem(index)
                const { ref: itemRef, ...itemRest } = itemBind
                const dragging = drag?.activeIndex === index
                return (
                  <li
                    key={ex.id}
                    ref={itemRef}
                    {...itemRest}
                    className={[
                      'flex items-start gap-2 rounded-2xl border px-3 py-3 transition-shadow duration-150',
                      dragging
                        ? 'relative z-30 border-sky-300 bg-white shadow-xl ring-2 ring-sky-400/50'
                        : 'border-slate-200 bg-slate-50',
                    ].join(' ')}
                  >
                    <DragGripHandle className="-ms-1" {...bindHandle(index)} />
                    <ExerciseMedia exercise={ex} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start gap-1">
                        <button
                          type="button"
                          className="min-w-0 flex-1 text-right"
                          onClick={() => {
                            setEditingEx(ex)
                            setExForm(exerciseToForm(ex))
                          }}
                        >
                          <p className="font-medium text-text">{ex.name}</p>
                          <ExerciseDetails exercise={ex} />
                        </button>
                        <AntagonistToggle name={ex.name} className="-me-1" />
                      </div>
                      <AntagonistStrip name={ex.name} className="mt-1.5" />
                      {ex.name.trim() ? (
                        <PlanExerciseNotes
                          exercise={ex}
                          onSaved={(notes) => mirrorNote(ex.name, notes)}
                        />
                      ) : null}
                    </div>
                    <IconButton
                      label="ערוך"
                      tone="accent"
                      onClick={() => {
                        setEditingEx(ex)
                        setExForm(exerciseToForm(ex))
                      }}
                    >
                      <Pencil className="size-3.5" strokeWidth={1.75} />
                    </IconButton>
                    <IconButton
                      label="מחק"
                      tone="danger"
                      onClick={() =>
                        setExercises((prev) => prev.filter((e) => e.id !== ex.id))
                      }
                    >
                      <Trash2 className="size-3.5" strokeWidth={1.75} />
                    </IconButton>
                  </li>
                )
              })}
            </ul>
          )}

          <div className="flex flex-col gap-2 border-t border-slate-200 pt-4">
            <Button
              variant="accent"
              className="w-full"
              onClick={() => {
                if (!name.trim()) return
                onSave({
                  id: template?.id,
                  name: name.trim(),
                  exercises,
                  estimatedCalories: estimatedCalories.trim()
                    ? Math.max(0, Math.round(Number(estimatedCalories)) || 0)
                    : null,
                })
              }}
            >
              שמור תבנית
            </Button>
            {template?.id ? (
              <>
                <Button
                  variant="surface"
                  className="w-full"
                  onClick={() => setApplyOpen(true)}
                >
                  החלף אימון ביום…
                </Button>
                {onDelete ? (
                  <Button
                    variant="ghost"
                    className="w-full text-danger"
                    onClick={() => {
                      onDelete(template.id)
                      onClose()
                    }}
                  >
                    מחק תבנית
                  </Button>
                ) : null}
              </>
            ) : null}
          </div>
        </div>
      </Modal>

      <Modal
        open={!!editingEx}
        title={exForm.name ? 'עריכת תרגיל' : 'תרגיל חדש'}
        onClose={() => setEditingEx(null)}
      >
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault()
            saveEx()
          }}
        >
          <ExerciseFormFields form={exForm} setForm={setExForm} />
          <Button type="submit" className="w-full" variant="accent">
            שמור תרגיל
          </Button>
        </form>
      </Modal>

      <Modal
        open={applyOpen}
        title="החלף אימון ביום…"
        onClose={() => setApplyOpen(false)}
      >
        <ul className="space-y-2">
          {workoutDays.map((d) => (
            <li key={d.id}>
              <button
                type="button"
                className="w-full min-h-14 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3.5 text-right transition hover:border-blue-300"
                onClick={() => {
                  if (!template?.id) return
                  onSave({
                    id: template.id,
                    name: name.trim() || template.name,
                    exercises,
                    estimatedCalories: estimatedCalories.trim()
                      ? Math.max(0, Math.round(Number(estimatedCalories)) || 0)
                      : null,
                  })
                  onApplyToDay(template.id, d.id, exercises)
                  setApplyOpen(false)
                  onClose()
                }}
              >
                <p className="font-semibold text-text">
                  יום {d.dayNumber} — {d.title}
                </p>
                <p className="text-xs text-muted">
                  מחליף את האימון הנוכחי ביום {d.title}
                </p>
              </button>
            </li>
          ))}
        </ul>
      </Modal>
    </>
  )
}
