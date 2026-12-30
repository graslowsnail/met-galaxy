'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import { authClient, authToken } from '@/lib/auth/client'
import { checkUsername, saveUsername } from '@/lib/game-api'

const FIELD = 'mt-1 w-full rounded-[12px] border border-[#3c3931]/20 bg-white px-3 py-2 text-sm text-[#3c3931] outline-none focus:border-[#3c3931]'
const LINK = 'underline disabled:opacity-60'
const FALLBACK_ERROR = 'Something went wrong. Please try again.'

type Step = 'sign-up' | 'sign-in' | 'verify' | 'forgot' | 'reset'

const COPY: Record<Step, { title: string; submit: string }> = {
  'sign-up': { title: 'Create an account', submit: 'Create an account' },
  'sign-in': { title: 'Sign in', submit: 'Sign in' },
  verify: { title: 'Check your email', submit: 'Confirm email' },
  forgot: { title: 'Reset your password', submit: 'Email me a code' },
  reset: { title: 'Choose a new password', submit: 'Save and sign in' },
}

export default function AccountDialog({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [step, setStep] = useState<Step>('sign-up')
  const [email, setEmail] = useState('')
  const [username, setUsername] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  useEffect(() => { dialog.current?.showModal() }, [])

  const go = (next: Step, message: string | null = null) => {
    setStep(next)
    setError(null)
    setNotice(message)
  }

  // The SDK can report a failure either way: as a returned error or as a thrown one.
  const run = async <T,>(action: () => Promise<{ data: T | null; error: { message?: string; code?: string } | null }>) => {
    setBusy(true)
    setError(null)
    setNotice(null)
    const fail = (e: { message?: string; code?: string }) => {
      const badCode = /otp|attempts/i.test(e.message ?? '')
      setError(badCode ? 'That code is wrong or has expired. Try again or get a new one.' : e.message ?? FALLBACK_ERROR)
      return { data: null, code: e.code }
    }
    try {
      const result = await action()
      return result.error ? fail(result.error) : { data: result.data, code: undefined }
    } catch (e) {
      return fail(e instanceof Error ? e : {})
    } finally {
      setBusy(false)
    }
  }

  // The username chosen at sign-up can only be saved once the player is signed in. If that fails,
  // the end screen asks for one. The name check stops it from renaming a different account.
  const finishSignIn = async (user: { name: string }) => {
    if (username && user.name === username) {
      try { await saveUsername(username, await authToken()) } catch { /* asked for on the end screen */ }
    }
    onClose()
  }

  const sendCode = (kind: 'verify' | 'reset') => run(() => kind === 'verify'
    ? authClient.emailOtp.sendVerificationOtp({ email, type: 'email-verification' })
    : authClient.emailOtp.requestPasswordReset({ email }))

  const signIn = async (password: string) => {
    const { data, code } = await run(() => authClient.signIn.email({ email, password }))
    if (data) await finishSignIn(data.user)
    if (code === 'email_not_confirmed') {
      go('verify')
      await sendCode('verify')
    }
  }

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const password = form.get('password') as string
    const otp = (form.get('code') as string | null)?.trim() ?? ''

    if (step === 'sign-up') {
      const { data } = await run(async () => {
        const { name } = await checkUsername(username)
        setUsername(name)
        return authClient.signUp.email({ name, email, password })
      })
      // No token means Neon requires a confirmed email first, and has sent the code itself.
      if (data) { if (data.token) await finishSignIn(data.user); else go('verify') }
    } else if (step === 'sign-in') {
      await signIn(password)
    } else if (step === 'verify') {
      const { data } = await run(() => authClient.emailOtp.verifyEmail({ email, otp }))
      if (data) { if (data.token) await finishSignIn(data.user); else go('sign-in', 'Email confirmed. You can sign in now.') }
    } else if (step === 'forgot') {
      const { data } = await sendCode('reset')
      if (data) go('reset')
    } else {
      const { data } = await run(() => authClient.emailOtp.resetPassword({ email, otp, password }))
      if (data) {
        go('sign-in')
        await signIn(password)
      }
    }
  }

  const resend = async (kind: 'verify' | 'reset') => {
    const { data } = await sendCode(kind)
    if (data) setNotice('New code sent. Use the latest one.')
  }

  const google = () => run(() => authClient.signIn.social({
    provider: 'google',
    callbackURL: window.location.href,
    errorCallbackURL: window.location.href,
  }))

  const { title, submit: submitText } = COPY[step]
  const hasAccountForm = step === 'sign-up' || step === 'sign-in'
  const newPassword = step === 'sign-up' || step === 'reset'

  // ph-no-capture keeps the player's email out of PostHog recordings.
  // Keys stay inside the dialog because the game board treats Backspace as "go back one artwork".
  return (
    <dialog ref={dialog} onClose={onClose} onKeyDown={(e) => e.stopPropagation()} aria-labelledby="account-title"
      className="ph-no-capture m-auto w-[calc(100%-24px)] max-w-[380px] rounded-[22px] border border-white/60 bg-white p-6 text-[#3c3931] shadow-[0_18px_45px_-22px_rgba(15,21,36,.5)] backdrop:bg-[#efece4]/70 backdrop:backdrop-blur-[10px]">
      <h2 id="account-title" className="font-serif text-2xl font-bold">{title}</h2>
      {step === 'verify' && (
        <p className="mt-2 text-sm">Enter the code we sent to <b className="break-words">{email}</b>. No email? Check your spam folder, or sign in if you already have an account.</p>
      )}
      {step === 'forgot' && <p className="mt-2 text-sm">We&apos;ll email you a code to set a new password.</p>}
      {step === 'reset' && (
        <p className="mt-2 text-sm">If <b className="break-words">{email}</b> has an account, we&apos;ve sent it a code. Check your spam folder too.</p>
      )}
      <form onSubmit={submit} className="mt-4 flex flex-col gap-3">
        {step === 'sign-up' && (
          <label className="text-xs font-semibold">Username
            <input name="username" type="text" autoComplete="nickname" autoCapitalize="none" spellCheck={false} required minLength={3} maxLength={20}
              value={username} onChange={(e) => setUsername(e.target.value)} className={FIELD} />
            <span className="mt-1 block font-normal text-[#6f6b62]">Everyone sees this on the leaderboard.</span>
          </label>
        )}
        {(hasAccountForm || step === 'forgot') && (
          <label className="text-xs font-semibold">Email
            <input name="email" type="email" autoComplete="email" required value={email}
              onChange={(e) => setEmail(e.target.value)} className={FIELD} />
          </label>
        )}
        {(step === 'verify' || step === 'reset') && (
          <label className="text-xs font-semibold">Code
            <input name="code" type="text" inputMode="numeric" autoComplete="one-time-code" required autoFocus className={FIELD} />
          </label>
        )}
        {(hasAccountForm || step === 'reset') && (
          <label className="text-xs font-semibold">{step === 'reset' ? 'New password' : 'Password'}
            <input name="password" type="password" required minLength={newPassword ? 8 : undefined}
              autoComplete={newPassword ? 'new-password' : 'current-password'} className={FIELD} />
          </label>
        )}
        {error && <p role="alert" className="text-xs text-red-800">{error}</p>}
        {notice && <p role="status" className="text-xs text-[#6f6b62]">{notice}</p>}
        <button type="submit" disabled={busy}
          className="rounded-full bg-[#3c3931] px-6 py-2.5 text-sm font-semibold text-[#efece4] hover:opacity-90 disabled:opacity-60">
          {busy ? 'Please wait' : submitText}
        </button>
      </form>
      {hasAccountForm && (
        <button type="button" onClick={google} disabled={busy}
          className="mt-2 w-full rounded-full border border-[#3c3931]/20 px-6 py-2.5 text-sm font-semibold hover:bg-[#efece4] disabled:opacity-60">
          Continue with Google
        </button>
      )}
      <div className="mt-4 flex flex-wrap justify-between gap-x-4 gap-y-2 text-xs text-[#6f6b62]">
        {step === 'sign-in' && <button type="button" onClick={() => go('forgot')} disabled={busy} className={LINK}>Forgot password?</button>}
        {(step === 'verify' || step === 'reset') && (
          <button type="button" onClick={() => resend(step)} disabled={busy} className={LINK}>Send a new code</button>
        )}
        <button type="button" onClick={() => go(step === 'sign-in' ? 'sign-up' : 'sign-in')} disabled={busy} className={LINK}>
          {step === 'sign-in' ? 'Create an account' : step === 'sign-up' ? 'I already have an account' : 'Back to sign in'}
        </button>
        <button type="button" onClick={onClose} className={LINK}>Close</button>
      </div>
    </dialog>
  )
}
