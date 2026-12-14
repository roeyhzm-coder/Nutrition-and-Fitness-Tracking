import { useCallback, useEffect, useMemo, useState } from 'react'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import type { Exercise, WorkoutDay, WorkoutTemplate } from '../../lib/types'
import { uid } from '../../lib/types'
import { useAppData } from '../../context/AppDataContext'
import { arrayMove } from '@dnd-kit/sortable'
import { SortableList } from '../dnd/SortableList'
import { uniqueSortableIds, useSortableRow } from '../dnd/useSortableRow'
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
import { ExerciseSwapSheet, SwapButton, useFlashToast } from './ExerciseLibrarySheets'
import { type LibraryExercise } from '../../data/exerciseLibrary'
import { useExerciseSwap } from './useExerciseSwap'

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

type TemplateExerciseRowProps = {
  sortableId: string
  exercise: Exercise
  onEdit: () => void
  onDelete: () => void
  onSwap: () => void
  onNoteSaved: (notes: string) => void
}

function TemplateExerciseRow({
  sortableId,
  exercise: ex,
  onEdit,
  onDelete,
  onSwap,
  onNoteSaved,
}: TemplateExerciseRowProps) {
  const { rowProps, handleProps, isDragging } = useSortableRow(sortableId)
  return (
    <li
      {...rowProps}
      className={[
        'rounded-2xl border p-3',
        isDragging
          ? 'relative z-30 border-sky-300 bg-white shadow-xl ring-2 ring-sky-400/50'
          : 'border-slate-200 bg-white',
      ].join(' ')}
    >
      {/* Row 1 — handle + figure + title across the full width. */}
      <div className="flex w-full items-center gap-3">
        <DragGripHandle className="-ms-1" {...handleProps} />
        <ExerciseMedia exercise={ex} />
        <button type="button" className="min-h-11 min-w-0 flex-1 text-right" onClick={onEdit}>
          <span className="block text-[15px] font-bold leading-snug text-text">{ex.name || 'תרגיל ללא שם'}</span>
        </button>
      </div>
      <ExerciseDetails exercise={ex} />
      {/* Row 2 — actions. */}
      <div className="mt-2 flex w-full flex-wrap items-center gap-1.5">
        <div className="flex items-center gap-1.5">
          {ex.name.trim() && !ex.skillStageId ? <SwapButton onClick={onSwap} /> : null}
          <AntagonistToggle name={ex.name} />
        </div>
        <div className="ms-auto flex items-center gap-0.5">
          <IconButton label="ערוך" tone="accent" onClick={onEdit}>
            <Pencil className="size-3.5" strokeWidth={1.75} />
          </IconButton>
          <IconButton label="מחק" tone="danger" onClick={onDelete}>
            <Trash2 className="size-3.5" strokeWidth={1.75} />
          </IconButton>
        </div>
      </div>
      <AntagonistStrip name={ex.name} className="mt-2" />
      {ex.name.trim() ? <PlanExerciseNotes exercise={ex} onSaved={onNoteSaved} /> : null}
    </li>
  )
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
  const { persistExerciseNote, persistExerciseDefaults, activeProgram } = useAppData()
  const flash = useFlashToast()
  const swapMemory = useExerciseSwap()
  /** Draft row whose "החלף" sheet is open (swapped in place; saved with the template). */
  const [swapId, setSwapId] = useState<string | null>(null)
  const swapEx = swapId ? (exercises.find((e) => e.id === swapId) ?? null) : null

  function pickSwap(item: LibraryExercise) {
    if (!swapId || !swapEx) return
    // Outgoing exercise's current values become its saved defaults (two-way memory).
    void persistExerciseDefaults(swapEx.name, swapMemory.snapshot(swapEx), { blockId: activeProgram?.id })
    const next = swapMemory.incoming(item)
    setExercises((prev) => prev.map((e) => (e.id === swapId ? { ...next, id: uid() } : e)))
    setSwapId(null)
    flash.show(`הוחלף ל-${item.name} ✓ · שמור תבנית לקיבוע`)
  }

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

  const onMove = useCallback((from: number, to: number) => {
    setExercises((prev) => arrayMove(prev, from, to))
  }, [])

  const exerciseIdsKey = exercises.map((ex) => ex.id).join('\u0000')
  const sortableIds = useMemo(
    () => uniqueSortableIds(exerciseIdsKey ? exerciseIdsKey.split('\u0000') : []),
    [exerciseIdsKey],
  )

  function editExercise(ex: Exercise) {
    setEditingEx(ex)
    setExForm(exerciseToForm(ex))
  }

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
            <SortableList ids={sortableIds} onMove={onMove}>
              <ul className="space-y-2">
                {exercises.map((ex, index) => (
                  <TemplateExerciseRow
                    key={sortableIds[index]}
                    sortableId={sortableIds[index]!}
                    exercise={ex}
                    onEdit={() => editExercise(ex)}
                    onDelete={() =>
                      setExercises((prev) => prev.filter((_, i) => i !== index))
                    }
                    onSwap={() => setSwapId(ex.id)}
                    onNoteSaved={(notes) => mirrorNote(ex.name, notes)}
                  />
                ))}
              </ul>
            </SortableList>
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
      <ExerciseSwapSheet
        open={swapEx != null}
        onClose={() => setSwapId(null)}
        oldName={swapEx?.name ?? ''}
        existingNames={exercises.map((e) => e.name)}
        onPick={pickSwap}
      />
      {flash.node}
    </>
  )
}
