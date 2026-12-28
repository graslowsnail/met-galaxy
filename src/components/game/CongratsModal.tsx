'use client'

// Shown when the target is reached. Left: the result and the route. Right: where the score
// lands among everyone's, and the (not yet live) leaderboard.
import { useEffect, useRef, useState } from 'react'
import { Flame } from 'lucide-react'
import { artworkLabel } from '@/lib/share'
import type { GameCard, GameTile, Stats } from '@/lib/game-api'
import ScoreDistribution from './ScoreDistribution'
import LeaderboardPanel from './LeaderboardPanel'
import RouteMap from './RouteMap'

const label = (c: GameTile | GameCard) => artworkLabel(c as never)
const AMBER = '#e8a020'

// The puzzle changes at 00:00 UTC (the reset time is still undecided).
function useCountdown() {
  const [left, setLeft] = useState('')
  useEffect(() => {
    const tick = () => {
      const now = new Date()
      const next = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1)
      const s = Math.max(0, Math.floor((next - now.getTime()) / 1000))
      const p = (n: number) => String(n).padStart(2, '0')
      setLeft(`${p(Math.floor(s / 3600))}:${p(Math.floor((s % 3600) / 60))}:${p(s % 60)}`)
    }
    tick()
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [])
  return left
}

// A light, one-off burst. Positions are fixed so server and client markup agree.
const CONFETTI = Array.from({ length: 26 }, (_, i) => ({
  left: (i * 37) % 100, delay: (i % 9) * 0.12, dur: 2.6 + (i % 5) * 0.45,
  size: 6 + (i % 4) * 3, color: ['#e8a020', '#d4a11a', '#3c3931', '#b3ada2', '#ffffff'][i % 5]!,
}))

export default function CongratsModal({ start, target, route, clicks, par, overPar, number, streak, stats, shareStatus, onShare, onClose }: {
  start: GameCard; target: GameCard; route: GameTile[]
  clicks: number; par: number | null; overPar: number | null; number: number
  streak: number | null; stats: Stats | null
  shareStatus: 'idle' | 'copied'; onShare: () => void; onClose: () => void
}) {
  const next = useCountdown()
  const primary = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    primary.current?.focus()
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const jumps = clicks - (route.length - 1)
  const needed = stats ? Math.max(0, stats.parUnlockAt - stats.players) : null
  const parLine = par !== null && overPar !== null
    ? `Par is ${par}, the average of everyone who has played. ${overPar === 0 ? 'You hit it exactly.' : overPar < 0 ? `You beat it by ${-overPar}.` : `You were ${overPar} over.`}`
    : stats
      ? `Par appears once ${stats.parUnlockAt} players have finished today's puzzle. ${stats.players.toLocaleString()} so far${needed ? `, ${needed.toLocaleString()} to go` : ''}.`
      : null

  return (
    <div className="fixed inset-0 z-[1100] flex items-center justify-center overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden bg-[#efece4]/70 p-3 backdrop-blur-[10px] sm:p-4" role="dialog" aria-modal="true" aria-labelledby="congrats-title">
      <style>{`
        @keyframes congrats-pop { from { opacity: 0; transform: translateY(14px) scale(.96) } to { opacity: 1; transform: none } }
        @keyframes congrats-fall { from { transform: translateY(-12vh) rotate(0deg); opacity: 1 } to { transform: translateY(105vh) rotate(540deg); opacity: .9 } }
        .congrats-card { animation: congrats-pop 360ms cubic-bezier(.22,1,.36,1) both }
        .congrats-bit { animation: congrats-fall linear both }
        @media (prefers-reduced-motion: reduce) { .congrats-card { animation: none } .congrats-bit { display: none } }
      `}</style>
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
        {CONFETTI.map((c, i) => (
          <span key={i} className="congrats-bit absolute top-0 block rounded-[2px]"
            style={{ left: `${c.left}%`, width: c.size, height: c.size * 0.45, backgroundColor: c.color, animationDelay: `${c.delay}s`, animationDuration: `${c.dur}s` }} />
        ))}
      </div>

      <div className="congrats-card relative my-auto w-full max-w-[1020px] rounded-[22px] border border-white/60 bg-white/90 p-5 text-[#3c3931] shadow-[0_18px_45px_-22px_rgba(15,21,36,.5)] sm:p-8">
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-8">
          {/* Left: the result */}
          <div className="flex min-w-0 flex-col items-center justify-center text-center">
            <p className="text-xs font-semibold uppercase tracking-wide" style={{ color: '#a06d16' }}>Daily #{number}</p>
            <h2 id="congrats-title" className="mt-1 font-serif text-3xl font-bold sm:text-4xl">Congratulations!</h2>

            <p className="mt-4 text-[15px] leading-relaxed text-[#4d5666]">
              You got from <b className="text-[#3c3931]">{label(start)}</b> to <b className="text-[#3c3931]">{label(target)}</b> in
            </p>
            <p className="mt-1 font-serif text-6xl font-bold leading-none">
              {clicks}<span className="ml-2 text-xl font-semibold text-[#8d887e]">{clicks === 1 ? 'click' : 'clicks'}</span>
            </p>
            <p className="mx-auto mt-3 max-w-[420px] text-sm text-[#6f6b62]">
              {parLine}
              {jumps > 0 && <> Includes {jumps} {jumps === 1 ? 'jump' : 'jumps'} back.</>}
            </p>

            <RouteMap route={route} className="mt-5 min-h-[260px] w-full flex-1" />

            <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-center">
              <button ref={primary} type="button" onClick={onShare}
                className="rounded-full bg-[#3c3931] px-6 py-2.5 text-sm font-semibold text-[#efece4] hover:opacity-90">
                {shareStatus === 'copied' ? 'Result copied' : 'Share your result'}
              </button>
              <button type="button" onClick={onClose}
                className="rounded-full border border-[#3c3931]/20 px-6 py-2.5 text-sm font-semibold hover:bg-[#efece4]">
                Look at the board
              </button>
            </div>

            <div className="flex items-center justify-center gap-4 pt-5 text-xs text-[#8d887e]">
              {streak !== null && <span className="flex items-center gap-1"><Flame size={14} style={{ color: AMBER }} />{streak} day streak</span>}
              <span>Next puzzle in <b className="font-semibold tabular-nums text-[#3c3931]">{next}</b></span>
            </div>
          </div>

          {/* Right: everyone else */}
          <div className="flex min-w-0 flex-col gap-4">
            <ScoreDistribution stats={stats} yourClicks={clicks} />
            <LeaderboardPanel />
          </div>
        </div>
      </div>
    </div>
  )
}
