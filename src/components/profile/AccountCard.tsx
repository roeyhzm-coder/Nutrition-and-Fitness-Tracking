import { useState } from 'react'
import { signOut, useAuth } from '../../lib/auth'
import { GoogleSignInButton } from '../auth/GoogleSignInButton'
import { Button } from '../ui/button'
import { Card } from '../ui/Card'

export function AccountCard() {
  const { user, needsLogin, error } = useAuth()
  const [busy, setBusy] = useState(false)
  return (
    <Card title="חשבון">
      {user ? (
        <p className="mb-3 text-sm text-muted">
          מחובר כ-<bdi dir="ltr">{user.email}</bdi>
          {needsLogin ? '. ההתחברות פגה, והסנכרון ימשיך אחרי התחברות מחדש.' : ''}
        </p>
      ) : (
        <p className="mb-3 text-sm text-muted">לא מחובר.</p>
      )}
      {!user || needsLogin ? <GoogleSignInButton /> : null}
      {user ? (
        <Button
          className="mt-2 w-full"
          variant="surface"
          disabled={busy}
          onClick={() => {
            if (!window.confirm('להתנתק במכשיר הזה? הנתונים נשארים בענן ובמכשיר.')) return
            setBusy(true)
            void signOut().finally(() => setBusy(false))
          }}
        >
          התנתקות
        </Button>
      ) : null}
      {error ? (
        <p role="alert" className="mt-2 text-sm text-red-600">
          {error}
        </p>
      ) : null}
    </Card>
  )
}
