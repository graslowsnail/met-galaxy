'use client'

// The player's final route drawn like a treasure map: each artwork is a stop, joined by a
// winding dashed red trail, ending with an X on the target. It measures the space it is given
// and sizes the stops to fit, so there is never a scrollbar, however long the route.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Compass, Flag } from 'lucide-react'
import { artworkLabel } from '@/lib/share'
import type { GameTile } from '@/lib/game-api'

const TRAIL = '#c0392b'
const PAD = 22
const TOP = 40 // room for the "Your route" title

const label = (t: GameTile) => artworkLabel(t as never)

type Point = { x: number; y: number }

// Picks the number of columns that lets the stops be as large as possible.
function bestColumns(n: number, w: number, h: number) {
  let best = { cols: 1, size: 0 }
  for (let cols = 1; cols <= n; cols++) {
    const rows = Math.ceil(n / cols)
    const size = Math.min((w - PAD * 2) / cols, (h - PAD - TOP) / rows)
    if (size > best.size + 0.5) best = { cols, size }
  }
  return best.cols
}

// A smooth curve through the points (Catmull-Rom turned into cubic Béziers).
function trail(points: Point[]) {
  if (points.length < 2) return ''
  let d = `M ${points[0]!.x} ${points[0]!.y}`
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i - 1] ?? points[i]!, p1 = points[i]!, p2 = points[i + 1]!, p3 = points[i + 2] ?? p2
    const c1 = { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 }
    const c2 = { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 }
    d += ` C ${c1.x} ${c1.y}, ${c2.x} ${c2.y}, ${p2.x} ${p2.y}`
  }
  return d
}

export default function RouteMap({ route, className = '' }: { route: GameTile[]; className?: string }) {
  const box = useRef<HTMLDivElement>(null)
  const [dims, setDims] = useState({ w: 0, h: 0 })

  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const measure = () => setDims({ w: el.clientWidth, h: el.clientHeight })
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const [shown, setShown] = useState(false)
  useEffect(() => { const id = requestAnimationFrame(() => setShown(true)); return () => cancelAnimationFrame(id) }, [])

  const map = useMemo(() => {
    const n = route.length
    if (!dims.w || !dims.h || n === 0) return null
    const cols = bestColumns(n, dims.w, dims.h)
    const rows = Math.ceil(n / cols)
    const cellW = (dims.w - PAD * 2) / cols, cellH = (dims.h - PAD - TOP) / rows
    const size = Math.max(28, Math.min(88, Math.min(cellW, cellH) * 0.74))
    // Stops snake back and forth, with a gentle wobble so the trail looks hand-drawn.
    const points: Point[] = route.map((_, i) => {
      const row = Math.floor(i / cols)
      const inRow = i % cols
      const col = row % 2 === 0 ? inRow : cols - 1 - inRow
      const wobbleX = Math.cos(i * 2.3) * Math.min(cellW * 0.08, 8)
      const wobbleY = Math.sin(i * 1.7) * Math.min(cellH * 0.12, 14)
      return { x: PAD + cellW * (col + 0.5) + wobbleX, y: TOP + cellH * (row + 0.5) + wobbleY }
    })
    return { points, size, d: trail(points) }
  }, [route, dims])

  return (
    <div ref={box} className={`relative overflow-hidden rounded-[16px] bg-[#f3efe3] ring-1 ring-[#d8d0bb] ${className}`}
      role="img" aria-label={`Your route: ${route.map(label).join(', then ')}`}>
      <style>{`
        @keyframes route-stop { from { opacity: 0; transform: translate(-50%, -50%) scale(.6) } to { opacity: 1; transform: translate(-50%, -50%) scale(1) } }
        @keyframes route-draw { from { opacity: 0 } to { opacity: 1 } }
        .route-stop { animation: route-stop 380ms cubic-bezier(.34,1.56,.64,1) both }
        .route-trail { animation: route-draw 700ms ease-out both }
        @media (prefers-reduced-motion: reduce) { .route-stop, .route-trail { animation: none } }
      `}</style>
      {/* an inked border and a compass, to feel like a map */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-[6px] rounded-[11px] border border-dashed border-[#cfc5aa]" />
      <Compass aria-hidden="true" size={26} strokeWidth={1.5} className="absolute right-3 top-3 text-[#b5a98a]" />
      <p className="absolute left-4 top-3 font-serif text-[13px] font-bold uppercase tracking-[0.18em] text-[#8a7d5c]">Your route</p>

      {map && shown && (
        <>
          <svg className="absolute inset-0" width={dims.w} height={dims.h} aria-hidden="true">
            <path d={map.d} fill="none" stroke={TRAIL} strokeWidth={Math.max(2.5, map.size * 0.06)} strokeDasharray={`${map.size * 0.16} ${map.size * 0.14}`}
              strokeLinecap="round" strokeLinejoin="round" opacity="0.9" className="route-trail" />
          </svg>
          {route.map((t, i) => {
            const p = map.points[i]!
            const last = i === route.length - 1
            return (
              <div key={t.id} className="route-stop absolute" style={{ left: p.x, top: p.y, width: map.size, height: map.size, animationDelay: `${Math.min(i * 70, 1400)}ms` }}>
                <div className="h-full w-full overflow-hidden rounded-[14%] bg-[#d3d0ca] shadow-[0_3px_8px_rgba(60,57,49,0.35)]"
                  title={label(t)}
                  style={{ border: `${Math.max(2, map.size * 0.05)}px solid ${last ? '#e8a020' : '#fffdf6'}` }}>
                  {t.img && <img src={t.img} alt="" className="h-full w-full object-cover" />}
                </div>
                {i === 0 && (
                  <span className="absolute -left-1 -top-2.5 flex items-center gap-0.5 rounded-full bg-[#3c3931] px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-[#efece4]">
                    <Flag size={9} />Start
                  </span>
                )}
                {last && (
                  <svg viewBox="0 0 24 24" width={map.size * 0.62} height={map.size * 0.62} className="absolute -right-[22%] -top-[22%] drop-shadow-sm" aria-hidden="true">
                    <path d="M4 4 L20 20 M20 4 L4 20" stroke={TRAIL} strokeWidth="5" strokeLinecap="round" />
                  </svg>
                )}
                {!last && i > 0 && (
                  <span className="absolute -bottom-1.5 -right-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#fffdf6] px-1 text-[9px] font-bold text-[#8a7d5c] shadow ring-1 ring-[#d8d0bb]">{i}</span>
                )}
              </div>
            )
          })}
        </>
      )}
    </div>
  )
}
