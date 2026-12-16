import { useState } from 'react'
import { Pencil, Trash2 } from 'lucide-react'
import { useAppData } from '../../context/AppDataContext'
import type { GoalDefinition } from '../../lib/coach'
import { displayDecimal, formatKg, formatPct, parsePositiveDecimal } from '../../lib/numericInput'
import { readPhotoPassword, removePhoto } from '../../lib/progressPhotos'
import { Button } from '../ui/button'
import { Card } from '../ui/Card'
import { IconButton } from '../ui/IconButton'
import { Modal } from '../ui/Modal'
import { NumericInput } from '../ui/NumericInput'
import { PhotoPasswordForm, PhotoUploadButton, StoredPhoto } from './ProgressPhotosCard'

function GoalForm({ onDone }: { onDone: () => void }) {
  const { goal, setGoal, coach, updateCoach } = useAppData()
  const [text, setText] = useState(coach.goal.text)
  const [station, setStation] = useState(coach.goal.station)
  const [weight, setWeight] = useState(displayDecimal(goal.masterTargetWeightKg))
  const [fat, setFat] = useState(displayDecimal(goal.masterTargetBodyFatPct))
  const [ratio, setRatio] = useState(displayDecimal(coach.goal.shoulderWaistTarget))

  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault()
        setGoal({
          ...goal,
          masterTargetWeightKg: parsePositiveDecimal(weight),
          masterTargetBodyFatPct: parsePositiveDecimal(fat),
        })
        updateCoach((prev) => ({
          ...prev,
          goal: {
            ...prev.goal,
            text,
            station: station.trim(),
            shoulderWaistTarget: parsePositiveDecimal(ratio) ?? prev.goal.shoulderWaistTarget,
            updatedAt: new Date().toISOString(),
          },
        }))
        onDone()
      }}
    >
      <label className="block text-xs text-muted">
        תחנה נוכחית
        <input value={station} onChange={(e) => setStation(e.target.value)} className="mt-1 field" />
      </label>
      <div className="grid grid-cols-3 gap-2">
        <label className="block text-xs text-muted">
          משקל יעד (ק״ג)
          <NumericInput value={weight} onChange={setWeight} />
        </label>
        <label className="block text-xs text-muted">
          שומן יעד (%)
          <NumericInput value={fat} onChange={setFat} />
        </label>
        <label className="block text-xs text-muted">
          יחס כתפיים:מותן
          <NumericInput value={ratio} onChange={setRatio} />
        </label>
      </div>
      <label className="block text-xs text-muted">
        הגדרת היעד (מועתקת מילה במילה לראש הייצוא)
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={16}
          maxLength={20000}
          className="mt-1 field resize-y text-sm leading-relaxed"
        />
      </label>
      <Button type="submit" variant="accent" className="w-full">
        שמור
      </Button>
    </form>
  )
}

/** The one definition of the long-term goal: free text plus the numbers the app calculates with. */
export function GoalDefinitionCard() {
  const { goal, coach, updateCoach, latestBody } = useAppData()
  const [editing, setEditing] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [unlocked, setUnlocked] = useState(() => readPhotoPassword() != null)
  const [photoError, setPhotoError] = useState('')
  const anchor = coach.goal.anchorPhoto

  function saveGoal(patch: Partial<GoalDefinition>) {
    updateCoach((prev) => ({ ...prev, goal: { ...prev.goal, ...patch, updatedAt: new Date().toISOString() } }))
  }

  const ratio = latestBody.shoulderWaistRatio
  const facts: [string, string][] = [
    ['משקל יעד', goal.masterTargetWeightKg != null ? `${formatKg(goal.masterTargetWeightKg)} ק״ג` : '—'],
    ['שומן יעד', goal.masterTargetBodyFatPct != null ? `${formatPct(goal.masterTargetBodyFatPct)}%` : '—'],
    ['כתפיים:מותן', `≥ ${coach.goal.shoulderWaistTarget}${ratio != null ? ` (כעת ${ratio.toFixed(2)})` : ''}`],
  ]

  return (
    <Card
      title="הגדרת היעד"
      action={
        <IconButton label="עריכת היעד" tone="accent" onClick={() => setEditing(true)}>
          <Pencil className="size-4" strokeWidth={1.75} />
        </IconButton>
      }
    >
      <p className="font-semibold text-text">{coach.goal.station}</p>
      <dl className="mt-3 grid grid-cols-3 gap-2">
        {facts.map(([label, value]) => (
          <div key={label}>
            <dt className="text-xs text-muted">{label}</dt>
            <dd className="mt-0.5 text-sm font-bold tabular-nums text-text">{value}</dd>
          </div>
        ))}
      </dl>

      <div
        className={`relative mt-4 overflow-hidden whitespace-pre-wrap text-sm leading-relaxed text-slate-700 ${expanded ? '' : 'max-h-36'}`}
      >
        {coach.goal.text.split('\n').map((line, i) => {
          const heading = /^#+\s+(.*)$/.exec(line)
          return heading ? (
            <p key={i} className="font-bold text-text">
              {heading[1]}
            </p>
          ) : (
            <p key={i} className="min-h-[0.75em]">
              {line}
            </p>
          )
        })}
        {expanded ? null : <div className="absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-white" />}
      </div>
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded((v) => !v)}
        className="mt-1 min-h-11 text-sm font-semibold text-blue-600"
      >
        {expanded ? 'הצג פחות' : 'הצג הכול'}
      </button>

      <details className="border-t border-slate-200 pt-2">
        <summary className="min-h-9 cursor-pointer py-2 text-xs font-semibold text-muted">
          תמונת עוגן {anchor ? '(קיימת)' : '(רשות)'}
        </summary>
        {!unlocked ? (
          <PhotoPasswordForm existingPath={anchor} onReady={() => setUnlocked(true)} />
        ) : anchor ? (
          <div className="flex items-end gap-3">
            <div className="w-36">
              <StoredPhoto path={anchor} alt="תמונת עוגן ליעד" />
            </div>
            <IconButton
              label="מחיקת תמונת העוגן"
              tone="danger"
              onClick={() => {
                if (!window.confirm('למחוק את תמונת העוגן?')) return
                setPhotoError('')
                removePhoto(anchor)
                  .then(() => saveGoal({ anchorPhoto: null }))
                  .catch((err: unknown) => setPhotoError(err instanceof Error ? err.message : 'המחיקה נכשלה.'))
              }}
            >
              <Trash2 className="size-4" strokeWidth={1.75} />
            </IconButton>
          </div>
        ) : (
          <PhotoUploadButton
            label="הוסף תמונה"
            storageLabel="anchor"
            onError={setPhotoError}
            onUploaded={(path) => saveGoal({ anchorPhoto: path })}
          />
        )}
        {photoError ? (
          <p role="alert" className="mt-2 text-xs text-red-600">
            {photoError}
          </p>
        ) : null}
      </details>

      <Modal open={editing} title="עריכת הגדרת היעד" onClose={() => setEditing(false)} wide>
        <GoalForm onDone={() => setEditing(false)} />
      </Modal>
    </Card>
  )
}
