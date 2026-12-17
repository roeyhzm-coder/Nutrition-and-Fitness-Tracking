import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { ArrowLeftRight, Check, Library, Plus, Search, Sparkles, Trash2, X } from 'lucide-react'
import { useAppData } from '../../context/AppDataContext'
import { ExerciseStickmanSvg } from '../ExerciseStickmanSvg'
import { SimilarNameHint } from './SimilarNameHint'
import {
  EXERCISE_LIBRARY,
  LIBRARY_EQUIPMENT,
  MUSCLE_GROUPS,
  MUSCLE_GROUP_DEFAULT_LABEL,
  MUSCLE_GROUP_META,
  WORKOUT_TYPES,
  WORKOUT_TYPE_LABEL,
  matchesLibrarySearch,
  swapTiers,
  toLibraryExercise,
  type LibraryEquipment,
  type LibraryExercise,
  type MuscleGroup,
  type WorkoutType,
} from '../../data/exerciseLibrary'
import { customLibraryExercises, type CustomExerciseInput } from '../../lib/exerciseLibraryStore'
import { canonicalExerciseKey } from '../../lib/exerciseDefaults'
import type { EffortTag } from '../../lib/types'

// ---------------------------------------------------------------------------
// Shared bits
// ---------------------------------------------------------------------------

/** Curated catalog + the user's own exercises (custom first inside each category). */
export function useExerciseLibrary(): LibraryExercise[] {
  const { customExercises } = useAppData()
  return useMemo(() => [...customLibraryExercises(customExercises), ...EXERCISE_LIBRARY], [customExercises])
}

type GroupFilter = 'all' | WorkoutType

const GROUP_PILLS: readonly { id: GroupFilter; label: string }[] = [
  { id: 'all', label: 'הכל' },
  ...WORKOUT_TYPES.map((t) => ({ id: t, label: WORKOUT_TYPE_LABEL[t] })),
]

const byType = (group: GroupFilter) => (i: LibraryExercise) => group === 'all' || i.workoutType === group

const EFFORT_CHIP: Readonly<Record<EffortTag, { label: string; className: string }>> = {
  peak_strength: { label: 'כוח שיא', className: 'bg-amber-50 text-amber-800 ring-amber-200/80' },
  explosive: { label: 'מתפרץ', className: 'bg-sky-50 text-sky-800 ring-sky-200/80' },
  controlled_volume: { label: 'נפח מבוקר', className: 'bg-emerald-50 text-emerald-800 ring-emerald-200/80' },
}

function shortRest(rest: string): string {
  return rest.replace(/דקות|דקה/g, 'דק׳').replace(/שניות/g, 'שנ׳').trim()
}

function Chip({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <span
      className={`inline-flex h-6 items-center rounded-full px-2 text-[11px] font-bold tabular-nums ring-1 ${className || 'bg-slate-50 text-slate-700 ring-slate-200'}`}
    >
      {children}
    </span>
  )
}

/** Short status line pinned above the bottom nav. */
export function useFlashToast(ms = 3200) {
  const [message, setMessage] = useState<string | null>(null)
  const timer = useRef<number | null>(null)
  useEffect(
    () => () => {
      if (timer.current != null) window.clearTimeout(timer.current)
    },
    [],
  )
  function show(text: string) {
    setMessage(text)
    if (timer.current != null) window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setMessage(null), ms)
  }
  const node = message ? (
    <p
      role="status"
      className="pointer-events-none fixed inset-x-3 bottom-[calc(7.5rem+env(safe-area-inset-bottom,0px))] z-[70] mx-auto max-w-md rounded-2xl bg-emerald-600 px-4 py-3 text-sm font-semibold leading-snug text-white shadow-lg shadow-emerald-700/30"
    >
      {message}
    </p>
  ) : null
  return { show, node }
}

/** RTL mobile-first bottom sheet (85dvh), sticky header, scrolling body with safe-area padding. */
function BottomSheet({
  open,
  onClose,
  label,
  header,
  children,
}: {
  open: boolean
  onClose: () => void
  label: string
  header: ReactNode
  children: ReactNode
}) {
  useEffect(() => {
    if (!open) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prev
      window.removeEventListener('keydown', onKey)
    }
  }, [open, onClose])
  if (!open) return null
  // Portaled so it always sits above the full-screen active workout (z-50) and modals.
  return createPortal(
    <div className="fixed inset-0 z-[65] flex items-end justify-center sm:items-center sm:p-4" dir="rtl">
      <button
        type="button"
        aria-label="סגור"
        className="absolute inset-0 cursor-default bg-slate-900/45 backdrop-blur-sm"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={label}
        className="relative z-10 flex h-[85dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl shadow-slate-900/20 sm:h-[80dvh] sm:rounded-3xl"
      >
        <div className="mx-auto mt-2 h-1.5 w-10 shrink-0 rounded-full bg-slate-200 sm:hidden" aria-hidden />
        <div className="shrink-0 border-b border-slate-100 px-4 pb-3 pt-2">{header}</div>
        <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-3 pb-[max(2.5rem,calc(env(safe-area-inset-bottom,0px)+1.5rem))]">
          {children}
        </div>
      </div>
    </div>,
    document.body,
  )
}

function SheetTitle({ icon, title, onClose }: { icon: ReactNode; title: string; onClose: () => void }) {
  return (
    <div className="flex items-center gap-2">
      <span className="flex size-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">{icon}</span>
      <h2 className="min-w-0 flex-1 font-display text-lg font-bold tracking-tight text-slate-900">{title}</h2>
      <button
        type="button"
        onClick={onClose}
        aria-label="סגור"
        className="flex size-10 items-center justify-center rounded-xl text-slate-500 transition hover:bg-slate-100 active:scale-95"
      >
        <X className="size-5" strokeWidth={2} />
      </button>
    </div>
  )
}

function SearchBox({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <label className="relative mt-3 block">
      <Search className="pointer-events-none absolute inset-y-0 start-3 my-auto size-4 text-slate-400" strokeWidth={2} />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="חיפוש לפי שם, שריר או ציוד…"
        enterKeyHint="search"
        className="h-11 w-full rounded-2xl border border-slate-200 bg-slate-50 pe-3 ps-9 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-indigo-300 focus:bg-white focus:ring-2 focus:ring-indigo-100"
      />
    </label>
  )
}

function GroupPills({ value, onChange }: { value: GroupFilter; onChange: (v: GroupFilter) => void }) {
  return (
    <div className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1" role="tablist" aria-label="סינון לפי קבוצה">
      {GROUP_PILLS.map((p) => {
        const active = p.id === value
        return (
          <button
            key={p.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(p.id)}
            className={[
              'h-8 shrink-0 rounded-full px-3.5 text-xs font-bold transition active:scale-95',
              active ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200',
            ].join(' ')}
          >
            {p.label}
          </button>
        )
      })}
    </div>
  )
}

type CardProps = {
  item: LibraryExercise
  tone?: 'default' | 'match'
  onSelect?: () => void
  disabled?: boolean
  badge?: string
  busy?: boolean
  expanded?: boolean
  trailing?: ReactNode
}

/** Library card: figure (RTL start), name, muscle · equipment, chips. */
export function LibraryExerciseCard({ item, tone = 'default', onSelect, disabled, badge, busy, expanded, trailing }: CardProps) {
  const effort = item.effortTag ? EFFORT_CHIP[item.effortTag] : null
  const body = (
    <>
      <ExerciseStickmanSvg name={item.name} kind={item.svgKey} size="lg" />
      <div className="min-w-0 flex-1 text-right">
        <div className="flex items-start gap-1.5">
          <p className="min-w-0 flex-1 text-sm font-bold leading-snug text-slate-900">{item.name}</p>
          {badge ? (
            <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-500">{badge}</span>
          ) : null}
          {item.custom ? (
            <span className="shrink-0 rounded-full bg-violet-50 px-2 py-0.5 text-[10px] font-bold text-violet-700 ring-1 ring-violet-100">שלי</span>
          ) : null}
        </div>
        <p className="mt-0.5 truncate text-xs text-slate-500">
          {item.muscleLabel} · {item.equipment}
        </p>
        <div className="mt-1.5 flex flex-wrap items-center gap-1">
          <Chip>
            <span dir="ltr">
              {item.defaultSets}×{item.defaultReps}
            </span>
          </Chip>
          {item.defaultRest && item.defaultRest !== '—' ? <Chip>{shortRest(item.defaultRest)}</Chip> : null}
          {item.defaultWeight ? <Chip>{item.defaultWeight}</Chip> : null}
          {effort ? <Chip className={effort.className}>{effort.label}</Chip> : null}
        </div>
        {expanded && (item.englishName || item.cue) ? (
          <div className="mt-2 space-y-1 rounded-xl bg-slate-50 px-2.5 py-2 text-[11px] leading-snug text-slate-600">
            {item.englishName ? (
              <p dir="ltr" className="text-left font-semibold text-slate-500">
                {item.englishName}
              </p>
            ) : null}
            {item.cue ? <p>{item.cue}</p> : null}
            <p className="text-slate-400">{MUSCLE_GROUP_META[item.muscleGroup].label}</p>
          </div>
        ) : null}
      </div>
      {busy ? <Check className="size-5 shrink-0 self-center text-emerald-600" strokeWidth={2.5} /> : null}
    </>
  )
  const shell = [
    'flex w-full items-start gap-3 rounded-2xl border p-3 transition',
    tone === 'match'
      ? 'border-indigo-200 bg-gradient-to-l from-indigo-50/80 to-white shadow-sm shadow-indigo-100'
      : 'border-slate-200 bg-white',
    onSelect && !disabled ? 'hover:border-indigo-300 active:scale-[0.99]' : '',
    disabled ? 'opacity-50' : '',
  ].join(' ')
  return (
    <li className="flex items-start gap-1">
      {onSelect ? (
        <button type="button" className={shell} onClick={onSelect} disabled={disabled} aria-disabled={disabled}>
          {body}
        </button>
      ) : (
        <div className={shell}>{body}</div>
      )}
      {trailing}
    </li>
  )
}

// ---------------------------------------------------------------------------
// 1-tap swap picker
// ---------------------------------------------------------------------------

type SwapSheetProps = {
  open: boolean
  onClose: () => void
  /** Name of the exercise being replaced. */
  oldName: string
  /** Names already in this workout (marked, never offered twice). */
  existingNames: string[]
  /** Called once per tap; the caller swaps in place, toasts and closes. */
  onPick: (item: LibraryExercise) => void
  /** Active workout only: swap for this session vs. save into the plan. */
  scope?: { value: SwapScope; onChange: (value: SwapScope) => void }
}

export type SwapScope = 'workout' | 'plan'

const SCOPE_OPTIONS: readonly { id: SwapScope; label: string }[] = [
  { id: 'workout', label: 'לאימון זה' },
  { id: 'plan', label: 'שמור בתוכנית' },
]

export function ExerciseSwapSheet({ open, onClose, oldName, existingNames, onPick, scope }: SwapSheetProps) {
  const library = useExerciseLibrary()
  const [query, setQuery] = useState('')
  const [group, setGroup] = useState<GroupFilter>('all')
  const [pending, setPending] = useState<string | null>(null)
  const lock = useRef(false)

  useEffect(() => {
    if (!open) return
    setQuery('')
    setGroup('all')
    setPending(null)
    lock.current = false
  }, [open, oldName])

  const existing = useMemo(() => new Set(existingNames.map(canonicalExerciseKey)), [existingNames])
  // Strict tiers: same workoutType AND muscleGroup → same workoutType → the rest.
  const tiers = useMemo(() => swapTiers(oldName, library), [oldName, library])
  const contextGroup = tiers.group ? MUSCLE_GROUP_META[tiers.group].label : null
  const isTaken = (item: LibraryExercise) => existing.has(canonicalExerciseKey(item.name))
  const search = (list: LibraryExercise[]) => list.filter((i) => matchesLibrarySearch(i, query))
  const matches = useMemo(() => search(tiers.matches), [tiers, query]) // eslint-disable-line react-hooks/exhaustive-deps
  const sameType = useMemo(() => search(tiers.sameType), [tiers, query]) // eslint-disable-line react-hooks/exhaustive-deps
  const rest = useMemo(() => search(tiers.rest).filter(byType(group)), [tiers, query, group]) // eslint-disable-line react-hooks/exhaustive-deps
  const typeLabel = tiers.group ? WORKOUT_TYPE_LABEL[MUSCLE_GROUP_META[tiers.group].workoutType] : null

  function pick(item: LibraryExercise) {
    if (lock.current || isTaken(item)) return
    lock.current = true
    setPending(item.id)
    onPick(item)
  }

  const header = (
    <>
      <SheetTitle icon={<ArrowLeftRight className="size-4.5" strokeWidth={2.2} />} title="החלפת תרגיל" onClose={onClose} />
      <p className="mt-2 flex items-center gap-1.5 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600">
        <span className="shrink-0 font-semibold text-slate-400">מחליף את:</span>
        <span className="min-w-0 truncate font-bold text-slate-900">{oldName}</span>
        {contextGroup ? <span className="shrink-0 text-slate-400">· {contextGroup}</span> : null}
      </p>
      {scope ? (
        <div className="mt-2 grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1" role="radiogroup" aria-label="היקף ההחלפה">
          {SCOPE_OPTIONS.map((o) => {
            const active = scope.value === o.id
            return (
              <button
                key={o.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => scope.onChange(o.id)}
                className={[
                  'h-9 rounded-lg text-xs font-bold transition active:scale-[0.98]',
                  active ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-500 hover:text-slate-700',
                ].join(' ')}
              >
                {o.label}
              </button>
            )
          })}
        </div>
      ) : null}
      <SearchBox value={query} onChange={setQuery} />
    </>
  )

  const card = (item: LibraryExercise, tone: 'default' | 'match') => (
    <LibraryExerciseCard
      key={item.id}
      item={item}
      tone={tone}
      onSelect={() => pick(item)}
      disabled={isTaken(item) || (pending != null && pending !== item.id)}
      badge={isTaken(item) ? 'כבר באימון' : undefined}
      busy={pending === item.id}
    />
  )

  return (
    <BottomSheet open={open} onClose={onClose} label="החלפת תרגיל" header={header}>
      {matches.length ? (
        <section aria-label="מתאימים להחלפה" className="mb-5">
          <h3 className="mb-2 flex items-center gap-1.5 text-xs font-bold text-indigo-700">
            <Sparkles className="size-3.5" strokeWidth={2.4} />
            מתאימים להחלפה · אותו שריר וסוג אימון
          </h3>
          <ul className="space-y-2">{matches.map((m) => card(m, 'match'))}</ul>
        </section>
      ) : null}
      {sameType.length ? (
        <section aria-label="תרגילים נוספים מאותו סוג אימון" className="mb-5">
          <h3 className="mb-2 text-xs font-bold text-slate-600">
            תרגילים נוספים מאותו סוג אימון{typeLabel ? ` · ${typeLabel}` : ''}
          </h3>
          <ul className="space-y-2">{sameType.map((m) => card(m, 'default'))}</ul>
        </section>
      ) : null}
      <section aria-label="כל המאגר">
        <h3 className="mb-2 text-xs font-bold text-slate-500">כל המאגר</h3>
        <GroupPills value={group} onChange={setGroup} />
        {rest.length ? (
          <ul className="mt-2 space-y-2">{rest.map((m) => card(m, 'default'))}</ul>
        ) : (
          <p className="mt-6 text-center text-sm text-slate-400">לא נמצאו תרגילים</p>
        )}
      </section>
    </BottomSheet>
  )
}

// ---------------------------------------------------------------------------
// Library browser + custom exercise form
// ---------------------------------------------------------------------------

type FormState = {
  name: string
  englishName: string
  muscleGroup: MuscleGroup
  muscleLabel: string
  equipment: LibraryEquipment
  sets: string
  reps: string
  rest: string
  weight: string
  cue: string
}

const EMPTY_FORM: FormState = {
  name: '',
  englishName: '',
  muscleGroup: 'pull_vertical',
  muscleLabel: MUSCLE_GROUP_DEFAULT_LABEL.pull_vertical,
  equipment: 'משקל גוף',
  sets: '3',
  reps: '8-10',
  rest: '2 דקות',
  weight: '',
  cue: '',
}

const inputClass =
  'h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none transition focus:border-indigo-300 focus:ring-2 focus:ring-indigo-100'

function Field({ label, children, className = '' }: { label: string; children: ReactNode; className?: string }) {
  return (
    <label className={`block space-y-1 ${className}`}>
      <span className="text-xs font-semibold text-slate-500">{label}</span>
      {children}
    </label>
  )
}

function formToInput(f: FormState): CustomExerciseInput {
  const kg = Number(f.weight.replace(/[^\d.]/g, ''))
  return {
    name: f.name.trim(),
    ...(f.englishName.trim() ? { englishName: f.englishName.trim() } : {}),
    muscleGroup: f.muscleGroup,
    muscleLabel: f.muscleLabel.trim() || MUSCLE_GROUP_DEFAULT_LABEL[f.muscleGroup],
    equipment: f.equipment,
    defaultSets: Math.min(10, Math.max(1, Math.round(Number(f.sets) || 3))),
    defaultReps: f.reps.trim() || '8-10',
    defaultRest: f.rest.trim() || '2 דקות',
    ...(f.weight.trim() ? { defaultWeight: f.weight.trim() } : {}),
    ...(f.weight.trim() && Number.isFinite(kg) && kg > 0 ? { defaultWeightKg: kg } : {}),
    ...(f.cue.trim() ? { cue: f.cue.trim() } : {}),
  }
}

function CustomExerciseForm({
  onDone,
  onCancel,
  onUseExisting,
}: {
  onDone: (name: string) => void
  onCancel: () => void
  onUseExisting: (name: string) => void
}) {
  const { saveCustomExercise } = useAppData()
  const library = useExerciseLibrary()
  const [form, setForm] = useState<FormState>(EMPTY_FORM)
  const [saving, setSaving] = useState(false)
  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => setForm((f) => ({ ...f, [key]: value }))
  const preview = form.name.trim() ? toLibraryExercise({ ...formToInput(form), id: 'preview' }) : null
  const duplicate = form.name.trim()
    ? library.some((i) => canonicalExerciseKey(i.name) === canonicalExerciseKey(form.name))
    : false

  function submit() {
    if (saving || !form.name.trim() || duplicate) return
    setSaving(true)
    saveCustomExercise(formToInput(form))
    onDone(form.name.trim())
  }

  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault()
        submit()
      }}
    >
      <Field label="שם התרגיל">
        <input className={inputClass} value={form.name} onChange={(e) => set('name', e.target.value)} placeholder="לדוגמה: מתח באחיזה ניטרלית" autoFocus />
      </Field>
      {duplicate ? <p className="text-xs font-semibold text-rose-600">התרגיל הזה כבר קיים במאגר</p> : null}
      <SimilarNameHint name={form.name} onPick={onUseExisting} />
      <Field label="שם באנגלית (רשות)">
        <input className={inputClass} dir="ltr" value={form.englishName} onChange={(e) => set('englishName', e.target.value)} placeholder="Neutral-Grip Pull-ups" />
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label="שריר וסוג אימון">
          <select
            className={inputClass}
            value={form.muscleGroup}
            onChange={(e) => {
              const muscleGroup = e.target.value as MuscleGroup
              setForm((f) => ({
                ...f,
                muscleGroup,
                muscleLabel:
                  f.muscleLabel === MUSCLE_GROUP_DEFAULT_LABEL[f.muscleGroup]
                    ? MUSCLE_GROUP_DEFAULT_LABEL[muscleGroup]
                    : f.muscleLabel,
              }))
            }}
          >
            {WORKOUT_TYPES.map((t) => (
              <optgroup key={t} label={WORKOUT_TYPE_LABEL[t]}>
                {MUSCLE_GROUPS.filter((g) => MUSCLE_GROUP_META[g].workoutType === t).map((g) => (
                  <option key={g} value={g}>
                    {MUSCLE_GROUP_META[g].label}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </Field>
        <Field label="ציוד">
          <select className={inputClass} value={form.equipment} onChange={(e) => set('equipment', e.target.value as LibraryEquipment)}>
            {LIBRARY_EQUIPMENT.map((eq) => (
              <option key={eq} value={eq}>
                {eq}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <Field label="שריר מטרה">
        <input className={inputClass} value={form.muscleLabel} onChange={(e) => set('muscleLabel', e.target.value)} />
      </Field>
      <div className="grid grid-cols-3 gap-2">
        <Field label="סטים">
          <input className={inputClass} inputMode="numeric" value={form.sets} onChange={(e) => set('sets', e.target.value.replace(/[^\d]/g, ''))} />
        </Field>
        <Field label="חזרות">
          <input className={inputClass} value={form.reps} onChange={(e) => set('reps', e.target.value)} />
        </Field>
        <Field label="מנוחה">
          <input className={inputClass} value={form.rest} onChange={(e) => set('rest', e.target.value)} />
        </Field>
      </div>
      <Field label='משקל (רשות, לדוגמה 10 ק"ג)'>
        <input className={inputClass} value={form.weight} onChange={(e) => set('weight', e.target.value)} />
      </Field>
      <Field label="דגש טכני (רשות)">
        <input className={inputClass} value={form.cue} onChange={(e) => set('cue', e.target.value)} />
      </Field>
      {preview ? (
        <div>
          <p className="mb-1.5 text-xs font-semibold text-slate-500">תצוגה מקדימה · האיור נבחר לפי השם</p>
          <ul>
            <LibraryExerciseCard item={{ ...preview, custom: true }} expanded />
          </ul>
        </div>
      ) : null}
      <div className="flex gap-2 pt-1">
        <button
          type="submit"
          disabled={saving || !form.name.trim() || duplicate}
          className="h-11 flex-1 rounded-xl bg-indigo-600 text-sm font-bold text-white shadow-sm shadow-indigo-600/30 transition hover:bg-indigo-700 active:scale-[0.98] disabled:opacity-40"
        >
          שמור במאגר
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="h-11 rounded-xl bg-slate-100 px-4 text-sm font-bold text-slate-600 transition hover:bg-slate-200"
        >
          ביטול
        </button>
      </div>
    </form>
  )
}

export function ExerciseLibrarySheet({ open, onClose, onToast }: { open: boolean; onClose: () => void; onToast: (text: string) => void }) {
  const { deleteCustomExercise } = useAppData()
  const library = useExerciseLibrary()
  const [view, setView] = useState<'browse' | 'form'>('browse')
  const [query, setQuery] = useState('')
  const [group, setGroup] = useState<GroupFilter>('all')
  const [expanded, setExpanded] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setView('browse')
    setQuery('')
    setExpanded(null)
  }, [open])

  const visible = useMemo(
    () => library.filter((i) => byType(group)(i) && matchesLibrarySearch(i, query)),
    [library, group, query],
  )
  const byMuscle = useMemo(
    () =>
      MUSCLE_GROUPS.map((g) => ({ group: g, items: visible.filter((i) => i.muscleGroup === g) })).filter(
        (g) => g.items.length,
      ),
    [visible],
  )

  const header =
    view === 'form' ? (
      <SheetTitle icon={<Plus className="size-4.5" strokeWidth={2.2} />} title="תרגיל חדש למאגר" onClose={onClose} />
    ) : (
      <>
        <SheetTitle icon={<Library className="size-4.5" strokeWidth={2.2} />} title="מאגר תרגילים" onClose={onClose} />
        <SearchBox value={query} onChange={setQuery} />
        <div className="mt-3">
          <GroupPills value={group} onChange={setGroup} />
        </div>
      </>
    )

  return (
    <BottomSheet open={open} onClose={onClose} label="מאגר תרגילים" header={header}>
      {view === 'form' ? (
        <CustomExerciseForm
          onCancel={() => setView('browse')}
          onUseExisting={(name) => {
            const item = library.find((i) => i.name === name)
            if (item) {
              setGroup('all')
              setQuery(name)
              setExpanded(item.id)
            }
            onToast(`משתמשים ב"${name}"`)
            setView('browse')
          }}
          onDone={(name) => {
            onToast(`"${name}" נוסף למאגר ✓`)
            setView('browse')
          }}
        />
      ) : (
        <>
          <button
            type="button"
            onClick={() => setView('form')}
            className="mb-4 flex h-12 w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-indigo-200 bg-indigo-50/50 text-sm font-bold text-indigo-700 transition hover:bg-indigo-50 active:scale-[0.99]"
          >
            <Plus className="size-4" strokeWidth={2.4} />
            הוסף תרגיל חדש למאגר
          </button>
          <p className="mb-3 text-[11px] text-slate-400">
            {library.length} תרגילים · ציוד ביתי בלבד (מתח ומקבילים, חגורת משקל, משקולות יד, קיר). הקש על כרטיס לפרטים.
          </p>
          {byMuscle.length ? (
            <div className="space-y-5">
              {byMuscle.map((g) => (
                <section key={g.group} aria-label={MUSCLE_GROUP_META[g.group].label}>
                  <h3 className="mb-2 text-xs font-bold text-slate-500">
                    {MUSCLE_GROUP_META[g.group].label}{' '}
                    <span className="font-semibold text-slate-400">· {g.items.length}</span>
                  </h3>
                  <ul className="space-y-2">
                    {g.items.map((item) => (
                      <LibraryExerciseCard
                        key={item.id}
                        item={item}
                        expanded={expanded === item.id}
                        onSelect={() => setExpanded(expanded === item.id ? null : item.id)}
                        trailing={
                          item.custom ? (
                            <button
                              type="button"
                              aria-label={`מחק את ${item.name} מהמאגר`}
                              title="מחק מהמאגר"
                              onClick={() => {
                                deleteCustomExercise(item.id)
                                onToast(`"${item.name}" הוסר מהמאגר`)
                              }}
                              className="flex size-11 shrink-0 items-center justify-center rounded-2xl text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                            >
                              <Trash2 className="size-4" strokeWidth={1.9} />
                            </button>
                          ) : undefined
                        }
                      />
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          ) : (
            <p className="mt-6 text-center text-sm text-slate-400">לא נמצאו תרגילים</p>
          )}
        </>
      )}
    </BottomSheet>
  )
}

/** Compact "⇄ החלף" pill for exercise rows. */
export function SwapButton({ onClick, className = '' }: { onClick: () => void; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="החלף תרגיל מהמאגר"
      title="החלף תרגיל"
      className={`inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50/70 px-3 text-xs font-bold text-indigo-700 transition hover:bg-indigo-100 active:scale-95 ${className}`}
    >
      <ArrowLeftRight className="size-3.5" strokeWidth={2.2} />
      החלף
    </button>
  )
}
