import { useState } from 'react'
import { Check, Moon, Pencil, X } from 'lucide-react'
import { useAppData } from '../../context/AppDataContext'
import { useTodayKey } from '../../hooks/useTodayKey'
import {
  EVENING_DAY_LABELS,
  EVENING_DAYS,
  EVENING_ITEM_IDS,
  EVENING_SCHEDULE_LEGEND,
  eveningHeaderTitle,
  type EveningDayType,
  type EveningItem,
} from '../../lib/morningRoutine'
import { parseLocalDateKey } from '../../lib/types'

const DAY_TYPES: readonly EveningDayType[] = ['pull', 'push']

/**
 * Compact evening routine reminder: 1:1 with Morning A/B
 * (A on א׳·ג׳·ו׳ · B on ב׳·ד׳·ה׳·ש׳). Header and legend read the live saved items.
 */
export function EveningForearmsCard() {
  const { morningRoutine, setEveningForearmsDone, updateEveningItem } = useAppData()
  const today = useTodayKey()
  const weekday = parseLocalDateKey(today).getDay()
  const items = EVENING_ITEM_IDS.map((id) => morningRoutine.eveningItems[id])
  const todayItem = items.find((item) => EVENING_DAYS[item.dayType].includes(weekday))
  const done = morningRoutine.evening[today]?.done === true
  const [editing, setEditing] = useState<EveningItem['id'] | null>(null)

  return (
    <section
      dir="rtl"
      className="space-y-2 rounded-2xl border border-slate-200 bg-white px-3 py-2.5 shadow-sm shadow-slate-200/80"
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="flex min-w-0 items-center gap-1.5 text-sm font-bold text-text">
          <Moon className="size-4 shrink-0 text-indigo-500" strokeWidth={2} aria-hidden />
          <span className="truncate">{eveningHeaderTitle(todayItem)}</span>
        </h3>
        <button
          type="button"
          aria-pressed={done}
          onClick={() => setEveningForearmsDone(today, !done)}
          className={[
            'inline-flex min-h-9 shrink-0 items-center gap-1 rounded-full px-3 text-xs font-bold transition active:scale-[0.97]',
            done
              ? 'bg-teal-50 text-teal-800 ring-1 ring-teal-200 hover:bg-teal-100'
              : 'bg-blue-600 text-white shadow-sm shadow-blue-600/25 hover:bg-blue-700',
          ].join(' ')}
        >
          {done ? <Check className="size-3.5" strokeWidth={3} aria-hidden /> : null}
          {done ? 'בוצע היום ✓' : 'בוצע היום ✓'}
        </button>
      </div>

      <div className="space-y-0.5 text-[10px] font-medium leading-snug text-muted">
        {items.map((item) => (
          <p key={item.id} className="truncate">
            {item.name}: {EVENING_SCHEDULE_LEGEND[item.dayType]}
          </p>
        ))}
        <p className="text-[9px] opacity-80">לא נספר ב־6/7 בוקר</p>
      </div>

      <ul className="space-y-1.5">
        {items.map((item) => {
          const isToday = item.id === todayItem?.id
          const label = EVENING_DAY_LABELS[item.dayType]
          if (editing === item.id) {
            return (
              <li key={item.id}>
                <EveningItemEditor
                  item={item}
                  onCancel={() => setEditing(null)}
                  onSave={(patch) => {
                    updateEveningItem(item.id, patch)
                    setEditing(null)
                  }}
                />
              </li>
            )
          }
          return (
            <li
              key={item.id}
              className={[
                'rounded-xl px-2.5 py-2',
                isToday ? 'bg-blue-50/70 ring-1 ring-blue-200' : 'bg-slate-50',
              ].join(' ')}
            >
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                    <span className="text-[13px] font-bold text-text">{item.name}</span>
                    {isToday ? (
                      <span className="rounded-full bg-blue-600 px-1.5 py-px text-[10px] font-bold text-white">
                        היום
                      </span>
                    ) : null}
                  </div>
                  <p
                    className={[
                      'mt-0.5 inline-flex rounded-full px-2 py-px text-[11px] font-semibold',
                      item.dayType === 'pull'
                        ? 'bg-indigo-100 text-indigo-800'
                        : 'bg-orange-100 text-orange-800',
                    ].join(' ')}
                  >
                    {label.title}: {label.days}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-700">{item.prescription}</p>
                  {item.cue ? (
                    <p className="mt-1 rounded-lg bg-white/80 px-2 py-1 text-[11px] leading-snug text-slate-600 ring-1 ring-slate-100">
                      {item.cue}
                    </p>
                  ) : null}
                </div>
                <button
                  type="button"
                  onClick={() => setEditing(item.id)}
                  aria-label={`ערוך ${item.name}`}
                  title="ערוך"
                  className="flex size-9 shrink-0 items-center justify-center rounded-full text-muted transition hover:bg-white hover:text-text"
                >
                  <Pencil className="size-3.5" strokeWidth={2} />
                </button>
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function EveningItemEditor({
  item,
  onSave,
  onCancel,
}: {
  item: EveningItem
  onSave: (patch: Pick<EveningItem, 'name' | 'prescription' | 'cue' | 'dayType'>) => void
  onCancel: () => void
}) {
  const [name, setName] = useState(item.name)
  const [prescription, setPrescription] = useState(item.prescription)
  const [cue, setCue] = useState(item.cue)
  const [dayType, setDayType] = useState<EveningDayType>(item.dayType)
  const canSave = name.trim().length > 0 && prescription.trim().length > 0

  return (
    <form
      className="space-y-2 rounded-xl bg-slate-50 p-2.5 ring-1 ring-slate-200"
      onSubmit={(e) => {
        e.preventDefault()
        if (!canSave) return
        onSave({
          name: name.trim(),
          prescription: prescription.trim(),
          cue: cue.trim(),
          dayType,
        })
      }}
    >
      <label className="block space-y-1">
        <span className="text-[11px] font-semibold text-muted">שם התרגיל</span>
        <input value={name} maxLength={80} onChange={(e) => setName(e.target.value)} dir="rtl" className="field w-full text-sm" />
      </label>
      <label className="block space-y-1">
        <span className="text-[11px] font-semibold text-muted">סטים / חזרות</span>
        <input
          value={prescription}
          maxLength={120}
          onChange={(e) => setPrescription(e.target.value)}
          dir="rtl"
          className="field w-full text-sm"
        />
      </label>
      <label className="block space-y-1">
        <span className="text-[11px] font-semibold text-muted">דגשים / סיום</span>
        <input
          value={cue}
          maxLength={160}
          onChange={(e) => setCue(e.target.value)}
          dir="rtl"
          className="field w-full text-sm"
        />
      </label>
      <div className="space-y-1">
        <span className="text-[11px] font-semibold text-muted">מתאים ל</span>
        <div className="grid grid-cols-2 gap-1 rounded-xl bg-white p-1 ring-1 ring-slate-200" role="radiogroup">
          {DAY_TYPES.map((type) => (
            <button
              key={type}
              type="button"
              role="radio"
              aria-checked={dayType === type}
              onClick={() => setDayType(type)}
              className={[
                'flex min-h-10 flex-col items-center justify-center rounded-lg px-1 text-xs font-bold transition',
                dayType === type ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-100',
              ].join(' ')}
            >
              {EVENING_DAY_LABELS[type].title}
              <span className="text-[10px] font-medium opacity-80">{EVENING_DAY_LABELS[type].days}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="flex gap-1.5">
        <button
          type="submit"
          disabled={!canSave}
          className="min-h-10 flex-1 rounded-xl bg-blue-600 text-xs font-bold text-white transition hover:bg-blue-700 disabled:opacity-50"
        >
          שמור
        </button>
        <button
          type="button"
          onClick={onCancel}
          aria-label="ביטול"
          className="flex min-h-10 items-center justify-center gap-1 rounded-xl px-3 text-xs font-semibold text-muted transition hover:bg-slate-100"
        >
          <X className="size-3.5" strokeWidth={2} />
          ביטול
        </button>
      </div>
    </form>
  )
}
