import { useMemo, useState } from 'react'
import { ArrowLeftRight, Undo2 } from 'lucide-react'
import { useAppData } from '../../context/AppDataContext'
import { useWorkoutSession } from '../../context/WorkoutSessionContext'
import { answerMerge, mergeCandidates, type MergeCandidate } from '../../lib/nameMerge'
import { Button } from '../ui/button'
import { Card } from '../ui/Card'

/** Exercise names that look like one movement. Nothing is merged without a tap here. */
export function NameMergeCard() {
  const { coach, updateCoach, workoutDays } = useAppData()
  const { workoutLogs } = useWorkoutSession()
  const candidates = useMemo(
    () => mergeCandidates(workoutLogs, workoutDays, coach.merges),
    [workoutLogs, workoutDays, coach.merges],
  )
  const answered = Object.entries(coach.merges)
  const [flipped, setFlipped] = useState<ReadonlySet<string>>(new Set())
  if (!candidates.length && !answered.length) return null

  function pairOf(c: MergeCandidate): MergeCandidate {
    return flipped.has(c.key)
      ? { ...c, from: c.to, to: c.from, fromSessions: c.toSessions, toSessions: c.fromSessions }
      : c
  }
  function flip(key: string) {
    setFlipped((prev) => {
      const next = new Set(prev)
      if (!next.delete(key)) next.add(key)
      return next
    })
  }

  return (
    <Card title="שמות כפולים לאותו תרגיל">
      {candidates.length ? (
        <>
          <p className="mb-3 text-sm text-muted">
            שמות דומים מפצלים את השיאים. אם אלה אותו תרגיל, איחוד יחבר את כל ההיסטוריה לשם אחד. אפשר לבטל בכל רגע.
          </p>
          <ul className="space-y-3">
            {candidates.map(pairOf).map((c) => (
              <li key={c.key} className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
                <p className="text-sm text-text">
                  <span className="font-bold">{c.from}</span>
                  <span className="text-xs text-muted"> · {c.fromSessions} אימונים</span>
                </p>
                <p className="mt-1 text-sm text-text">
                  <span className="text-xs text-muted">יהפוך ל: </span>
                  <span className="font-bold">{c.to}</span>
                  <span className="text-xs text-muted"> · {c.toSessions} אימונים</span>
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button size="sm" variant="accent" onClick={() => updateCoach((s) => answerMerge(s, c, 'merged'))}>
                    אותו תרגיל, אחד
                  </Button>
                  <Button size="sm" variant="surface" onClick={() => updateCoach((s) => answerMerge(s, c, 'separate'))}>
                    תרגילים שונים
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => flip(c.key)}>
                    <ArrowLeftRight className="size-3.5" strokeWidth={2} />
                    שמור את השם השני
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="text-sm text-muted">אין שמות שמחכים לתשובה.</p>
      )}

      {answered.length ? (
        <details className="mt-3 border-t border-slate-200 pt-2">
          <summary className="min-h-9 cursor-pointer py-2 text-xs font-semibold text-muted">מה שכבר ענית ({answered.length})</summary>
          <ul className="space-y-1">
            {answered.map(([key, m]) => (
              <li key={key} className="flex items-center gap-2 text-xs text-text">
                <span className="min-w-0 flex-1">
                  {m.status === 'merged' ? `"${m.from}" אוחד לתוך "${m.to}"` : `"${m.from}" ו-"${m.to}" נפרדים`}
                </span>
                <button
                  type="button"
                  onClick={() => updateCoach((s) => answerMerge(s, m, m.status === 'merged' ? 'separate' : 'merged'))}
                  className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-full px-2 font-semibold text-blue-600"
                >
                  <Undo2 className="size-3" strokeWidth={2} />
                  {m.status === 'merged' ? 'בטל איחוד' : 'אחד'}
                </button>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </Card>
  )
}
