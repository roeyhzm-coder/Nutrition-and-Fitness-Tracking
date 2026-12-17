import { useState } from 'react'
import { ACCOUNT_SETUP, MIN_PASSWORD_LENGTH, saveNewPassword, sendPasswordReset, signIn, signUp } from '../../lib/auth'
import { Button } from '../ui/button'

type Mode = 'signin' | 'signup' | 'forgot' | 'new-password'

const SUBMIT: Record<Mode, string> = {
  signin: 'התחברות',
  signup: 'יצירת חשבון',
  forgot: 'שליחת קישור לאיפוס',
  'new-password': 'שמירת הסיסמה',
}

function ModeLink({ onClick, children }: { onClick: () => void; children: string }) {
  return (
    <button type="button" onClick={onClick} className="min-h-11 px-2 text-sm font-semibold text-blue-700">
      {children}
    </button>
  )
}

/** Email and password: sign in, create the account, or reset a forgotten password. */
export function SignInForm({
  recovery = false,
  email: initialEmail = '',
  onSignedIn,
}: {
  recovery?: boolean
  email?: string
  onSignedIn?: () => void
}) {
  const [picked, setMode] = useState<Mode>('signin')
  const mode: Mode = recovery ? 'new-password' : picked
  const [email, setEmail] = useState(initialEmail)
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  function go(next: Mode) {
    setMode(next)
    setError(null)
    setNotice(null)
  }

  async function submit() {
    if (busy) return
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      if (mode === 'forgot') {
        const res = await sendPasswordReset(email)
        if (res.error) setError(res.error)
        else setNotice('אם יש חשבון עם המייל הזה, נשלח אליו קישור. פתח אותו ובחר סיסמה חדשה.')
      } else if (mode === 'signup') {
        const res = await signUp(email, password)
        if (res.error) setError(res.error)
        else if (res.confirm) {
          setMode('signin')
          setNotice('נשלח אליך מייל. לחץ על הקישור שבו, חזור לכאן והתחבר עם אותה סיסמה.')
        } else onSignedIn?.()
      } else {
        const res = mode === 'signin' ? await signIn(email, password) : await saveNewPassword(password)
        if (res.error) setError(res.error)
        else onSignedIn?.()
      }
    } finally {
      setBusy(false)
    }
  }

  const choosing = mode === 'signup' || mode === 'new-password'
  return (
    <form
      className="w-full space-y-3 text-right"
      onSubmit={(e) => {
        e.preventDefault()
        void submit()
      }}
    >
      {mode === 'new-password' ? null : (
        <label className="block text-xs text-muted">
          מייל
          <input
            type="email"
            name="email"
            dir="ltr"
            autoComplete="username"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mt-1 field"
            required
          />
        </label>
      )}
      {mode === 'forgot' ? null : (
        <label className="block text-xs text-muted">
          {choosing ? `סיסמה חדשה (לפחות ${MIN_PASSWORD_LENGTH} תווים)` : 'סיסמה'}
          <input
            type="password"
            name="password"
            dir="ltr"
            autoComplete={choosing ? 'new-password' : 'current-password'}
            minLength={choosing ? MIN_PASSWORD_LENGTH : undefined}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="mt-1 field"
            required
          />
        </label>
      )}
      <Button type="submit" className="w-full" variant="accent" disabled={busy}>
        {busy ? 'רגע…' : SUBMIT[mode]}
      </Button>
      {error ? (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      ) : null}
      {notice ? (
        <p role="status" className="text-sm text-emerald-700">
          {notice}
        </p>
      ) : null}
      {mode === 'new-password' ? null : (
        <div className="flex flex-wrap justify-between gap-x-2">
          {mode === 'signin' ? (
            <>
              <ModeLink onClick={() => go('forgot')}>שכחתי סיסמה</ModeLink>
              {ACCOUNT_SETUP ? <ModeLink onClick={() => go('signup')}>יצירת חשבון</ModeLink> : null}
            </>
          ) : (
            <ModeLink onClick={() => go('signin')}>חזרה להתחברות</ModeLink>
          )}
        </div>
      )}
    </form>
  )
}
