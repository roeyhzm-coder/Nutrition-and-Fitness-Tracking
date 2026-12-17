import { useState } from 'react'
import { useAppData } from '../../context/AppDataContext'
import { displayDecimal, parseDecimal, parseInteger } from '../../lib/numericInput'
import { PHASE_LABELS, type MacroTargets } from '../../lib/types'
import { AiReviewBadge } from '../ai/AiReviewBadge'
import { Button } from '../ui/button'
import { Card } from '../ui/Card'
import { NumericInput } from '../ui/NumericInput'
import { NutritionPhasePicker } from './NutritionPhasePicker'

type Form = Record<keyof MacroTargets, string> & {
  weeklyWorkoutTarget: string
}

function toForm(
  macros: MacroTargets,
  weekly: number,
): Form {
  return {
    calories: displayDecimal(macros.calories),
    protein: displayDecimal(macros.protein),
    carbs: displayDecimal(macros.carbs),
    fats: displayDecimal(macros.fats),
    weeklyWorkoutTarget: displayDecimal(weekly || 4),
  }
}

const AI_PRESETS = [7, 14, 28, 56] as const

function aiLabel(remaining: number): string {
  if (remaining <= 0) return 'הגיע הזמן לעדכון AI'
  if (remaining === 1) return 'עדכון AI מחר'
  return `עדכון AI בעוד ${remaining} ימים`
}

export function GoalsEditorCard() {
  const {
    macroTargets,
    setMacroTargets,
    goal,
    setGoal,
    phase,
    profile,
    setProfile,
  } = useAppData()
  const [form, setForm] = useState<Form>(() =>
    toForm(macroTargets, goal.weeklyWorkoutTarget),
  )
  const [source, setSource] = useState({
    macros: macroTargets,
    weekly: goal.weeklyWorkoutTarget,
    phase,
  })
  const [saved, setSaved] = useState(false)

  if (
    source.macros !== macroTargets ||
    source.weekly !== goal.weeklyWorkoutTarget ||
    source.phase !== phase
  ) {
    setSource({
      macros: macroTargets,
      weekly: goal.weeklyWorkoutTarget,
      phase,
    })
    setForm(toForm(macroTargets, goal.weeklyWorkoutTarget))
  }

  function field(key: keyof MacroTargets, label: string, decimals = 2) {
    return (
      <label className="block text-xs text-muted">
        {label}
        <NumericInput
          decimals={decimals}
          value={form[key]}
          onChange={(next) => setForm((prev) => ({ ...prev, [key]: next }))}
        />
      </label>
    )
  }

  return (
    <Card title={`יעדי תזונה ושבוע · ${PHASE_LABELS[phase]}`}>
      <div className="mb-4">
        <NutritionPhasePicker />
      </div>
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault()
          setMacroTargets({
            calories: parseDecimal(form.calories) ?? 0,
            protein: parseDecimal(form.protein) ?? 0,
            carbs: parseDecimal(form.carbs) ?? 0,
            fats: parseDecimal(form.fats) ?? 0,
          })
          const weekly = Math.max(1, parseInteger(form.weeklyWorkoutTarget) ?? 4)
          setGoal({ ...goal, weeklyWorkoutTarget: weekly })
          setSaved(true)
          window.setTimeout(() => setSaved(false), 2000)
        }}
      >
        <div className="grid grid-cols-2 items-end gap-2">
          {field('protein', 'חלבון ליום (ג׳)', 2)}
          <label className="block text-xs text-muted">
            אימונים בשבוע
            <NumericInput
              decimals={0}
              value={form.weeklyWorkoutTarget}
              onChange={(weeklyWorkoutTarget) =>
                setForm((prev) => ({ ...prev, weeklyWorkoutTarget }))
              }
            />
          </label>
        </div>
        <details>
          <summary className="min-h-11 cursor-pointer py-3 text-xs font-semibold text-muted">
            יעדי מאקרו ברקע (אופציונלי — לא נספרים)
          </summary>
          <div className="grid grid-cols-3 gap-2 pb-1">
            {field('calories', 'קלוריות', 2)}
            {field('carbs', 'פחמימות (ג׳)', 2)}
            {field('fats', 'שומן (ג׳)', 2)}
          </div>
        </details>
        <Button type="submit" className="w-full" variant="accent">
          {saved ? 'נשמר ✓' : 'שמור יעדים'}
        </Button>
      </form>
      <div className="mt-4">
        <AiReviewBadge
          title="תזכורת עדכון AI"
          cycle={{ intervalDays: profile.aiCheckinIntervalDays, anchorDate: profile.lastAiExportAt ?? goal.startDate }}
          presets={AI_PRESETS}
          label={aiLabel}
          showEditIcon
          onSave={({ intervalDays, anchorDate }) =>
            setProfile({
              ...profile,
              aiCheckinIntervalDays: intervalDays,
              lastAiExportAt: anchorDate,
              aiCheckinUpdatedAt: new Date().toISOString(),
            })
          }
        />
      </div>
    </Card>
  )
}
