import type { ReactNode } from 'react'
import { Loader2 } from 'lucide-react'
import { useAuth } from '../../lib/auth'
import { GoogleSignInButton } from './GoogleSignInButton'

/** Nothing of the app is mounted (and nothing is synced) before sign-in. */
export function AuthGate({ children }: { children: ReactNode }) {
  const { view, error } = useAuth()
  if (view === 'open') return children
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col items-center justify-center gap-4 px-6 text-center" dir="rtl">
      {view === 'loading' ? (
        <Loader2 className="size-6 animate-spin text-muted" strokeWidth={2} aria-label="טוען" />
      ) : (
        <>
          <h1 className="text-2xl font-bold">אימונים ותזונה</h1>
          <p className="text-sm text-muted">מתחברים פעם אחת, והמכשיר נשאר מחובר.</p>
          <GoogleSignInButton />
          {error ? (
            <p role="alert" className="text-sm text-red-600">
              {error}
            </p>
          ) : null}
        </>
      )}
    </main>
  )
}
