import { Check, Moon, Zap } from 'lucide-react'
import { useAppData } from '../../context/AppDataContext'
import { useTodayKey } from '../../hooks/useTodayKey'
import { parseLocalDateKey } from '../../lib/types'

type ForearmItem = {
  id: 'gripper' | 'flexbar'
  name: string
  /** JS weekdays (0 = Sunday). */
  days: readonly number[]
  daysLabel: string
  prescription: string
  posing: string
}

/**
 * Aligned with Block 3 for 48h grip recovery: Gripper on the pull / combo days,
 * FlexBar on the push / complementary days, Thursday off.
 */
const ITEMS: readonly ForearmItem[] = [
  {
    id: 'gripper',
    name: 'גריפר (Hand Gripper)',
    days: [0, 2, 5],
    daysLabel: "א' · ג' · ו'",
    prescription: '3 × 5-8 איטי לכל יד',
    posing: 'פרוס אצבעות הכי רחב שאפשר ומתח גב כף היד אחורה',
  },
  {
    id: 'flexbar',
    name: 'מוט פיתול (FlexBar)',
    days: [1, 3, 6],
    daysLabel: "ב' · ד' · ש'",
    prescription: '3 × 10-15 סיבובים איטיים לכל יד',
    posing: 'סגור אגרוף חזק וכופף את כף היד פנימה לכיוון האמה',
  },
]

/** Compact evening reminder (no timers / tables); the daily check syncs with the morning payload. */
export function EveningForearmsCard() {
  const { morningRoutine, setEveningForearmsDone } = useAppData()
  const today = useTodayKey()
  const weekday = parseLocalDateKey(today).getDay()
  const todayItem = ITEMS.find((item) => item.days.includes(weekday)) ?? null
  const done = morningRoutine.evening[today]?.done === true

  return (
    <section
      dir="rtl"
      className="space-y-2 rounded-2xl border border-slate-200 bg-white px-3 py-2.5 shadow-sm shadow-slate-200/80"
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 text-sm font-bold text-text">
          <Moon className="size-4 text-indigo-500" strokeWidth={2} aria-hidden />
          ערב · אמות (תזכיר)
        </h3>
        {todayItem ? (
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
            {done ? 'בוצע היום' : 'בוצע היום ✓'}
          </button>
        ) : (
          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600">
            ה' · מנוחה לאמות
          </span>
        )}
      </div>

      <ul className="space-y-1.5">
        {ITEMS.map((item) => {
          const isToday = item.id === todayItem?.id
          return (
            <li
              key={item.id}
              className={[
                'rounded-xl px-2.5 py-2',
                isToday ? 'bg-blue-50/70 ring-1 ring-blue-200' : 'bg-slate-50',
              ].join(' ')}
            >
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span className="text-[13px] font-bold text-text">{item.name}</span>
                {isToday ? (
                  <span className="rounded-full bg-blue-600 px-1.5 py-px text-[10px] font-bold text-white">היום</span>
                ) : null}
                <span className="text-[11px] font-medium text-muted">{item.daysLabel}</span>
              </div>
              <p className="text-xs text-slate-700">{item.prescription}</p>
              <p className="mt-1 flex items-start gap-1 rounded-lg bg-amber-50 px-2 py-1 text-[11px] leading-snug text-amber-900 ring-1 ring-amber-200/80">
                <Zap className="mt-px size-3 shrink-0 text-amber-600" strokeWidth={2} fill="currentColor" aria-hidden />
                <span className="min-w-0 break-words">{item.posing}</span>
              </p>
            </li>
          )
        })}
      </ul>
      {todayItem ? (
        <div className="flex items-center justify-between gap-2">
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
            ה' · מנוחה לאמות
          </span>
          <span className="text-[10px] text-muted">לא נספר במעקב שגרת הבוקר</span>
        </div>
      ) : null}
    </section>
  )
}
