import { Info, Moon, Play, TriangleAlert } from 'lucide-react'
import { useAppData } from '../../context/AppDataContext'
import { useWorkoutSession } from '../../context/WorkoutSessionContext'
import { useTrainingSequence } from '../../hooks/useTrainingSequence'
import { HEAVY_HANDLES_ADVICE, reachedHeaviestHandles } from '../../lib/blockCycle'
import { LOW_ENERGY_RULE } from '../../lib/sequenceRules'
import { dayWorkoutName, isMiniSession } from '../../lib/trainingSequence'

/** Soft scheduling hints: shown, never blocking. */
export function SequenceWarnings({ warnings }: { warnings: string[] }) {
  if (!warnings.length) return null
  return (
    <ul className="space-y-1.5">
      {warnings.map((w) => (
        <li key={w} className="flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2 text-xs leading-snug text-amber-900">
          <TriangleAlert className="mt-px size-3.5 shrink-0 text-amber-600" strokeWidth={2} />
          {w}
        </li>
      ))}
    </ul>
  )
}

/** Shown once the heaviest handles are no longer heavy enough. */
export function EquipmentNotice() {
  const { workoutLogs } = useWorkoutSession()
  if (!reachedHeaviestHandles(workoutLogs)) return null
  return <p className="rounded-xl bg-blue-50 px-3 py-2 text-xs leading-snug text-blue-900">{HEAVY_HANDLES_ADVICE}</p>
}

export function LowEnergyRule() {
  return (
    <details className="rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600">
      <summary className="flex min-h-7 cursor-pointer list-none items-center gap-1.5 font-semibold">
        <Info className="size-3.5 text-blue-600" strokeWidth={2} />
        יום בלי כוח?
      </summary>
      <p className="mt-1 leading-relaxed">{LOW_ENERGY_RULE}</p>
    </details>
  )
}

/** Rest-day mini-sessions (~15 minutes): logged, but not counted as a workout. */
export function MiniSessions() {
  const { workoutTemplates } = useAppData()
  const { startFlexibleWorkout, activeWorkout } = useWorkoutSession()
  const minis = workoutTemplates.filter((t) => isMiniSession(t.name) && t.exercises.length > 0)
  if (!minis.length) return null
  return (
    <div className="space-y-1.5">
      <p className="text-xs font-semibold text-muted">מיני-סשן ליום מנוחה · כ-15 דק׳, בעצימות נמוכה</p>
      {minis.map((t) => (
        <button
          key={t.id}
          type="button"
          onClick={() =>
            startFlexibleWorkout({ name: t.name, exercises: t.exercises, estimatedCalories: t.estimatedCalories ?? null })
          }
          className="flex min-h-12 w-full items-center gap-3 rounded-2xl border border-cyan-200 bg-cyan-50 px-3 text-right text-sm font-semibold text-cyan-900 transition hover:bg-cyan-100"
        >
          <Play className="size-4 shrink-0" strokeWidth={2} />
          <span className="min-w-0 flex-1">{t.name.replace(/^מיני-סשן:\s*/, '')}</span>
          <span className="shrink-0 text-[11px] font-medium text-cyan-700">
            {activeWorkout ? 'יש אימון פעיל' : `${t.exercises.length} תרגילים`}
          </span>
        </button>
      ))}
    </div>
  )
}

/** Pick another workout, or rest, for today only. The sequence itself does not change. */
export function TodayChoice() {
  const { sequence, plan, choose } = useTrainingSequence()
  if (plan.source === 'done' || !sequence.length) return null
  const value = plan.type === 'rest' ? 'rest' : (plan.day?.id ?? '')
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2">
      <label className="block text-xs text-muted">
        האימון של היום
        <select
          className="mt-1 field"
          value={value}
          onChange={(e) =>
            choose(
              e.target.value === 'rest' ? { kind: 'rest', dayId: null } : { kind: 'workout', dayId: e.target.value },
            )
          }
        >
          {sequence.map((d) => (
            <option key={d.id} value={d.id}>
              {dayWorkoutName(d)}
            </option>
          ))}
          <option value="rest">מנוחה</option>
        </select>
      </label>
      <button
        type="button"
        onClick={() => choose(plan.source === 'choice' ? null : { kind: 'rest', dayId: null })}
        className="inline-flex min-h-11 items-center gap-1.5 rounded-2xl bg-slate-100 px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-200"
      >
        {plan.source === 'choice' ? (
          'חזרה לרצף'
        ) : (
          <>
            <Moon className="size-3.5" strokeWidth={2} />
            מנוחה היום
          </>
        )}
      </button>
    </div>
  )
}
