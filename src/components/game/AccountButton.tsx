'use client'

import { useState } from 'react'
import { LogIn, LogOut } from 'lucide-react'
import { authClient } from '@/lib/auth/client'

export default function AccountButton({ className }: { className: string }) {
  const { data, isPending, error } = authClient.useSession()
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  // The game works without an account, so hide this when auth is unreachable or not configured.
  if (isPending || error) return null

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true)
    setFailed(false)
    try { await action() } catch { setFailed(true) } finally { setBusy(false) }
  }

  const signIn = () => run(() => authClient.signIn.social({
    provider: 'google',
    callbackURL: window.location.href,
    errorCallbackURL: window.location.href,
  }))
  const signOut = () => run(() => authClient.signOut())

  const user = data?.user
  const text = failed ? 'Try again' : user ? 'Sign out' : 'Sign in'
  const Icon = user ? LogOut : LogIn

  // ph-no-capture keeps the player's email out of PostHog recordings.
  return (
    <button type="button" disabled={busy} onClick={user ? signOut : signIn}
      aria-label={text} title={user ? `Signed in as ${user.email}` : 'Sign in with Google'}
      className={`${className} ph-no-capture transition-colors hover:bg-white/75 disabled:opacity-60`}>
      <Icon size={15} /><span className="hidden sm:inline">{text}</span>
    </button>
  )
}
