import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Check, CloudOff, Loader2, RefreshCw, WifiOff } from 'lucide-react'
import { useAuth } from '../../lib/auth'
import { useAppData } from '../../context/AppDataContext'

function useOnline() {
  const [online, setOnline] = useState(() => navigator.onLine)
  useEffect(() => {
    const update = () => setOnline(navigator.onLine)
    window.addEventListener('online', update)
    window.addEventListener('offline', update)
    return () => {
      window.removeEventListener('online', update)
      window.removeEventListener('offline', update)
    }
  }, [])
  return online
}

function timeOf(iso: string): string {
  const at = new Date(iso)
  const time = at.toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' })
  return at.toDateString() === new Date().toDateString()
    ? `היום ${time}`
    : `${at.toLocaleDateString('he-IL', { day: 'numeric', month: 'numeric' })} ${time}`
}

/**
 * Cloud state in plain words. `onlyProblems` renders nothing while all is well,
 * so the same bar can sit above every page.
 */
export function SyncStatusBar({ onlyProblems = false }: { onlyProblems?: boolean }) {
  const { syncNow, stateSyncStatus, lastSyncOkAt, syncError } = useAppData()
  const { needsLogin } = useAuth()
  const online = useOnline()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const syncing = busy || stateSyncStatus === 'syncing'
  const problem = !online || needsLogin || stateSyncStatus === 'error'
  if (onlyProblems && !problem) return null

  const [Icon, text, tone] = !online
    ? ([WifiOff, 'אין חיבור. הכול נשמר במכשיר ויעלה לענן כשהחיבור יחזור.', 'bg-slate-800 text-white'] as const)
    : needsLogin
      ? ([CloudOff, 'צריך להתחבר מחדש כדי לסנכרן. הנתונים שמורים במכשיר.', 'bg-red-50 text-red-800'] as const)
    : stateSyncStatus === 'error'
      ? ([CloudOff, 'הסנכרון לענן נכשל. הנתונים שמורים במכשיר.', 'bg-red-50 text-red-800'] as const)
      : syncing
        ? ([Loader2, 'שומר בענן…', 'bg-slate-100 text-slate-700'] as const)
        : stateSyncStatus === 'synced'
          ? ([Check, 'הכול שמור בענן', 'bg-emerald-50 text-emerald-800'] as const)
          : ([CloudOff, 'עוד לא סונכרן בכניסה הזו', 'bg-slate-100 text-slate-700'] as const)

  return (
    <div role="status" className={`flex items-center gap-2 px-4 py-1.5 text-xs font-medium ${tone} ${onlyProblems ? '' : 'rounded-2xl'}`}>
      <Icon className={`size-3.5 shrink-0 ${syncing && Icon === Loader2 ? 'animate-spin' : ''}`} strokeWidth={2} />
      <span className="min-w-0 flex-1">
        {text}
        {stateSyncStatus === 'error' && syncError ? <span className="block font-normal">סיבה: {syncError}</span> : null}
        <span className="block font-normal opacity-80">
          סנכרון מוצלח אחרון: {lastSyncOkAt ? timeOf(lastSyncOkAt) : 'עוד לא היה'}
        </span>
      </span>
      <button
        type="button"
        disabled={syncing || !online}
        onClick={() => {
          if (needsLogin) return void navigate('/profile#account')
          setBusy(true)
          void syncNow().finally(() => setBusy(false))
        }}
        className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-full px-2.5 font-semibold underline-offset-2 hover:underline disabled:opacity-50"
      >
        <RefreshCw className="size-3" strokeWidth={2} />
        {needsLogin ? 'התחבר' : stateSyncStatus === 'error' ? 'נסה שוב' : 'סנכרן'}
      </button>
    </div>
  )
}
