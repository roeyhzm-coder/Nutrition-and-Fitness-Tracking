import { useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, Plus, Trash2 } from 'lucide-react'
import { useFocusSessions } from '../../hooks/useFocusSessions'
import { completionsInLastDays, FOCUS_COUNT_DAYS, type RestDayFocusSession } from '../../lib/focusSessions'
import type { FocusExercise } from '../../data/focusSessionSeed'
import { parseInteger } from '../../lib/numericInput'
import { uid } from '../../lib/types'
import { DragGripHandle } from './DragGripHandle'
import { SortableList } from '../dnd/SortableList'
import { useSortableRow } from '../dnd/useSortableRow'
import { Button } from '../ui/button'
import { IconButton } from '../ui/IconButton'
import { Modal } from '../ui/Modal'
import { NumericInput } from '../ui/NumericInput'

export function FocusSwitch({ session }: { session: RestDayFocusSession }) {
  const { setEnabled } = useFocusSessions()
  return (
    <button
      type="button"
      role="switch"
      aria-checked={session.enabled}
      aria-label={`אימון פוקוס ${session.title}`}
      onClick={() => setEnabled(session, !session.enabled)}
      className="inline-flex min-h-11 shrink-0 items-center gap-2 text-xs font-bold text-slate-700"
    >
      {session.enabled ? 'פעיל' : 'כבוי'}
      <span
        aria-hidden
        className={`flex h-6 w-10 items-center rounded-full p-0.5 transition-colors ${session.enabled ? 'bg-emerald-600' : 'bg-slate-300'}`}
      >
        <span className={`size-5 rounded-full bg-white shadow transition-transform ${session.enabled ? '-translate-x-4' : ''}`} />
      </span>
    </button>
  )
}

/** "בוצע היום": one tap checks, another one takes it back. */
export function FocusDoneToggle({ session, label }: { session: RestDayFocusSession; label?: string }) {
  const { today, toggleDay } = useFocusSessions()
  const done = session.completedDates.includes(today)
  const count = completionsInLastDays(session, today)
  return (
    <div>
      <button
        type="button"
        aria-pressed={done}
        onClick={() => toggleDay(session, today)}
        className={[
          'flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl px-3 text-sm font-bold transition active:scale-[0.99]',
          done
            ? 'bg-emerald-600 text-white'
            : 'border border-slate-300 bg-white text-slate-800 hover:border-emerald-400 hover:bg-emerald-50',
        ].join(' ')}
      >
        <Check className="size-4 shrink-0" strokeWidth={2.5} />
        {label ? `${label} · ` : ''}
        {done ? 'בוצע היום ✓' : 'סימון: בוצע היום'}
      </button>
      <p className="mt-1 text-center text-xs tabular-nums text-muted">
        בוצע {count === 1 ? 'פעם אחת' : `${count} פעמים`} ב-{FOCUS_COUNT_DAYS} ימים
      </p>
    </div>
  )
}

/** Permanent delete, after one confirmation. Built-in sessions included. */
export function DeleteFocusSession({ session, onDeleted }: { session: RestDayFocusSession; onDeleted?: () => void }) {
  const { remove } = useFocusSessions()
  return (
    <button
      type="button"
      onClick={() => {
        if (!window.confirm(`למחוק לצמיתות את אימון הפוקוס "${session.title}"?`)) return
        remove(session.id)
        onDeleted?.()
      }}
      className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 text-xs font-semibold text-red-600"
    >
      <Trash2 className="size-3.5" strokeWidth={1.75} />
      מחק אימון פוקוס
    </button>
  )
}

type DraftExercise = Omit<FocusExercise, 'sets'> & { sets: string }

function ExerciseEditorRow({
  exercise,
  onChange,
  onDelete,
}: {
  exercise: DraftExercise
  onChange: (patch: Partial<DraftExercise>) => void
  onDelete: () => void
}) {
  const { rowProps, handleProps } = useSortableRow(exercise.id)
  return (
    <li {...rowProps} className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50 p-2.5">
      <div className="flex items-center gap-1">
        <DragGripHandle {...handleProps} />
        <textarea
          value={exercise.name}
          rows={3}
          maxLength={160}
          onChange={(e) => onChange({ name: e.target.value.replace(/\n/g, ' ') })}
          aria-label="שם התרגיל"
          placeholder="שם התרגיל"
          className="field min-w-0 flex-1 resize-none"
        />
        <IconButton label="מחיקת תרגיל" tone="danger" onClick={onDelete}>
          <Trash2 className="size-4" strokeWidth={1.75} />
        </IconButton>
      </div>
      <div className="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-2">
        <label className="block text-xs text-muted">
          סטים
          <NumericInput decimals={0} value={exercise.sets} onChange={(sets) => onChange({ sets })} />
        </label>
        <label className="block min-w-0 text-xs text-muted">
          חזרות / זמן
          <input
            value={exercise.repsOrDuration}
            maxLength={120}
            onChange={(e) => onChange({ repsOrDuration: e.target.value })}
            placeholder="30 שניות"
            className="field mt-1"
          />
        </label>
      </div>
      <textarea
        value={exercise.notes}
        rows={2}
        maxLength={500}
        onChange={(e) => onChange({ notes: e.target.value })}
        aria-label="הערות"
        placeholder="הערות (אופציונלי)"
        className="field resize-y"
      />
    </li>
  )
}

function EditorForm({ session, onClose }: { session: RestDayFocusSession; onClose: () => void }) {
  const { tracks, sessions, save } = useFocusSessions()
  const [title, setTitle] = useState(session.title)
  const [trackId, setTrackId] = useState(() =>
    tracks.some((t) => t.id === session.skillTrackId) ? session.skillTrackId : '',
  )
  const [exercises, setExercises] = useState<DraftExercise[]>(() =>
    session.exercises.map((e) => ({ ...e, sets: String(e.sets) })),
  )
  const [error, setError] = useState('')
  const exists = sessions.some((s) => s.id === session.id)

  const patch = (id: string, change: Partial<DraftExercise>) => {
    setError('')
    setExercises((prev) => prev.map((e) => (e.id === id ? { ...e, ...change } : e)))
  }

  function submit() {
    const kept = exercises.filter((e) => e.name.trim())
    if (!title.trim()) return setError('חסר שם לאימון.')
    if (!kept.length) return setError('צריך לפחות תרגיל אחד.')
    save({
      ...session,
      title: title.trim(),
      skillTrackId: trackId,
      exercises: kept.map((e) => ({
        id: e.id,
        name: e.name.trim(),
        sets: Math.max(1, parseInteger(e.sets) ?? 1),
        repsOrDuration: e.repsOrDuration.trim(),
        notes: e.notes.trim(),
      })),
    })
    onClose()
  }

  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault()
        submit()
      }}
    >
      <label className="block text-xs text-muted">
        שם האימון
        <input value={title} maxLength={80} placeholder="למשל: עמידת ידיים" onChange={(e) => setTitle(e.target.value)} className="field mt-1" />
      </label>
      <label className="block text-xs text-muted">
        קישור למסלול בעץ המיומנויות
        <select value={trackId} onChange={(e) => setTrackId(e.target.value)} className="field mt-1">
          <option value="">ללא קישור</option>
          {tracks.map((t) => (
            <option key={t.id} value={t.id}>
              {t.title}
            </option>
          ))}
        </select>
      </label>
      <SortableList
        ids={exercises.map((e) => e.id)}
        onMove={(from, to) =>
          setExercises((prev) => {
            const next = [...prev]
            const [moved] = next.splice(from, 1)
            if (moved) next.splice(to, 0, moved)
            return next
          })
        }
      >
        <ul className="space-y-2">
          {exercises.map((e) => (
            <ExerciseEditorRow
              key={e.id}
              exercise={e}
              onChange={(change) => patch(e.id, change)}
              onDelete={() => setExercises((prev) => prev.filter((x) => x.id !== e.id))}
            />
          ))}
        </ul>
      </SortableList>
      <Button
        variant="surface"
        className="w-full"
        onClick={() =>
          setExercises((prev) => [...prev, { id: uid(), name: '', sets: '1', repsOrDuration: '', notes: '' }])
        }
      >
        <Plus className="size-4" strokeWidth={2} />
        הוסף תרגיל
      </Button>
      {error ? (
        <p role="alert" className="text-xs text-red-600">
          {error}
        </p>
      ) : null}
      <Button type="submit" variant="accent" className="w-full">
        שמור
      </Button>
      {exists ? <DeleteFocusSession session={session} onDeleted={onClose} /> : null}
    </form>
  )
}

/** Editor of one focus session; `null` closes it. */
export function FocusSessionEditor({ session, onClose }: { session: RestDayFocusSession | null; onClose: () => void }) {
  if (!session) return null
  return createPortal(
    <div dir="rtl">
      <Modal open title="אימון פוקוס ליום מנוחה" onClose={onClose}>
        <EditorForm key={session.id} session={session} onClose={onClose} />
      </Modal>
    </div>,
    document.body,
  )
}
