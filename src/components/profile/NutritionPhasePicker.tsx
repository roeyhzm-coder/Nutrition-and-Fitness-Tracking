import { useState } from 'react'
import { useAppData } from '../../context/AppDataContext'
import { PHASE_ACTIVE_CLASS, PHASE_LABELS, PHASES, type Phase } from '../../lib/types'
import { FinishPhaseModal } from './FinishPhaseModal'

/** Shows the phase of the active cycle. Another phase is a new cycle, so it opens the cycle form. */
export function NutritionPhasePicker() {
  const { phase } = useAppData()
  const [next, setNext] = useState<Phase | null>(null)

  return (
    <div>
      <p className="mb-2 text-xs font-medium text-muted">שלב תזונה</p>
      <div className="mb-2 grid grid-cols-3 gap-1.5 rounded-2xl bg-slate-50 p-1.5">
        {PHASES.map((p) => (
          <button
            key={p}
            type="button"
            aria-pressed={phase === p}
            onClick={() => {
              if (p !== phase) setNext(p)
            }}
            className={[
              'min-h-11 rounded-xl px-3 py-2 text-sm font-bold transition',
              phase === p ? PHASE_ACTIVE_CLASS[p] : 'text-muted hover:bg-slate-100 hover:text-text',
            ].join(' ')}
          >
            {PHASE_LABELS[p]}
          </button>
        ))}
      </div>
      <p className="text-xs text-muted">תמיד לפי המחזור הפעיל ב״התוכנית הגדולה״. בחירה בשלב אחר פותחת מחזור חדש.</p>
      <FinishPhaseModal open={next != null} nextPhase={next ?? undefined} onClose={() => setNext(null)} />
    </div>
  )
}
