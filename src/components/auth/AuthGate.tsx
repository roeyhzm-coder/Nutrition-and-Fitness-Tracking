import type { ReactNode } from 'react'
import { Loader2 } from 'lucide-react'
import { ACCOUNT_SETUP, continueWithoutAccount, useAuth } from '../../lib/auth'
import { SignInForm } from './SignInForm'

/** Nothing of the app is mounted (and nothing is synced) before sign-in. */
export function AuthGate({ children }: { children: ReactNode }) {
  const { view, error, recovery, user } = useAuth()
  if (view === 'open') return children
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col items-center justify-center gap-4 px-6 text-center" dir="rtl">
      {view === 'loading' ? (
        <Loader2 className="size-6 animate-spin text-muted" strokeWidth={2} aria-label="טוען" />
      ) : (
        <>
          <h1 className="text-2xl font-bold">אימונים ותזונה</h1>
          <p className="text-sm text-muted">{recovery ? 'בחירת סיסמה חדשה' : 'מתחברים פעם אחת, והמכשיר נשאר מחובר.'}</p>
          {error ? (
            <p role="alert" className="text-sm text-red-600">
              {error}
            </p>
          ) : null}
          <SignInForm recovery={recovery} email={user?.email} />
          {ACCOUNT_SETUP && !recovery ? (
            <button type="button" onClick={continueWithoutAccount} className="min-h-11 px-2 text-sm text-muted underline">
              אחר כך, להיכנס בלי להתחבר
            </button>
          ) : null}
        </>
      )}
    </main>
  )
}
