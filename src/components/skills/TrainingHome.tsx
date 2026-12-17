import { useState } from 'react'
import { Dumbbell, Moon, Pencil, Plus } from 'lucide-react'
import { useFocusSessions } from '../../hooks/useFocusSessions'
import { newFocusSession, type RestDayFocusSession } from '../../lib/focusSessions'
import { IconButton } from '../ui/IconButton'
import { FocusSessionEditor, FocusSwitch } from '../workouts/FocusSessionParts'

/** Where a track in focus is trained: inside the strength workouts, in a rest-day focus session, or both. */
export function TrainingHome({ trackId, title, inStrength }: { trackId: string; title: string; inStrength: boolean }) {
  const { sessions: all } = useFocusSessions()
  const [editing, setEditing] = useState<RestDayFocusSession | null>(null)
  const sessions = all.filter((s) => s.skillTrackId === trackId)
  return (
    <div className="space-y-1 rounded-xl bg-slate-50 px-2.5 py-1.5 text-xs">
      {inStrength ? (
        <p className="flex min-h-8 items-center gap-1.5 font-semibold text-slate-800">
          <Dumbbell className="size-3.5 shrink-0 text-blue-600" strokeWidth={2} />
          משובץ באימוני כוח
        </p>
      ) : null}
      {sessions.map((s) => (
        <div key={s.id} className="flex items-center gap-1.5">
          <Moon className="size-3.5 shrink-0 text-indigo-600" strokeWidth={2} />
          <span className="min-w-0 flex-1 font-semibold leading-snug text-slate-800">
            אימון פוקוס ביום מנוחה{s.title === title || sessions.length === 1 ? '' : ` (${s.title})`}
          </span>
          <FocusSwitch session={s} />
          <IconButton label={`עריכת אימון פוקוס ${s.title}`} tone="accent" className="!size-9" onClick={() => setEditing(s)}>
            <Pencil className="size-3.5" strokeWidth={1.75} />
          </IconButton>
        </div>
      ))}
      {sessions.length ? null : (
        <button
          type="button"
          onClick={() => setEditing(newFocusSession(trackId, title))}
          className="inline-flex min-h-9 items-center gap-1 font-bold text-blue-700"
        >
          <Plus className="size-3.5" strokeWidth={2.5} />
          הוסף אימון פוקוס ליום מנוחה
        </button>
      )}
      <FocusSessionEditor session={editing} onClose={() => setEditing(null)} />
    </div>
  )
}
