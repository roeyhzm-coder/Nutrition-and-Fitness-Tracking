import { useState } from 'react'
import { Archive, ArchiveRestore, ChevronDown, Pencil, Plus, Trash2 } from 'lucide-react'
import { useAppData } from '../../context/AppDataContext'
import {
  HABIT_CATEGORIES,
  HABIT_CATEGORY_META,
  liveHabits,
  outsideVolumeLine,
  patchHabit,
  withHabit,
  type HabitCategory,
  type LifeHabit,
} from '../../lib/coach'
import { displayDecimal, parsePositiveDecimal } from '../../lib/numericInput'
import { parseLocalDateKey } from '../../lib/types'
import { ExerciseStickmanSvg } from '../ExerciseStickmanSvg'
import { Button } from '../ui/button'
import { Modal } from '../ui/Modal'
import { NumericInput } from '../ui/NumericInput'
import { TipActionsMenu } from './TipActionsMenu'

type Form = {
  name: string
  amount: string
  trigger: string
  category: HabitCategory
  muscle: string
  repsPerSide: string
  timesPerDay: string
}

function toForm(habit: LifeHabit | null, category: HabitCategory): Form {
  return {
    name: habit?.name ?? '',
    amount: habit?.amount ?? '',
    trigger: habit?.trigger ?? '',
    category: habit?.category ?? category,
    muscle: habit?.muscle ?? '',
    repsPerSide: displayDecimal(habit?.repsPerSide ?? null),
    timesPerDay: displayDecimal(habit?.timesPerDay ?? null),
  }
}

function HabitForm({
  habit,
  category,
  onSave,
}: {
  habit: LifeHabit | null
  category: HabitCategory
  onSave: (form: Form) => void
}) {
  const [form, setForm] = useState(() => toForm(habit, category))
  const set = (patch: Partial<Form>) => setForm((p) => ({ ...p, ...patch }))
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault()
        if (form.name.trim()) onSave(form)
      }}
    >
      <label className="block text-xs text-muted">
        שם ההרגל
        <input autoFocus required value={form.name} onChange={(e) => set({ name: e.target.value })} className="mt-1 field" />
      </label>
      <label className="block text-xs text-muted">
        כמות / תדירות
        <input
          value={form.amount}
          onChange={(e) => set({ amount: e.target.value })}
          placeholder="למשל: 15 לכל רגל, 3 פעמים ביום"
          className="mt-1 field"
        />
      </label>
      <label className="block text-xs text-muted">
        מתי
        <input
          value={form.trigger}
          onChange={(e) => set({ trigger: e.target.value })}
          placeholder="למשל: אחרי כל ארוחה"
          className="mt-1 field"
        />
      </label>
      <div className="grid grid-cols-4 gap-1.5" role="radiogroup" aria-label="קטגוריה">
        {HABIT_CATEGORIES.map((c) => (
          <button
            key={c}
            type="button"
            role="radio"
            aria-checked={form.category === c}
            onClick={() => set({ category: c })}
            className={[
              'min-h-11 rounded-xl text-xs font-bold transition',
              form.category === c ? 'bg-blue-600 text-white' : HABIT_CATEGORY_META[c].chip,
            ].join(' ')}
          >
            {HABIT_CATEGORY_META[c].label}
          </button>
        ))}
      </div>
      {form.category === 'training' ? (
        <fieldset className="rounded-2xl bg-slate-50 p-3">
          <legend className="sr-only">נפח אימון</legend>
          <p className="mb-2 text-xs text-muted">רשות: לחישוב נפח האימון מחוץ לאימונים</p>
          <div className="grid grid-cols-3 gap-2">
            <label className="block text-xs text-muted">
              שריר
              <input value={form.muscle} onChange={(e) => set({ muscle: e.target.value })} placeholder="שוקיים" className="mt-1 field" />
            </label>
            <label className="block text-xs text-muted">
              חזרות לרגל
              <NumericInput decimals={0} value={form.repsPerSide} onChange={(v) => set({ repsPerSide: v })} placeholder="15" />
            </label>
            <label className="block text-xs text-muted">
              פעמים ביום
              <NumericInput decimals={0} value={form.timesPerDay} onChange={(v) => set({ timesPerDay: v })} placeholder="3" />
            </label>
          </div>
        </fieldset>
      ) : null}
      <Button type="submit" variant="accent" className="w-full" disabled={!form.name.trim()}>
        שמור
      </Button>
    </form>
  )
}

/** Fixed lifestyle habits: a declared list by category, with no daily ticking. */
export function HabitsPanel() {
  const { coach, updateCoach } = useAppData()
  const habits = liveHabits(coach)
  const active = habits.filter((h) => !h.archivedAt)
  const archived = habits.filter((h) => h.archivedAt)
  const [editing, setEditing] = useState<{ habit: LifeHabit | null; category: HabitCategory } | null>(null)
  const [archiveOpen, setArchiveOpen] = useState(false)
  const volume = outsideVolumeLine(active)

  function row(habit: LifeHabit) {
    const isArchived = habit.archivedAt != null
    return (
      <li key={habit.id} className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white py-2 ps-3 pe-1.5">
        {habit.category === 'training' ? <ExerciseStickmanSvg name={habit.name} size="sm" /> : null}
        <div className={`min-w-0 flex-1 ${isArchived ? 'opacity-60' : ''}`}>
          <p className="text-sm font-bold text-text">{habit.name}</p>
          {habit.amount || habit.trigger ? (
            <p className="text-xs leading-snug text-slate-600">{[habit.amount, habit.trigger].filter(Boolean).join(' · ')}</p>
          ) : null}
          <p className="mt-0.5 text-[11px] text-muted">
            {isArchived
              ? `בארכיון מ-${new Date(habit.archivedAt!).toLocaleDateString('he-IL')}`
              : `מאז ${parseLocalDateKey(habit.startDate).toLocaleDateString('he-IL')}`}
          </p>
        </div>
        <TipActionsMenu
          label={`פעולות להרגל ${habit.name}`}
          actions={[
            { label: 'ערוך', icon: Pencil, onSelect: () => setEditing({ habit, category: habit.category }) },
            isArchived
              ? {
                  label: 'החזר לפעילים',
                  icon: ArchiveRestore,
                  onSelect: () => updateCoach((s) => patchHabit(s, habit.id, { archivedAt: null })),
                }
              : {
                  label: 'העבר לארכיון',
                  icon: Archive,
                  onSelect: () => updateCoach((s) => patchHabit(s, habit.id, { archivedAt: new Date().toISOString() })),
                },
            {
              label: 'מחק',
              icon: Trash2,
              destructive: true,
              onSelect: () => {
                if (window.confirm(`למחוק את ההרגל "${habit.name}"? כדי לשמור היסטוריה אפשר להעביר לארכיון.`)) {
                  updateCoach((s) => patchHabit(s, habit.id, { deleted: true }))
                }
              },
            },
          ]}
        />
      </li>
    )
  }

  return (
    <div className="space-y-4" dir="rtl">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted">דברים שעושים קבוע. בלי סימון יומי ובלי תזכורות.</p>
        <Button variant="accent" size="sm" onClick={() => setEditing({ habit: null, category: 'training' })}>
          <Plus className="size-3.5" strokeWidth={2.25} />
          חדש
        </Button>
      </div>

      {active.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-5 py-8 text-center text-sm text-muted">
          עוד אין הרגלים פעילים. הוסף את הראשון בלחיצה על "חדש".
        </p>
      ) : null}

      {HABIT_CATEGORIES.map((category) => {
        const items = active.filter((h) => h.category === category)
        if (!items.length) return null
        return (
          <section key={category} className="rounded-2xl border border-slate-200 bg-slate-50/50 p-3 shadow-sm shadow-slate-200/80">
            <h2 className="mb-2">
              <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${HABIT_CATEGORY_META[category].chip}`}>
                {HABIT_CATEGORY_META[category].label}
              </span>
            </h2>
            <ul className="space-y-2">{items.map(row)}</ul>
          </section>
        )
      })}

      {volume ? <p className="rounded-xl bg-blue-50 px-3 py-2 text-xs text-blue-900">{volume}</p> : null}

      {archived.length ? (
        <section>
          <button
            type="button"
            aria-expanded={archiveOpen}
            onClick={() => setArchiveOpen((v) => !v)}
            className="flex min-h-11 w-full items-center justify-between rounded-xl px-2 text-xs font-semibold text-muted"
          >
            ארכיון ({archived.length})
            <ChevronDown className={`size-4 transition-transform ${archiveOpen ? 'rotate-180' : ''}`} strokeWidth={2} />
          </button>
          {archiveOpen ? <ul className="space-y-2">{archived.map(row)}</ul> : null}
        </section>
      ) : null}

      <Modal open={editing != null} title={editing?.habit ? 'עריכת הרגל' : 'הרגל חדש'} onClose={() => setEditing(null)}>
        {editing ? (
          <HabitForm
            habit={editing.habit}
            category={editing.category}
            onSave={(form) => {
              const training = form.category === 'training'
              updateCoach((s) =>
                withHabit(
                  s,
                  {
                    name: form.name.trim(),
                    amount: form.amount.trim(),
                    trigger: form.trigger.trim(),
                    category: form.category,
                    muscle: training ? form.muscle.trim() : '',
                    repsPerSide: training ? parsePositiveDecimal(form.repsPerSide) : null,
                    timesPerDay: training ? parsePositiveDecimal(form.timesPerDay) : null,
                  },
                  editing.habit?.id,
                ),
              )
              setEditing(null)
            }}
          />
        ) : null}
      </Modal>
    </div>
  )
}
