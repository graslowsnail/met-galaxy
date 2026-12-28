'use client'

// Daily puzzle page, built from the explorer's own pieces: the same Path bar
// (NavigationOverlay), the same tile look (ArtworkImage), pills and credit.
// A focal artwork sits in the middle with the target at the bottom of its card;
// its 72 nearest neighbours surround it.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { Flame, Info } from 'lucide-react'
import NavigationOverlay, { type NavigationHistoryItem } from '@/components/similarity-field/NavigationOverlay'
import { FractalWidget } from '@/components/FractalWidget'
import ArtworkImage from '@/components/grid-legacy/grid/ArtworkImage'
import { artworkLabel } from '@/lib/share'
import {
  checkRoute, fetchNode, fetchPuzzle, submitResult,
  type CheckResponse, type GameCard, type GameTile, type Move, type NodeResponse, type Puzzle, type Stats,
} from '@/lib/game-api'
import TileField, { preloadAspects, type Hole } from './TileField'
import CongratsModal from './CongratsModal'

const PILL = 'flex h-[30px] items-center justify-center gap-1.5 rounded-[12px] border border-white/40 bg-white/55 px-3 text-xs font-medium text-[#3c3931] shadow-sm backdrop-blur-[12px]'
const AMBER = '#e8a020'
const STRIP_H = 92

const label = (c: GameTile | GameCard) => artworkLabel(c as never)
// v2: the first sample stored a plain list of ids under the old key, which breaks this format.
const saveKey = (p: Puzzle) => `met-game:v2:${p.date}:${p.offset}`
const STREAK_KEY = 'met-game:streak'

// An anonymous id so each browser counts once per puzzle. Accounts will replace this.
const PLAYER_KEY = 'met-game:player'
const playerId = () => {
  const known = readJson<string>(PLAYER_KEY)
  if (known && /^[A-Za-z0-9_-]{8,64}$/.test(known)) return known
  const fresh = (globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`).replace(/[^A-Za-z0-9_-]/g, '')
  writeJson(PLAYER_KEY, fresh)
  return fresh
}

const isMove = (m: unknown): m is Move =>
  !!m && typeof m === 'object' && Number.isInteger((m as Move).id) && ((m as Move).kind === 'step' || (m as Move).kind === 'back')

const readJson = <T,>(key: string): T | null => {
  try { return JSON.parse(localStorage.getItem(key) ?? 'null') as T | null } catch { return null }
}
const writeJson = (key: string, value: unknown) => {
  try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* storage unavailable */ }
}

// A step adds to the path. A jump back cuts the path back to that artwork.
const applyMove = (stack: number[], m: Move) =>
  m.kind === 'step' ? [...stack, m.id] : stack.slice(0, Math.max(0, stack.indexOf(m.id)) + 1)

function FocalCard({ card, target, hole }: { card: GameCard; target: GameCard; hole: Hole }) {
  return (
    <div
      className="absolute z-10 flex flex-col rounded-[16px] bg-white/80 shadow-[0_10px_25px_-5px_rgb(0_0_0/0.15),0_4px_10px_-2px_rgb(0_0_0/0.1)] backdrop-blur-[10px]"
      style={{ left: hole.x, top: hole.y, width: hole.w, height: hole.h }}
    >
      <div className="relative min-h-0 flex-1 overflow-hidden rounded-t-[16px] bg-[#e9e6df]">
        {/* The small tile image is already cached, so it shows at once while the full one loads. */}
        {card.img && <img src={card.img} alt="" aria-hidden="true" className="absolute inset-0 h-full w-full object-contain p-3" />}
        {(card.full ?? card.img) && (
          <ArtworkImage key={card.id} src={(card.full ?? card.img)!} alt={label(card)} width={hole.w} height={hole.h}
            className="absolute inset-0 h-full w-full object-contain p-3" loading="eager" />
        )}
        <div className="absolute bottom-3 left-3 max-w-[calc(100%-24px)] truncate rounded-[10px] bg-white/85 px-3 py-1.5 text-xs font-medium text-[#3c3931] shadow-sm backdrop-blur-[8px]">
          {label(card)}
        </div>
      </div>

      <div className="relative flex items-center gap-3 border-t border-black/5 px-3" style={{ height: STRIP_H }}>
        <div className="group relative h-[60px] w-[60px] shrink-0">
          <div className="h-full w-full overflow-hidden rounded-[12px] border-2 bg-[#d3d0ca]" style={{ borderColor: 'rgba(212,161,26,0.72)', boxShadow: '0 0 0 3px rgba(232,160,32,0.18)' }}>
            {target.img && <img src={target.img} alt={`Target: ${label(target)}`} className="h-full w-full object-cover" />}
          </div>
          {target.img && (
            <img src={target.img} alt="" aria-hidden="true"
              className="pointer-events-none absolute bottom-[68px] left-0 z-30 hidden w-52 rounded-[14px] border border-black/10 object-cover shadow-xl group-hover:block" />
          )}
        </div>
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: '#a06d16' }}>Your target</p>
          <p className="truncate text-sm font-medium text-[#3c3931]">{label(target)}</p>
          <p className="truncate text-xs text-[#8d887e]">{[target.date, target.department].filter(Boolean).join(' · ')}</p>
        </div>
      </div>
    </div>
  )
}

export default function GameBoard() {
  const [puzzle, setPuzzle] = useState<Puzzle | null>(null)
  const [moves, setMoves] = useState<Move[]>([])
  const [shown, setShown] = useState<NodeResponse | null>(null)
  const [result, setResult] = useState<CheckResponse | null>(null)
  const [streak, setStreak] = useState<{ count: number; last: string } | null>(null)
  const [shareStatus, setShareStatus] = useState<'idle' | 'copied'>('idle')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [stats, setStats] = useState<Stats | null>(null)
  const [showCongrats, setShowCongrats] = useState(false)
  const [view, setView] = useState({ w: 1280, h: 800 })
  const tiles = useRef(new Map<number, GameTile>())
  const nodes = useRef(new Map<string, NodeResponse>())

  useEffect(() => {
    const measure = () => setView({ w: window.innerWidth, h: window.innerHeight })
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [])

  // The tiles on an artwork depend on how many clicks have been made (help grows as the round goes on).
  const load = useCallback(async (id: number, offset: number, clicks: number) => {
    const key = `${id}:${clicks}`
    const known = nodes.current.get(key)
    if (known) return known
    const n = await fetchNode(id, offset, clicks)
    nodes.current.set(key, n)
    tiles.current.set(n.card.id, n.card)
    n.neighbors.forEach((t) => tiles.current.set(t.id, t))
    return n
  }, [])

  // Images are measured before a screen is shown, so the masonry never jumps.
  const prepare = useCallback(async (id: number, offset: number, clicks: number) => {
    const n = await load(id, offset, clicks)
    await preloadAspects(n.neighbors.map((t) => t.img).filter((u): u is string => !!u))
    return n
  }, [load])

  // A failed check must never take the board away: show a notice and keep playing.
  const finish = useCallback(async (p: Puzzle, played: Move[]) => {
    let check: CheckResponse
    try {
      check = await checkRoute(played, p.offset)
    } catch {
      setNotice('Could not check your route with the game service. Reload to try again.')
      return
    }
    if (!check.valid) { setNotice(`Your route could not be verified: ${check.reason}`); return }
    setResult(check)
    if (check.solved) {
      // Record the score and fetch everyone's. If this fails the player still gets their result.
      try { setStats((await submitResult(played, p.offset, playerId())).stats) } catch { setStats(null) }
      setShowCongrats(true)
      const prev = readJson<{ count: number; last: string }>(STREAK_KEY)
      const yesterday = new Date(Date.parse(p.date) - 86_400_000).toISOString().slice(0, 10)
      const next = prev?.last === p.date ? prev
        : { count: prev?.last === yesterday ? prev.count + 1 : 1, last: p.date }
      writeJson(STREAK_KEY, next)
      setStreak(next)
    }
  }, [])

  useEffect(() => {
    const offset = Number(new URLSearchParams(window.location.search).get('n')) || 0
    ;(async () => {
      try {
        const p = await fetchPuzzle(offset)
        tiles.current.set(p.start.id, p.start)
        tiles.current.set(p.target.id, p.target)
        const raw = readJson<unknown>(saveKey(p))
        let saved: Move[] = Array.isArray(raw) && raw.every(isMove) ? raw : [] // anything unreadable starts fresh
        let stack = [p.start.id]
        let top = p.start.id
        // A saved route can be stale (the artworks or puzzles changed since). If it no longer loads, start over.
        const open = async (moves: Move[]) => {
          stack = [p.start.id]
          for (const m of moves) stack = applyMove(stack, m)
          for (const id of stack) await load(id, p.offset, moves.length) // so the Path bar has every thumbnail
          top = stack[stack.length - 1]!
          return prepare(top, p.offset, moves.length)
        }
        let first: NodeResponse
        try { first = await open(saved) } catch {
          saved = []
          writeJson(saveKey(p), [])
          first = await open([])
        }
        setShown(first)
        setPuzzle(p); setMoves(saved); setStreak(readJson(STREAK_KEY))
        if (top === p.target.id) await finish(p, saved)
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Could not reach the game service')
      }
    })()
  }, [load, prepare, finish])

  const stack = useMemo(() => {
    let s = puzzle ? [puzzle.start.id] : []
    for (const m of moves) s = applyMove(s, m)
    return s
  }, [puzzle, moves])
  const pathIds = useMemo(() => new Set(stack), [stack])
  const solved = !!(result && result.valid && result.solved)

  const go = useCallback(async (id: number, kind: Move['kind']) => {
    if (!puzzle || busy || solved) return
    setBusy(true)
    try {
      const n = await prepare(id, puzzle.offset, moves.length + 1)
      const played = [...moves, { id, kind }]
      setMoves(played); setShown(n); setShareStatus('idle'); setNotice(null)
      writeJson(saveKey(puzzle), played)
      if (id === puzzle.target.id) await finish(puzzle, played)
    } catch {
      setNotice('Could not load that artwork. Check that the game service is running and try again.')
    } finally { setBusy(false) }
  }, [puzzle, busy, solved, moves, prepare, finish])

  // Clicking a tile that is already on your path is a jump back to it.
  const pick = useCallback((t: GameTile) => { void go(t.id, pathIds.has(t.id) ? 'back' : 'step') }, [go, pathIds])
  const goBackOne = useCallback(() => { if (stack.length >= 2) void go(stack[stack.length - 2]!, 'back') }, [go, stack])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Backspace') { e.preventDefault(); goBackOne() } }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [goBackOne])

  const clicks = moves.length
  // Par is the community average and stays hidden until enough players have finished.
  const par = stats?.par ?? (result?.valid ? result.par : null) ?? puzzle?.par ?? null
  const overPar = par !== null && result?.valid ? result.clicks - par : null
  const shareText = puzzle && result?.valid && result.solved
    ? `Open Metropolitan daily #${puzzle.number}: ${result.clicks} clicks`
      + (par !== null && overPar !== null ? ` (par ${par}), ${overPar === 0 ? 'on par' : overPar < 0 ? `${-overPar} under par` : `${overPar} over par`}` : '')
      + (stats?.betterThanPct != null ? `, better than ${stats.betterThanPct}% of players` : '')
    : ''
  const share = useCallback(async () => {
    try { await navigator.clipboard.writeText(shareText); setShareStatus('copied') } catch { /* ignore */ }
  }, [shareText])

  const hole = useMemo<Hole>(() => {
    let w = Math.min(400, Math.max(280, view.w * 0.27))
    const maxH = view.h - 150
    if (w + STRIP_H > maxH) w = Math.max(220, maxH - STRIP_H)
    const h = w + STRIP_H
    return { x: Math.round((view.w - w) / 2), y: Math.max(56, Math.round((view.h - 90 - h) / 2)), w: Math.round(w), h: Math.round(h) }
  }, [view])

  const history: NavigationHistoryItem[] = stack.map((id) => {
    const t = tiles.current.get(id)
    return { id, title: t?.title ?? null, artist: t?.artist ?? null, thumbnailUrl: t?.img ?? null }
  })

  const page = 'min-h-screen bg-[#efece4] text-[#3c3931]'
  if (error) return <main className={`${page} p-8`}>Could not load the game: {error}. Is the game service running on port 8090?</main>
  if (!puzzle || !shown) return <main className={`${page} flex items-center justify-center`}><p className="text-sm text-[#8d887e]">Loading today&apos;s puzzle…</p></main>

  return (
    <main className={`${page} relative overflow-x-hidden`}>
      <div className="fixed left-3 top-3 z-50 sm:left-4 sm:top-4">
        <Link href="/" className={`${PILL} transition-colors hover:bg-white/75`} title="Back to the explorer">
          <Info size={15} /><span>Open Metropolitan</span>
        </Link>
      </div>
      <div className="pointer-events-none fixed left-1/2 top-3 z-40 hidden max-w-[50vw] -translate-x-1/2 sm:top-4 lg:block">
        <div className={`${PILL} ${notice ? 'border-red-300 !bg-red-50/90 !text-red-800' : ''}`}>
          {notice ?? 'Reach the target in as few clicks as you can · going back costs a click'}
        </div>
      </div>
      <div className="fixed right-3 top-3 z-50 flex items-center gap-2 sm:right-4 sm:top-4">
        {solved && !showCongrats && (
          <button type="button" onClick={() => setShowCongrats(true)} className={`${PILL} transition-colors hover:bg-white/75`}>Results</button>
        )}
        {streak &&<div className={PILL} title="Days in a row solved"><Flame size={15} style={{ color: AMBER }} />{streak.count}</div>}
        <div className={PILL} title={par === null ? `Daily #${puzzle.number} · par appears after ${puzzle.parUnlockAt} players have finished` : `Daily #${puzzle.number} · par is the average of all players`}>
          Clicks <b className="text-sm">{clicks}</b>
          {par !== null && <> · Par <b className="text-sm">{par}</b></>}
        </div>
      </div>

      <div className="relative" style={{ width: view.w }}>
        <TileField tiles={shown.neighbors} viewW={view.w} viewH={view.h} hole={hole}
          pathIds={pathIds} targetId={puzzle.target.id} disabled={busy || solved} onPick={pick} />
        <FocalCard card={shown.card} target={puzzle.target} hole={hole} />
      </div>

      {notice && <p className="fixed inset-x-3 top-14 z-40 rounded-[12px] border border-red-300 bg-red-50/95 px-3 py-2 text-center text-xs text-red-800 lg:hidden">{notice}</p>}

      {showCongrats && result && result.valid && result.solved && (
        <CongratsModal
          start={puzzle.start} target={puzzle.target}
          route={result.path.map((id) => tiles.current.get(id)).filter((t): t is GameTile => !!t)}
          clicks={result.clicks} par={par} overPar={overPar} number={puzzle.number}
          streak={streak?.count ?? null} stats={stats} shareStatus={shareStatus} onShare={share}
          onClose={() => setShowCongrats(false)}
        />
      )}

      <NavigationOverlay
        navigationHistory={history}
        currentFocalId={stack[stack.length - 1]!}
        onNavigateToHistoryItem={(item) => { if (typeof item.id === 'number' && item.id !== stack[stack.length - 1]) void go(item.id, 'back') }}
        onSharePath={solved ? share : undefined}
        shareStatus={shareStatus}
      />
      <FractalWidget />
    </main>
  )
}
