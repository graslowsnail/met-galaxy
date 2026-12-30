'use client'

// "Vs. everyone today": how many players finished in each number of clicks, with the
// player's own score picked out. One series, so there is no legend: the heading names it.
import { useMemo, useState } from 'react'
import type { Stats } from '@/lib/game-api'

const BAR = '#9a948a' // stone, at least 3:1 against the white card
const AMBER = '#e8a020'
const MAX_BARS = 28
const PLOT_H = 112

export default function ScoreDistribution({ stats, yourClicks }: { stats: Stats | null; yourClicks: number }) {
  const [hover, setHover] = useState<number | null>(null)

  const model = useMemo(() => {
    if (!stats) return null
    const counts = new Map(Object.entries(stats.histogram).map(([k, v]) => [Number(k), v]))
    const clicks = [...counts.keys(), yourClicks]
    const lo = Math.min(...clicks)
    // At least 14 bars, so a handful of players does not make one giant bar.
    const hi = Math.min(Math.max(Math.max(...clicks), lo + 13), lo + MAX_BARS - 1)
    const bars = Array.from({ length: hi - lo + 1 }, (_, i) => {
      const value = lo + i
      const isLast = value === hi
      // The last bar gathers everyone who needed that many clicks or more.
      const count = isLast ? [...counts].filter(([c]) => c >= hi).reduce((s, [, n]) => s + n, 0) : counts.get(value) ?? 0
      return { value, count, open: isLast && Math.max(...clicks) > hi }
    })
    return { bars, lo, hi, peak: Math.max(1, ...bars.map((b) => b.count)) }
  }, [stats, yourClicks])

  const label = (v: number, open: boolean) => `${v}${open ? '+' : ''}`

  return (
    <section className="rounded-[16px] bg-white/70 p-4 ring-1 ring-black/5" aria-label="How your score compares with everyone's today">
      <div className="flex items-center justify-between">
        <h3 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#6f6b62]">Vs. everyone today</h3>
        {stats?.synthetic && (
          <span className="rounded-full bg-[#efece4] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[#8d887e]" title="These scores are made up, for previewing the screen">Demo data</span>
        )}
      </div>

      {!stats || !model ? (
        <p className="py-10 text-center text-sm text-[#8d887e]">Scores are not available right now.</p>
      ) : (
        <>
          <div className="relative mt-3" style={{ height: PLOT_H + 22 }}>
            <div className="absolute inset-x-0 flex items-end gap-[2px]" style={{ height: PLOT_H, top: 16 }}
              role="img" aria-label={`Scores range from ${model.lo} to ${model.hi} clicks. You finished in ${yourClicks}. ${stats.players} players so far.`}>
              {model.bars.map((b, i) => {
                const mine = b.value === yourClicks || (b.open && yourClicks >= b.value)
                const h = b.count === 0 ? 2 : Math.max(4, Math.round((b.count / model.peak) * PLOT_H))
                return (
                  <div key={b.value} className="relative flex h-full min-w-0 flex-1 items-end" onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
                    <button type="button" tabIndex={0} aria-label={`${label(b.value, b.open)} clicks: ${b.count} players${mine ? ' (you)' : ''}`}
                      onFocus={() => setHover(i)} onBlur={() => setHover(null)}
                      className="w-full rounded-t-[4px] rounded-b-none outline-none focus-visible:ring-2 focus-visible:ring-[#3c3931]"
                      style={{
                        height: h, backgroundColor: mine ? AMBER : BAR, opacity: hover === null || hover === i || mine ? 1 : 0.6,
                        boxShadow: mine ? '0 0 10px rgba(232,160,32,0.55)' : undefined,
                      }} />
                    {mine && <span className="pointer-events-none absolute -top-4 left-1/2 -translate-x-1/2 text-[10px] font-bold uppercase text-[#a06d16]">You</span>}
                    {hover === i && (
                      <div className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 -translate-x-1/2 whitespace-nowrap rounded-[8px] bg-[#3c3931] px-2 py-1 text-[11px] font-medium text-[#efece4] shadow-lg">
                        {label(b.value, b.open)} clicks · {b.count} {b.count === 1 ? 'player' : 'players'}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
            <div className="absolute inset-x-0 border-t border-[#d3d0ca]" style={{ top: 16 + PLOT_H }} />
            <div className="absolute inset-x-0 flex justify-between text-[11px] tabular-nums text-[#8d887e]" style={{ top: 16 + PLOT_H + 4 }}>
              <span>{model.lo}</span>
              <span>{label(model.hi, model.bars[model.bars.length - 1]!.open)} clicks</span>
            </div>
          </div>

          <p className="mt-2 text-[13px] font-semibold uppercase tracking-wide text-[#3c3931]">
            {stats.betterThanPct !== null ? (
              <>Better than <span style={{ color: '#a06d16' }}>{stats.betterThanPct}%</span> of today&apos;s {stats.players.toLocaleString()} players</>
            ) : stats.players <= 1 ? (
              <>You are the first to finish today</>
            ) : (
              <>{stats.players.toLocaleString()} players finished today</>
            )}
          </p>
          {stats.average !== null && stats.players > 1 && (
            <p className="mt-0.5 text-xs text-[#8d887e]">Average: {stats.average} clicks</p>
          )}

          {/* The same numbers as a table, for screen readers. */}
          <table className="sr-only">
            <caption>Players by number of clicks</caption>
            <thead><tr><th>Clicks</th><th>Players</th></tr></thead>
            <tbody>{model.bars.map((b) => <tr key={b.value}><td>{label(b.value, b.open)}</td><td>{b.count}</td></tr>)}</tbody>
          </table>
        </>
      )}
    </section>
  )
}
