import { useState } from 'react'
import { signInWithGoogle } from '../../lib/auth'
import { Button } from '../ui/button'

export function GoogleSignInButton({ label = 'התחברות עם Google' }: { label?: string }) {
  const [busy, setBusy] = useState(false)
  return (
    <Button
      className="w-full"
      variant="accent"
      disabled={busy}
      onClick={() => {
        setBusy(true)
        void signInWithGoogle().finally(() => setBusy(false))
      }}
    >
      {busy ? 'מתחבר…' : label}
    </Button>
  )
}
