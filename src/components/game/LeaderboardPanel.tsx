'use client'

// Reserved space for the daily leaderboard. Accounts do not exist yet, so for now this is a
// preview with a prompt to sign up. When accounts and a results database arrive, replace the
// placeholder rows below with real entries (rank, player name, clicks, and the route).
import { Lock, Trophy } from 'lucide-react'

const ROWS = [
  { w: 'w-24', clicks: 'w-6' }, { w: 'w-32', clicks: 'w-6' }, { w: 'w-20', clicks: 'w-6' },
  { w: 'w-28', clicks: 'w-6' }, { w: 'w-24', clicks: 'w-6' }, { w: 'w-16', clicks: 'w-6' },
]

export default function LeaderboardPanel() {
  return (
    <section className="relative min-h-[250px] flex-1 overflow-hidden rounded-[16px] bg-white/70 p-4 ring-1 ring-black/5" aria-label="Daily leaderboard">
      <div className="flex items-center justify-between">
        <h3 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#6f6b62]">
          <Trophy size={13} style={{ color: '#e8a020' }} />Leaderboard
        </h3>
        <span className="text-[11px] font-medium text-[#8d887e]">Today</span>
      </div>

      {/* Placeholder rows, blurred so nobody mistakes them for real players. */}
      <ul aria-hidden="true" className="mt-3 space-y-2 opacity-60 blur-[3px]">
        {ROWS.map((r, i) => (
          <li key={i} className="flex items-center gap-3 rounded-[10px] bg-[#efece4] px-3 py-2">
            <span className="w-4 text-xs font-semibold text-[#8d887e]">{i + 1}</span>
            <span className="h-6 w-6 rounded-full bg-[#d3d0ca]" />
            <span className={`h-3 rounded bg-[#d3d0ca] ${r.w}`} />
            <span className={`ml-auto h-3 rounded bg-[#c4bfb4] ${r.clicks}`} />
          </li>
        ))}
      </ul>

      <div className="absolute inset-x-0 bottom-0 top-9 flex flex-col items-center justify-center gap-2 bg-gradient-to-b from-white/10 via-white/80 to-white/95 px-6 text-center">
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#efece4] text-[#3c3931]"><Lock size={16} /></span>
        <p className="font-serif text-lg font-bold text-[#3c3931]">Join the leaderboard</p>
        <p className="max-w-[300px] text-xs leading-relaxed text-[#6f6b62]">
          Create an account to put your route on today&apos;s leaderboard, see everyone&apos;s attempts to reach the target, and keep your streak and past results.
        </p>
        <button type="button" disabled
          className="mt-1 cursor-not-allowed rounded-full bg-[#3c3931] px-5 py-2 text-sm font-semibold text-[#efece4] opacity-50"
          title="Accounts are not built yet">
          Accounts coming soon
        </button>
      </div>
    </section>
  )
}
