import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, Settings2 } from 'lucide-react'
import { useAppData } from '../../context/AppDataContext'
import { useFocusSessions } from '../../hooks/useFocusSessions'
import { activeFocusLabel, focusWeek, type FocusWeekDay, type RestDayFocusSession } from '../../lib/focusSessions'
import { Button } from '../ui/button'
import { Card } from '../ui/Card'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '../ui/dropdown-menu'

const TARGETS = [1, 2, 3, 4, 5, 6, 7] as const

/** This week's rest-day focus sessions. Separate from the strength workouts and their sequence. */
export function FocusWeekCard() {
  const { weekStartsOn } = useAppData()
  const { today, sessions, active, target, setTarget, toggleDay } = useFocusSessions()
  const [pickedDate, setPickedDate] = useState<string | null>(null)
  const { days, count } = focusWeek(sessions, weekStartsOn, today)
  const reached = count >= target
  const label = activeFocusLabel(sessions)

  /** What a tap on this day can mean: the active sessions, plus any already marked on it. */
  const optionsOf = (day: FocusWeekDay): RestDayFocusSession[] =>
    sessions.filter((s) => s.enabled || day.done.some((d) => d.id === s.id))

  function tap(day: FocusWeekDay) {
    const options = optionsOf(day)
    if (options.length === 1) {
      setPickedDate(null)
      toggleDay(options[0]!, day.date)
    } else {
      setPickedDate((prev) => (prev === day.date ? null : day.date))
    }
  }

  const picked = days.find((d) => d.date === pickedDate)
  const todaySlot = days.find((d) => d.date === today)
  const doneToday = Boolean(todaySlot?.done.length)

  return (
    <Card
      title="אימוני פוקוס · ימי מנוחה"
      action={
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label={`יעד ${target} בשבוע, שינוי היעד`}
              className="inline-flex min-h-9 shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-slate-100 px-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-200"
            >
              יעד {target} בשבוע
              <Settings2 className="size-3.5 text-muted" strokeWidth={1.75} />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="min-w-36">
            <DropdownMenuLabel>יעד שבועי</DropdownMenuLabel>
            <DropdownMenuRadioGroup value={String(target)} onValueChange={(next) => setTarget(Number(next))}>
              {TARGETS.map((n) => (
                <DropdownMenuRadioItem key={n} value={String(n)}>
                  {n === 1 ? 'פעם בשבוע' : `${n} בשבוע`}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      }
    >
      <div className={`rounded-2xl border px-4 py-4 ${reached ? 'border-cyan-200 bg-cyan-50' : 'border-slate-200 bg-white'}`}>
        <div className="flex items-center justify-between gap-3">
          {label ? (
            <p className="min-w-0 text-sm font-bold leading-snug text-text">מיקוד נוכחי: {label}</p>
          ) : (
            <p className="min-w-0 text-sm text-muted">
              אין פוקוס פעיל.{' '}
              <Link to="/workouts" className="font-semibold text-blue-700">
                להפעלה באימונים
              </Link>
            </p>
          )}
          <p
            className={`shrink-0 rounded-2xl px-3 py-2 text-sm font-extrabold tabular-nums ${
              reached ? 'bg-white text-cyan-700' : 'bg-slate-100 text-slate-700'
            }`}
          >
            <bdi>
              {count}/{target}
            </bdi>
            {reached ? ' ✓' : ''}
          </p>
        </div>
        {reached ? <p className="mt-1 text-xs font-semibold text-cyan-700">עמד ביעד</p> : null}

        <div className="mt-3 grid grid-cols-7 gap-1">
          {days.map((day) => {
            const done = day.done.length > 0
            const names = day.done.map((s) => s.title).join(', ')
            return (
              <button
                key={day.date}
                type="button"
                aria-pressed={done}
                aria-label={`${day.weekday} · ${done ? names : day.date}`}
                disabled={day.date > today || !optionsOf(day).length}
                onClick={() => tap(day)}
                className={[
                  'mx-auto flex aspect-square w-full max-w-11 items-center justify-center rounded-full text-[10px] font-bold transition disabled:opacity-45',
                  done ? 'bg-blue-600 text-white shadow-md shadow-blue-600/20' : 'bg-slate-50 text-muted ring-1 ring-slate-200',
                  day.date === today && !done ? '!ring-2 !ring-blue-400' : '',
                ].join(' ')}
              >
                {day.weekday}
              </button>
            )
          })}
        </div>

        {picked && optionsOf(picked).length > 1 ? (
          <div className="mt-3 space-y-2" role="group" aria-label={`אימוני פוקוס ביום ${picked.weekday}`}>
            <p className="text-xs text-muted">מה בוצע ביום {picked.weekday}?</p>
            {optionsOf(picked).map((s) => {
              const on = picked.done.some((d) => d.id === s.id)
              return (
                <button
                  key={s.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggleDay(s, picked.date)}
                  className={`flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl px-3 text-sm font-semibold ${
                    on ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {on ? <Check className="size-4 shrink-0" strokeWidth={2.5} /> : null}
                  {s.title}
                </button>
              )
            })}
          </div>
        ) : null}
      </div>

      {active.length && todaySlot ? (
        <Button variant="surface" className="mt-3 w-full" aria-pressed={doneToday} onClick={() => tap(todaySlot)}>
          <Check className="size-4" strokeWidth={2.5} />
          {doneToday ? 'בוצע היום' : 'סמן בוצע היום'}
        </Button>
      ) : null}
    </Card>
  )
}
