import { useState } from 'react'
import { Check, Loader2, X } from 'lucide-react'
import { runSyncCheck, type SyncCheckResult } from '../../lib/syncCheck'
import { Button } from '../ui/button'
import { Card } from '../ui/Card'

/** Writes, reads back and deletes a test record in every cloud table. */
export function SyncCheckCard() {
  const [busy, setBusy] = useState(false)
  const [results, setResults] = useState<SyncCheckResult[]>([])
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)
  const failed = results.filter((r) => !r.ok).length

  async function run() {
    if (busy) return
    setBusy(true)
    setDone(false)
    setError('')
    setResults([])
    try {
      await runSyncCheck((result) => setResults((prev) => [...prev, result]))
      setDone(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'הבדיקה נכשלה')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card title="בדיקת סנכרון">
      <p className="mb-3 text-sm text-muted">
        כותבת רשומת בדיקה קטנה לכל טבלה בענן, קוראת אותה בחזרה ומוחקת אותה. הנתונים שלך לא משתנים.
      </p>
      <Button className="w-full" variant="accent" disabled={busy} onClick={() => void run()}>
        {busy ? 'בודק…' : 'בדיקת סנכרון'}
      </Button>
      {done ? (
        <p role="status" className={`mt-3 text-sm font-semibold ${failed ? 'text-red-700' : 'text-emerald-700'}`}>
          {failed ? `${failed} מתוך ${results.length} נכשלו` : `כל ${results.length} הבדיקות תקינות`}
        </p>
      ) : null}
      {results.length ? (
        <ul className="mt-2 divide-y divide-slate-100">
          {results.map((r) => (
            <li key={r.table} className="flex items-start gap-2 py-2 text-sm">
              {r.ok ? (
                <Check className="mt-0.5 size-4 shrink-0 text-emerald-600" strokeWidth={2.5} />
              ) : (
                <X className="mt-0.5 size-4 shrink-0 text-red-600" strokeWidth={2.5} />
              )}
              <span className="min-w-0 flex-1">
                <span className="block font-medium">{r.label}</span>
                <span className={`block text-xs ${r.ok ? 'text-muted' : 'text-red-700'}`}>{r.detail}</span>
              </span>
              <span className={`shrink-0 text-xs font-bold ${r.ok ? 'text-emerald-700' : 'text-red-700'}`}>{r.ok ? 'תקין' : 'נכשל'}</span>
            </li>
          ))}
        </ul>
      ) : null}
      {busy ? <Loader2 className="mx-auto mt-2 size-4 animate-spin text-muted" strokeWidth={2} /> : null}
      {error ? (
        <p role="alert" className="mt-3 text-sm text-red-600">
          {error}
        </p>
      ) : null}
    </Card>
  )
}
