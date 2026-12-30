'use client'

// Today's leaderboard. Players sign in, then have a username, and then see the ranking.
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Trophy } from 'lucide-react'
import { authClient, authToken } from '@/lib/auth/client'
import { fetchLeaderboard, saveUsername, type Leaderboard } from '@/lib/game-api'
import AccountDialog from './AccountDialog'

const PLACEHOLDER_ROWS = ['w-24', 'w-32', 'w-20', 'w-28', 'w-24', 'w-16']
const BUTTON = 'rounded-full bg-[#3c3931] px-5 py-2 text-sm font-semibold text-[#efece4] hover:opacity-90 disabled:opacity-60'

export default function LeaderboardPanel({ saveToAccount }: { saveToAccount: () => Promise<void> }) {
  const { data: session, isPending, error } = authClient.useSession()
  const userId = session?.user.id
  const [board, setBoard] = useState<Leaderboard | null>(null)
  const [failed, setFailed] = useState(false)
  const [signingIn, setSigningIn] = useState(false)
  const [renaming, setRenaming] = useState(false)

  const load = useCallback(async () => {
    try {
      const token = await authToken()
      let next = await fetchLeaderboard(token)
      if (next.you?.clicks === null) {
        await saveToAccount()
        next = await fetchLeaderboard(token)
      }
      if (!next.you) throw new Error('The game service did not recognise this account')
      setBoard(next)
      setFailed(false)
    } catch {
      setFailed(true)
    }
  }, [saveToAccount])

  // Waits for the account window to close, because it saves the username chosen at sign-up.
  useEffect(() => { if (userId && !signingIn) void load() }, [userId, signingIn, load])

  const joined = !!userId && !!board?.you?.name && !renaming

  return (
    <section className="relative flex min-h-[250px] flex-1 flex-col overflow-hidden rounded-[16px] bg-white/70 p-4 ring-1 ring-black/5" aria-label="Daily leaderboard">
      <div className="flex items-center justify-between">
        <h3 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#6f6b62]">
          <Trophy size={13} style={{ color: '#e8a020' }} />Leaderboard
        </h3>
        <span className="text-[11px] font-medium text-[#8d887e]">Today</span>
      </div>

      {joined && !failed ? (
        <>
          <Ranking rows={board.rows} />
          <p className="mt-auto pt-3 text-xs text-[#6f6b62]">
            Playing as <b className="text-[#3c3931]">{board.you!.name}</b>{' · '}
            <button type="button" onClick={() => setRenaming(true)} className="underline">Change username</button>
          </p>
        </>
      ) : (
        <>
          {/* Placeholder rows, blurred so nobody mistakes them for real players. */}
          <ul aria-hidden="true" className="mt-3 space-y-2 opacity-60 blur-[3px]">
            {PLACEHOLDER_ROWS.map((width, i) => (
              <li key={i} className="flex items-center gap-3 rounded-[10px] bg-[#efece4] px-3 py-2">
                <span className="w-4 text-xs font-semibold text-[#8d887e]">{i + 1}</span>
                <span className="h-6 w-6 rounded-full bg-[#d3d0ca]" />
                <span className={`h-3 rounded bg-[#d3d0ca] ${width}`} />
                <span className="ml-auto h-3 w-6 rounded bg-[#c4bfb4]" />
              </li>
            ))}
          </ul>
          <div className="absolute inset-x-0 bottom-0 top-9 flex flex-col items-center justify-center gap-2 bg-gradient-to-b from-white/10 via-white/80 to-white/95 px-6 text-center">
            {failed || error ? (
              <>
                <p className="text-sm text-[#6f6b62]">The leaderboard is not available right now.</p>
                {userId && <button type="button" onClick={() => void load()} className={BUTTON}>Try again</button>}
              </>
            ) : isPending || (userId && !board) ? (
              <p className="text-sm text-[#6f6b62]">Loading the leaderboard…</p>
            ) : userId ? (
              <UsernameForm current={board?.you?.name ?? null} onCancel={() => setRenaming(false)}
                onSaved={async () => { await load(); setRenaming(false) }} />
            ) : (
              <>
                <p className="font-serif text-xl font-bold text-[#3c3931]">Join the leaderboard</p>
                <p className="max-w-[320px] text-[13px] leading-relaxed text-[#6f6b62]">
                  Sign in to add today&apos;s score and see where you rank.
                </p>
                <button type="button" onClick={() => setSigningIn(true)} className={`mt-1 ${BUTTON}`}>Sign up or sign in</button>
              </>
            )}
          </div>
        </>
      )}
      {signingIn && <AccountDialog onClose={() => setSigningIn(false)} />}
    </section>
  )
}

function Ranking({ rows }: { rows: Leaderboard['rows'] }) {
  return (
    <ol className="mt-3 space-y-1.5">
      {rows.map((row, i) => (
        // Solid colours: browser dark-mode tools leave dark text on a see-through row.
        <li key={row.name} aria-current={row.you || undefined}
          className={`flex items-center gap-3 rounded-[10px] px-3 py-1.5 text-sm ${row.you ? 'bg-[#fbe6bd] text-[#3c3931] ring-1 ring-[#e8a020]' : 'bg-[#efece4] text-[#3c3931]'} ${i === 10 ? '!mt-4' : ''}`}>
          <span className="min-w-5 text-xs font-semibold tabular-nums text-[#5a564d]"><span className="sr-only">Rank </span>{row.rank}</span>
          <span className="min-w-0 truncate font-medium">{row.name}</span>
          {row.you && <span className="text-[10px] font-bold uppercase text-[#7a4f0a]">You</span>}
          <span className="ml-auto whitespace-nowrap tabular-nums"><b>{row.clicks}</b> <span className="text-xs text-[#5a564d]">{row.clicks === 1 ? 'click' : 'clicks'}</span></span>
        </li>
      ))}
    </ol>
  )
}

function UsernameForm({ current, onSaved, onCancel }: { current: string | null; onSaved: () => Promise<void>; onCancel: () => void }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const name = new FormData(e.currentTarget).get('name') as string
    setBusy(true)
    setError(null)
    try {
      await saveUsername(name, await authToken())
      await onSaved()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save that username. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  // The game board treats Backspace as "go back one artwork".
  return (
    <form onSubmit={submit} onKeyDown={(e) => { if (e.key === 'Backspace') e.stopPropagation() }} className="flex w-full max-w-[280px] flex-col gap-2">
      <label htmlFor="username" className="font-serif text-xl font-bold">{current ? 'Change your username' : 'Choose a username'}</label>
      <p id="username-hint" className="text-[13px] leading-relaxed text-[#6f6b62]">Everyone sees it on the leaderboard. Your email stays private.</p>
      <input id="username" name="name" type="text" autoCapitalize="none" spellCheck={false} required minLength={3} maxLength={20} autoComplete="off" defaultValue={current ?? ''}
        aria-describedby="username-hint"
        className="w-full rounded-[12px] border border-[#3c3931]/20 bg-white px-3 py-2 text-base outline-none focus:border-[#3c3931] sm:text-sm" />
      {error && <p role="alert" className="text-xs text-red-800">{error}</p>}
      <button type="submit" disabled={busy} className={BUTTON}>{busy ? 'Please wait' : current ? 'Save username' : 'Join the leaderboard'}</button>
      {current && <button type="button" onClick={onCancel} disabled={busy} className="text-xs text-[#6f6b62] underline">Cancel</button>}
    </form>
  )
}
