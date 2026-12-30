'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import { authClient } from '@/lib/auth/client'

const FIELD = 'mt-1 w-full rounded-[12px] border border-[#3c3931]/20 bg-white px-3 py-2 text-sm text-[#3c3931] outline-none focus:border-[#3c3931]'
const FALLBACK_ERROR = 'Something went wrong. Please try again.'

export default function AccountDialog({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [mode, setMode] = useState<'sign-up' | 'sign-in'>('sign-up')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)

  useEffect(() => { dialog.current?.showModal() }, [])

  // The SDK can report a failure either way: as a returned error or as a thrown one.
  const run = async (action: () => Promise<{ error: { message?: string } | null }>) => {
    setBusy(true)
    setMessage(null)
    try {
      const { error } = await action()
      if (error) setMessage(error.message ?? FALLBACK_ERROR)
      return !error
    } catch (e) {
      setMessage(e instanceof Error && e.message ? e.message : FALLBACK_ERROR)
      return false
    } finally {
      setBusy(false)
    }
  }

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const email = form.get('email') as string
    const password = form.get('password') as string
    const ok = await run(() => mode === 'sign-up'
      ? authClient.signUp.email({ name: form.get('name') as string, email, password })
      : authClient.signIn.email({ email, password }))
    if (ok) onClose()
  }

  const google = () => run(() => authClient.signIn.social({
    provider: 'google',
    callbackURL: window.location.href,
    errorCallbackURL: window.location.href,
  }))

  const switchMode = () => {
    setMode(mode === 'sign-up' ? 'sign-in' : 'sign-up')
    setMessage(null)
  }

  const title = mode === 'sign-up' ? 'Create an account' : 'Sign in'

  // ph-no-capture keeps the player's name and email out of PostHog recordings.
  // Keys stay inside the dialog because the game board treats Backspace as "go back one artwork".
  return (
    <dialog ref={dialog} onClose={onClose} onKeyDown={(e) => e.stopPropagation()} aria-labelledby="account-title"
      className="ph-no-capture m-auto w-[calc(100%-24px)] max-w-[380px] rounded-[22px] border border-white/60 bg-white p-6 text-[#3c3931] shadow-[0_18px_45px_-22px_rgba(15,21,36,.5)] backdrop:bg-[#efece4]/70 backdrop:backdrop-blur-[10px]">
      <h2 id="account-title" className="font-serif text-2xl font-bold">{title}</h2>
      <form onSubmit={submit} className="mt-4 flex flex-col gap-3">
        {mode === 'sign-up' && (
          <label className="text-xs font-semibold">Name
            <input name="name" type="text" autoComplete="name" required className={FIELD} />
          </label>
        )}
        <label className="text-xs font-semibold">Email
          <input name="email" type="email" autoComplete="email" required className={FIELD} />
        </label>
        <label className="text-xs font-semibold">Password
          <input name="password" type="password" required minLength={mode === 'sign-up' ? 8 : undefined}
            autoComplete={mode === 'sign-up' ? 'new-password' : 'current-password'} className={FIELD} />
        </label>
        {message && <p role="alert" className="text-xs text-red-800">{message}</p>}
        <button type="submit" disabled={busy}
          className="rounded-full bg-[#3c3931] px-6 py-2.5 text-sm font-semibold text-[#efece4] hover:opacity-90 disabled:opacity-60">
          {busy ? 'Please wait' : title}
        </button>
      </form>
      <button type="button" onClick={google} disabled={busy}
        className="mt-2 w-full rounded-full border border-[#3c3931]/20 px-6 py-2.5 text-sm font-semibold hover:bg-[#efece4] disabled:opacity-60">
        Continue with Google
      </button>
      <div className="mt-4 flex justify-between text-xs text-[#6f6b62]">
        <button type="button" onClick={switchMode} disabled={busy} className="underline">
          {mode === 'sign-up' ? 'I already have an account' : 'Create an account'}
        </button>
        <button type="button" onClick={onClose} className="underline">Close</button>
      </div>
    </dialog>
  )
}
