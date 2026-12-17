import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, ChevronDown, CircleCheck, Pencil, Trash2, Undo2, X } from 'lucide-react'
import { useAppData } from '../../context/AppDataContext'
import { useTodayKey } from '../../hooks/useTodayKey'
import { displayDecimal, formatKg, formatPct, parsePositiveDecimal } from '../../lib/numericInput'
import type { WeightEntry } from '../../lib/types'
import { localDateKey, parseLocalDateKey } from '../../lib/types'
import { weeklyWeightChange } from '../../lib/weightAnalytics'
import { sortWeightEntriesDesc, weightEntryDateKey, weightEntryOn } from '../../lib/weightLog'
import { Button } from '../ui/button'
import { Card } from '../ui/Card'
import { NumericInput } from '../ui/NumericInput'

const RECENT_COUNT = 10
const UNDO_MS = 6000

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs text-muted">{label}</p>
      <p className="mt-1 font-display text-2xl font-extrabold tabular-nums text-text">
        <span dir="ltr">{value}</span>
        <span className="ms-1 text-sm font-semibold text-muted">ק״ג</span>
      </p>
    </div>
  )
}

function dateLabel(entry: WeightEntry) {
  return parseLocalDateKey(weightEntryDateKey(entry)).toLocaleDateString('he-IL')
}

type WeightPatch = { weightKg: number; loggedAt: string }

/** Mounted only while editing, so drafts always start from the entry. */
function WeightEditRow({
  entry,
  onCancel,
  onSave,
}: {
  entry: WeightEntry
  onCancel: () => void
  onSave: (patch: WeightPatch) => void
}) {
  const [weight, setWeight] = useState(() => displayDecimal(entry.weightKg, 2))
  const [date, setDate] = useState(() => weightEntryDateKey(entry))
  const parsed = parsePositiveDecimal(weight)

  return (
    <li className="rounded-2xl border border-blue-200 bg-blue-50/60 px-3 py-2.5">
      <form
        className="grid grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_2.75rem_2.75rem] items-end gap-1.5"
        onSubmit={(e) => {
          e.preventDefault()
          if (parsed == null || !date) return
          onSave({ weightKg: parsed, loggedAt: date })
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') onCancel()
        }}
      >
        <label className="block text-[11px] text-muted">
          תאריך
          <input
            type="date"
            value={date}
            max={localDateKey()}
            onChange={(e) => setDate(e.target.value)}
            className="mt-1 field"
            required
          />
        </label>
        <label className="block text-[11px] text-muted">
          ק״ג
          <NumericInput value={weight} onChange={setWeight} aria-label="משקל" required />
        </label>
        <button
          type="submit"
          disabled={parsed == null || !date}
          aria-label="שמור שינוי"
          className="flex size-11 items-center justify-center rounded-2xl bg-blue-600 text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Check className="size-4" strokeWidth={2.5} />
        </button>
        <button
          type="button"
          onClick={onCancel}
          aria-label="בטל עריכה"
          className="flex size-11 items-center justify-center rounded-2xl border border-slate-200 bg-white text-muted transition hover:text-text"
        >
          <X className="size-4" strokeWidth={2.5} />
        </button>
      </form>
    </li>
  )
}

function WeightRow({
  entry,
  editing,
  onEdit,
  onCancel,
  onSave,
  onDelete,
}: {
  entry: WeightEntry
  editing: boolean
  onEdit: () => void
  onCancel: () => void
  onSave: (patch: WeightPatch) => void
  onDelete: () => void
}) {
  if (editing) return <WeightEditRow entry={entry} onCancel={onCancel} onSave={onSave} />

  return (
    <li className="flex min-h-12 items-center justify-between gap-2 rounded-2xl bg-slate-50 px-3 py-2 text-sm">
      <span className="min-w-0 truncate text-muted">
        {dateLabel(entry)}
        {entry.note ? ` · ${entry.note}` : ''}
      </span>
      <span className="flex shrink-0 items-center gap-1">
        <span className="font-display font-bold tabular-nums text-text">
          {formatKg(entry.weightKg)} ק״ג
          {entry.bodyFatPct != null ? (
            <span className="ms-1 text-xs font-medium text-muted">
              · {formatPct(entry.bodyFatPct)}%
            </span>
          ) : null}
        </span>
        <button
          type="button"
          onClick={onEdit}
          aria-label={`עריכת שקילה ${dateLabel(entry)}`}
          className="flex size-9 items-center justify-center rounded-full text-muted transition hover:bg-white hover:text-blue-600"
        >
          <Pencil className="size-3.5" strokeWidth={2} />
        </button>
        <button
          type="button"
          onClick={onDelete}
          aria-label={`מחיקת שקילה ${dateLabel(entry)}`}
          className="flex size-9 items-center justify-center rounded-full text-muted transition hover:bg-rose-50 hover:text-danger"
        >
          <Trash2 className="size-3.5" strokeWidth={2} />
        </button>
      </span>
    </li>
  )
}

/** Everything about body weight: the weekly figures, today's weigh-in and the past ones. */
export function WeightCard() {
  const { weightLogs, addWeight, updateWeight, deleteWeight, restoreWeight } = useAppData()
  const today = useTodayKey()
  const { average, change } = useMemo(() => weeklyWeightChange(weightLogs, today), [weightLogs, today])
  const weights = useMemo(
    () => sortWeightEntriesDesc(weightLogs.filter((e) => e.weightKg > 0)),
    [weightLogs],
  )
  const latest = weights[0]
  const todayEntry = weightEntryOn(weightLogs, today)
  const [date, setDate] = useState(today)
  const [weight, setWeight] = useState('')
  const [saved, setSaved] = useState(false)
  const updatingToday = date === today && !!todayEntry

  const [editingId, setEditingId] = useState<string | null>(null)
  const [open, setOpen] = useState(false)
  const [showAll, setShowAll] = useState(false)
  const [undo, setUndo] = useState<WeightEntry | null>(null)
  const undoTimer = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (undoTimer.current != null) window.clearTimeout(undoTimer.current)
    }
  }, [])


  function handleDelete(entry: WeightEntry) {
    if (editingId === entry.id) setEditingId(null)
    deleteWeight(entry.id)
    setUndo(entry)
    if (undoTimer.current != null) window.clearTimeout(undoTimer.current)
    undoTimer.current = window.setTimeout(() => setUndo(null), UNDO_MS)
  }

  function handleUndo() {
    if (!undo) return
    restoreWeight(undo)
    setUndo(null)
    if (undoTimer.current != null) window.clearTimeout(undoTimer.current)
  }

  const renderRow = (entry: WeightEntry) => (
    <WeightRow
      key={entry.id}
      entry={entry}
      editing={editingId === entry.id}
      onEdit={() => setEditingId(entry.id)}
      onCancel={() => setEditingId(null)}
      onSave={(patch) => {
        updateWeight(entry.id, patch)
        setEditingId(null)
      }}
      onDelete={() => handleDelete(entry)}
    />
  )

  return (
    <Card title="משקל">
      <div className="mb-4 grid grid-cols-2 gap-3">
        <Figure label="ממוצע 7 ימים" value={average != null ? average.toFixed(2) : '—'} />
        <Figure
          label="שינוי שבועי"
          value={change != null ? `${change > 0 ? '+' : ''}${change.toFixed(2)}` : '—'}
        />
      </div>
      {todayEntry ? (
        <p
          role="status"
          className="mb-3 flex items-center gap-2 rounded-2xl border border-emerald-300 bg-emerald-50 px-3 py-2.5 text-sm font-bold text-emerald-800"
        >
          <CircleCheck className="size-5 shrink-0 text-emerald-600" strokeWidth={2.25} />
          <span>
            ✓ שקילה להיום הוזנה בהצלחה (
            <span className="tabular-nums">{formatKg(todayEntry.weightKg)}</span> ק״ג)
          </span>
        </p>
      ) : (
        <p className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-muted">
          <span className="size-1.5 rounded-full bg-slate-400" aria-hidden />
          טרם הוזנה שקילה להיום
        </p>
      )}
      <form
        className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_1fr_auto]"
        onSubmit={(e) => {
          e.preventDefault()
          const w = parsePositiveDecimal(weight)
          if (w == null) return
          if (updatingToday && todayEntry) updateWeight(todayEntry.id, { weightKg: w })
          else addWeight({ weightKg: w, loggedAt: date })
          setWeight('')
          setSaved(true)
          window.setTimeout(() => setSaved(false), 2000)
        }}
      >
        <label className="block text-xs text-muted">
          תאריך
          <input
            type="date"
            value={date}
            max={today}
            onChange={(e) => setDate(e.target.value)}
            className="mt-1 field"
            required
          />
        </label>
        <label className="block text-xs text-muted">
          {updatingToday ? 'משקל מעודכן להיום (ק״ג)' : 'משקל (ק״ג)'}
          <NumericInput
            value={weight}
            onChange={setWeight}
            placeholder={
              updatingToday && todayEntry
                ? formatKg(todayEntry.weightKg)
                : latest
                  ? formatKg(latest.weightKg)
                  : '70.00'
            }
            required
          />
        </label>
        <div className="flex items-end">
          <Button
            type="submit"
            variant={updatingToday ? 'surface' : 'accent'}
            className="w-full min-w-24 sm:w-auto"
          >
            {saved ? 'נשמר ✓' : updatingToday ? 'עדכן שקילה של היום' : 'שמור שקילה'}
          </Button>
        </div>
      </form>

      {weights.length ? (
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
          className="mt-3 flex min-h-11 w-full items-center justify-between rounded-2xl bg-slate-100 px-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-200"
        >
          שקילות אחרונות
          <ChevronDown className={`size-4 transition-transform ${open ? 'rotate-180' : ''}`} strokeWidth={2} />
        </button>
      ) : null}
      {undo ? (
        <div
          role="status"
          className="mt-3 flex items-center justify-between gap-2 rounded-2xl bg-slate-800 px-3 py-2 text-sm text-white"
        >
          <span>
            השקילה מ-{dateLabel(undo)} ({formatKg(undo.weightKg)} ק״ג) נמחקה
          </span>
          <button
            type="button"
            onClick={handleUndo}
            className="inline-flex min-h-9 items-center gap-1 rounded-xl px-2 font-semibold text-sky-300 hover:bg-white/10"
          >
            <Undo2 className="size-3.5" strokeWidth={2} />
            בטל
          </button>
        </div>
      ) : null}
      {open ? (
        <>
          <ul className="mt-2 space-y-1.5">
            {(showAll ? weights : weights.slice(0, RECENT_COUNT)).map(renderRow)}
          </ul>
          {!showAll && weights.length > RECENT_COUNT ? (
            <button
              type="button"
              onClick={() => setShowAll(true)}
              className="mt-2 min-h-11 w-full text-sm font-semibold text-blue-700"
            >
              הצג את כל {weights.length} השקילות
            </button>
          ) : null}
        </>
      ) : null}
    </Card>
  )
}
