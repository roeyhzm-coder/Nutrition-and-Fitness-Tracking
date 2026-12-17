import { Trash2 } from 'lucide-react'
import { useAppData } from '../../context/AppDataContext'
import { displayDecimal } from '../../lib/numericInput'
import { PHASE_LABELS } from '../../lib/types'
import { IconButton } from '../ui/IconButton'

function fmtDate(date: string) {
  return new Date(date).toLocaleDateString('he-IL')
}

/** Finished cycles, under the running one. */
export function PhaseHistoryList() {
  const { phaseHistory, deletePhaseHistory } = useAppData()

  if (phaseHistory.length === 0) return null

  return (
    <div className="mt-4">
      <p className="mb-2 text-xs font-semibold text-muted">מחזורים שהסתיימו · {phaseHistory.length}</p>
      <ul className="space-y-2">
        {[...phaseHistory].reverse().map((h) => {
          const delta =
            h.startWeightKg != null && h.endWeightKg != null
              ? h.endWeightKg - h.startWeightKg
              : null
          return (
            <li
              key={h.id}
              className="flex items-start gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3"
            >
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-text">
                  {h.name?.trim() || PHASE_LABELS[h.phase]} · {h.actualDays} ימים
                  <span className="font-normal text-muted">
                    {' '}
                    (מתוכנן {h.plannedDays})
                  </span>
                </p>
                <p className="text-xs text-muted">
                  {fmtDate(h.startDate)} – {fmtDate(h.endDate)}
                </p>
                <p className="mt-1 text-xs text-muted">
                  ממוצע 7 ימים:{' '}
                  <bdi dir="ltr" className="tabular-nums">
                    {h.startWeightKg?.toFixed(1) ?? '—'} ➔ {h.endWeightKg?.toFixed(1) ?? '—'}
                  </bdi>{' '}
                  ק״ג
                  {delta != null ? (
                    <>
                      {' '}
                      (<bdi dir="ltr">{`${delta > 0 ? '+' : ''}${delta.toFixed(1)}`}</bdi>)
                    </>
                  ) : null}
                  {h.startWaistCm != null && h.endWaistCm != null ? (
                    <>
                      {' · מותן '}
                      <bdi dir="ltr" className="tabular-nums">
                        {displayDecimal(h.startWaistCm)} ➔ {displayDecimal(h.endWaistCm)}
                      </bdi>{' '}
                      ס״מ
                    </>
                  ) : null}
                  {h.avgCalories != null ? ` · ממוצע ${h.avgCalories} קק״ל` : ''}
                </p>
              </div>
              <IconButton
                label="מחק מההיסטוריה"
                tone="danger"
                onClick={() => {
                  if (window.confirm('למחוק את המחזור מההיסטוריה?')) {
                    deletePhaseHistory(h.id)
                  }
                }}
              >
                <Trash2 className="size-3.5" strokeWidth={1.75} />
              </IconButton>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
