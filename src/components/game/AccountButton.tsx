'use client'

import { useState } from 'react'
import { LogIn, LogOut } from 'lucide-react'
import { authClient } from '@/lib/auth/client'
import AccountDialog from './AccountDialog'

export default function AccountButton({ className }: { className: string }) {
  const { data, isPending, error } = authClient.useSession()
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const [open, setOpen] = useState(false)

  // The game works without an account, so hide this when auth is unreachable or not configured.
  // An open dialog must stay mounted: the session is rechecked when a player comes back from their email.
  if (!open && (isPending || error)) return null

  const signOut = async () => {
    setBusy(true)
    setFailed(false)
    try { await authClient.signOut() } catch { setFailed(true) } finally { setBusy(false) }
  }

  const user = data?.user
  const text = failed ? 'Try again' : user ? 'Sign out' : 'Sign in'
  const Icon = user ? LogOut : LogIn

  // ph-no-capture keeps the player's email out of PostHog recordings.
  return (
    <>
      <button type="button" disabled={busy} onClick={user ? signOut : () => setOpen(true)}
        aria-label={text} title={user ? `Signed in as ${user.email}` : 'Sign in or create an account'}
        className={`${className} ph-no-capture transition-colors hover:bg-white/75 disabled:opacity-60`}>
        <Icon size={15} /><span className="hidden sm:inline">{text}</span>
      </button>
      {open && <AccountDialog onClose={() => setOpen(false)} />}
    </>
  )
}
