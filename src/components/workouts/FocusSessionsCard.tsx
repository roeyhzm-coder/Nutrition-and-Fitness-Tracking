import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronDown, Pencil, Plus } from 'lucide-react'
import { useFocusSessions } from '../../hooks/useFocusSessions'
import { newFocusSession, type RestDayFocusSession } from '../../lib/focusSessions'
import { ExerciseStickmanSvg } from '../ExerciseStickmanSvg'
import { Button } from '../ui/button'
import { Card } from '../ui/Card'
import { FocusDoneToggle, FocusSessionEditor, FocusSwitch } from './FocusSessionParts'

function FocusSessionItem({ session, onEdit }: { session: RestDayFocusSession; onEdit: () => void }) {
  const [open, setOpen] = useState(false)
  return (
    <li className="rounded-2xl border border-slate-200 p-3">
      <div className="flex items-center gap-2">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className="flex min-h-11 min-w-0 flex-1 items-center gap-2 text-start"
        >
          <ChevronDown
            className={`size-4 shrink-0 text-muted transition-transform ${open ? 'rotate-180' : ''}`}
            strokeWidth={2}
          />
          <span className="min-w-0">
            <span className="block text-sm font-bold text-text">{session.title}</span>
            <span className="block text-xs text-muted">{session.exercises.length} תרגילים</span>
          </span>
        </button>
        <FocusSwitch session={session} />
      </div>
      {open ? (
        <div className="mt-2 space-y-2">
          <ul className="space-y-2">
            {session.exercises.map((e) => (
              <li key={e.id} className="flex items-start gap-2.5 rounded-xl bg-slate-50 p-2">
                <ExerciseStickmanSvg name={e.name} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold leading-snug text-text">
                    {e.name}
                  </p>
                  <p className="mt-0.5 text-xs font-semibold tabular-nums text-slate-700">
                    {e.sets} × {e.repsOrDuration}
                  </p>
                  {e.notes ? <p className="mt-0.5 text-xs leading-snug text-muted">{e.notes}</p> : null}
                </div>
              </li>
            ))}
          </ul>
          <Button variant="surface" className="w-full" onClick={onEdit}>
            <Pencil className="size-3.5" strokeWidth={1.75} />
            ערוך
          </Button>
        </div>
      ) : null}
      {session.enabled ? (
        <div className="mt-2">
          <FocusDoneToggle session={session} />
        </div>
      ) : null}
    </li>
  )
}

/** Short practices of the tracks in focus. They never count as a workout and never move the sequence. */
export function FocusSessionsCard() {
  const { active, tracks } = useFocusSessions()
  const [editing, setEditing] = useState<RestDayFocusSession | null>(null)
  const nextTrack = tracks.find((t) => !active.some((s) => s.skillTrackId === t.id)) ?? tracks[0]
  return (
    <Card title="אימוני פוקוס · ימי מנוחה">
      {active.length ? (
        <ul className="space-y-3">
          {active.map((s) => (
            <FocusSessionItem key={s.id} session={s} onEdit={() => setEditing(s)} />
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted">אין אימון פוקוס למסלולים שבפוקוס כרגע.</p>
      )}
      <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3">
        {nextTrack ? (
          <button
            type="button"
            onClick={() => setEditing(newFocusSession(nextTrack.id, nextTrack.title))}
            className="inline-flex min-h-11 items-center gap-1 text-xs font-bold text-blue-700"
          >
            <Plus className="size-3.5" strokeWidth={2.5} />
            הוסף אימון פוקוס
          </button>
        ) : null}
        <Link to="/workouts?view=skills" className="inline-flex min-h-11 items-center text-xs font-semibold text-blue-700">
          לעץ המיומנויות
        </Link>
      </div>
      <p className="text-xs text-muted">לא נספר ביעד השבועי ולא מזיז את רצף האימונים.</p>
      <FocusSessionEditor session={editing} onClose={() => setEditing(null)} />
    </Card>
  )
}

/** The enabled sessions inside the rest-day card: just the "done" buttons. */
export function RestDayFocus() {
  const { active } = useFocusSessions()
  const enabled = active.filter((s) => s.enabled)
  if (!enabled.length) return null
  return (
    <div className="space-y-2">
      <p className="text-xs font-semibold text-muted">אימון פוקוס ליום מנוחה</p>
      {enabled.map((s) => (
        <FocusDoneToggle key={s.id} session={s} label={s.title} />
      ))}
    </div>
  )
}
