'use client'

// Daily puzzle page, built from the explorer's own pieces: the same Path bar
// (NavigationOverlay), the same endless grid (GameField), pills and credit.
// The target sits in the middle, surrounded by the tiles for the artwork you are on.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { CircleHelp, Flame, Info } from 'lucide-react'
import NavigationOverlay, { NavigationThumbnail, type NavigationHistoryItem } from '@/components/similarity-field/NavigationOverlay'
import { FractalWidget } from '@/components/FractalWidget'
import ArtworkImage from '@/components/grid-legacy/grid/ArtworkImage'
import { authToken } from '@/lib/auth/client'
import { artworkLabel } from '@/lib/share'
import {
  START, checkRoute, fetchNode, fetchPuzzle, submitResult,
  type CheckResponse, type GameCard, type GameTile, type Move, type NodeResponse, type Puzzle, type Stats,
} from '@/lib/game-api'
import GameField from './GameField'
import CongratsModal from './CongratsModal'
import ArtworkPreview from './ArtworkPreview'
import AccountButton from './AccountButton'
import HowToPlay from './HowToPlay'

const PILL = 'flex h-[30px] items-center justify-center gap-1.5 rounded-[12px] border border-white/40 bg-white/55 px-3 text-xs font-medium text-[#3c3931] shadow-sm backdrop-blur-[12px]'
const AMBER = '#e8a020'

const label = (c: GameTile | GameCard) => artworkLabel(c as never)
// The version goes up when saved routes stop replaying, so they start fresh. v4: no starting artwork.
const saveKey = (p: Puzzle) => `met-game:v4:${p.date}:${p.offset}`
const STREAK_KEY = 'met-game:streak'
const HELP_KEY = 'met-game:help-seen'

// An anonymous id so each guest counts once per puzzle. Signing in moves that score to the account.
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

// The game saves something under this prefix as soon as anyone plays or closes the instructions.
const isFirstVisit = () => {
  try { return !Object.keys(localStorage).some((key) => key.startsWith('met-game:')) } catch { return true }
}

/** An artwork on the path. Its tiles depend on `at`, the clicks it took to get there, so going back shows the page you left. */
type Stop = { id: number; at: number }

// Every round opens on the same page of random objects, which is not an artwork on the path.
// A step adds to the path. A jump back cuts the path back to that artwork (or to the first page).
const walk = (moves: Move[]) => moves.reduce<Stop[]>((path, m, i) =>
  m.kind === 'step' ? [...path, { id: m.id, at: i + 1 }] : path.slice(0, Math.max(0, path.findIndex((s) => s.id === m.id)) + 1),
  [{ id: START, at: 0 }])

// The TARGET is the centre of the screen. The tiles around it come from the artwork you are on;
// the Path bar shows where you are and lets you jump back.
// It is about 428 x 523 (the mock-up), smaller where the screen is.
const CARD = { width: 428, height: 523 }
const CARD_WIDTH = `min(${CARD.width}px, 80vw, max(220px, calc((100vh - 150px) * ${CARD.width / CARD.height})))`

function FocalCard({ target }: { target: GameCard }) {
  const meta = [target.artist, target.date, target.department].filter(Boolean).join(' · ')
  return (
    <div
      className="relative flex flex-col overflow-hidden rounded-[22px] bg-white/85 shadow-[0_18px_40px_-12px_rgb(15_21_36/0.35),0_4px_10px_-2px_rgb(0_0_0/0.1)] backdrop-blur-[10px]"
      style={{ width: CARD_WIDTH, aspectRatio: `${CARD.width} / ${CARD.height}` }}
    >
      <div className="relative m-3 mb-0 min-h-0 flex-1 overflow-hidden rounded-[14px] bg-[#e1ddd3]">
        {/* The small tile image is already cached, so it shows at once while the full one loads. */}
        {target.img && <img src={target.img} alt="" aria-hidden="true" draggable={false} className="absolute inset-0 h-full w-full object-contain p-2" />}
        {(target.full ?? target.img) && (
          <ArtworkImage src={(target.full ?? target.img)!} alt={`Target: ${label(target)}`} width={CARD.width} height={CARD.height}
            className="absolute inset-0 h-full w-full object-contain p-2" loading="eager" />
        )}
        <div className="absolute left-3 top-3 rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-[0.1em] text-[#3c3931]" style={{ background: AMBER }}>
          Your target
        </div>
      </div>
      <div className="px-[22px] pb-4 pt-4">
        <p className="font-serif text-2xl font-bold leading-tight text-[#3c3931]">{target.title ?? 'Untitled'}</p>
        {meta && <p className="mt-1 line-clamp-2 text-[13px] leading-snug text-[#6f6b62]">{meta}</p>}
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
  const [showHelp, setShowHelp] = useState(false)
  const tiles = useRef(new Map<number, GameTile>())
  const nodes = useRef(new Map<string, NodeResponse>())

  const load = useCallback(async ({ id, at }: Stop, offset: number) => {
    const key = `${id}:${at}`
    const known = nodes.current.get(key)
    if (known) return known
    const n = await fetchNode(id, offset, at)
    nodes.current.set(key, n)
    if (n.card) tiles.current.set(n.card.id, n.card)
    n.neighbors.forEach((t) => tiles.current.set(t.id, t))
    return n
  }, [])

  // A failed check must never take the board away: show a notice and keep playing.
  const finish = useCallback(async (p: Puzzle, played: Move[]) => {
    let check: CheckResponse
    try {
      check = await checkRoute(played, p.offset)
    } catch {
      setNotice('Could not check your route. Reload to try again.')
      return
    }
    if (!check.valid) { setNotice(`Your route could not be verified: ${check.reason}`); return }
    setResult(check)
    if (check.solved) {
      // Record the score and fetch everyone's. If this fails the player still gets their result.
      try { setStats((await submitResult(played, p.offset, playerId(), await authToken())).stats) } catch { setStats(null) }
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
    const firstVisit = isFirstVisit()
    void (async () => {
      try {
        const p = await fetchPuzzle(offset)
        tiles.current.set(p.target.id, p.target)
        const raw = readJson<unknown>(saveKey(p))
        let saved: Move[] = Array.isArray(raw) && raw.every(isMove) ? raw : [] // anything unreadable starts fresh
        let top = START
        // A saved route can be stale (the artworks or puzzles changed since). If it no longer loads, start over.
        const open = async (moves: Move[]) => {
          const path = walk(moves)
          for (const stop of path) await load(stop, p.offset) // so the Path bar has every thumbnail
          top = path[path.length - 1]!.id
          return load(path[path.length - 1]!, p.offset)
        }
        let first: NodeResponse
        try { first = await open(saved) } catch {
          saved = []
          writeJson(saveKey(p), [])
          first = await open([])
        }
        setShown(first)
        setPuzzle(p); setMoves(saved); setStreak(readJson(STREAK_KEY))
        setShowHelp(firstVisit)
        if (top === p.target.id) await finish(p, saved)
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Could not reach the game service')
      }
    })()
  }, [load, finish])

  // For a player who signs in on the end screen, after the score was saved as a guest's.
  const saveToAccount = useCallback(async () => {
    if (puzzle) setStats((await submitResult(moves, puzzle.offset, playerId(), await authToken())).stats)
  }, [puzzle, moves])

  const stack = useMemo(() => walk(moves), [moves])
  const pathIds = useMemo(() => new Set(stack.map((s) => s.id)), [stack])
  const solved = !!(result && result.valid && result.solved)

  const go = useCallback(async (id: number, kind: Move['kind']) => {
    if (!puzzle || busy || solved) return
    setBusy(true)
    try {
      const played = [...moves, { id, kind }]
      const n = await load(walk(played).at(-1)!, puzzle.offset)
      setMoves(played); setShown(n); setShareStatus('idle'); setNotice(null)
      writeJson(saveKey(puzzle), played)
      if (id === puzzle.target.id) await finish(puzzle, played)
    } catch {
      setNotice('Could not load that artwork. Check that the game service is running and try again.')
    } finally { setBusy(false) }
  }, [puzzle, busy, solved, moves, load, finish])

  // Clicking a tile that is already on your path is a jump back to it.
  const pick = useCallback((t: GameTile) => { void go(t.id, pathIds.has(t.id) ? 'back' : 'step') }, [go, pathIds])
  const goBackOne = useCallback(() => { if (stack.length >= 2) void go(stack[stack.length - 2]!.id, 'back') }, [go, stack])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Backspace') { e.preventDefault(); goBackOne() } }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [goBackOne])

  const clicks = moves.length
  // Par is the community average and stays hidden until enough players have finished.
  const par = stats?.par ?? (result?.valid ? result.par : null) ?? puzzle?.par ?? null
  const overPar = par !== null && result?.valid ? result.clicks - par : null
  const jumps = moves.filter((m) => m.kind === 'back').length
  const shareText = puzzle && result?.valid && result.solved
    ? [
        `Open Metropolitan #${puzzle.number}`,
        `${result.clicks} ${result.clicks === 1 ? 'click' : 'clicks'}, ${jumps || 'no'} ${jumps === 1 ? 'dead end' : 'dead ends'}`,
        'openmetropolitan.com/daily',
      ].join('\n')
    : ''
  const share = useCallback(async () => {
    try { await navigator.clipboard.writeText(shareText); setShareStatus('copied') } catch { /* ignore */ }
  }, [shareText])

  const barItem = (id: number, t: GameTile | GameCard | undefined): NavigationHistoryItem =>
    ({ id, title: t?.title ?? null, artist: t?.artist ?? null, thumbnailUrl: t?.img ?? null })
  const current = stack[stack.length - 1]!
  const onFirstPage = current.id === START
  // Nothing is on the path until the first pick. After that a grid icon leads back to the first page.
  const history = onFirstPage ? [] : stack.map(({ id }): NavigationHistoryItem =>
    id === START ? { id: 'main-grid', title: 'the first page', artist: null, thumbnailUrl: null, isMainGrid: true } : barItem(id, tiles.current.get(id)))

  const page = 'min-h-screen bg-[#efece4] text-[#3c3931]'
  if (error) return <main className={`${page} p-8`}>Could not load the game: {error}</main>
  if (!puzzle || !shown) return <main className={`${page} flex items-center justify-center`}><p className="text-sm text-[#8d887e]">Loading today&apos;s puzzle…</p></main>

  return (
    <main className={page}>
      <div className="fixed left-3 top-3 z-50 sm:left-4 sm:top-4">
        <Link href="/" className={`${PILL} transition-colors hover:bg-white/75`} title="Back to the explorer">
          <Info size={15} /><span>Open Metropolitan</span>
        </Link>
      </div>
      <div className="pointer-events-none fixed left-1/2 top-3 z-40 hidden max-w-[50vw] -translate-x-1/2 sm:top-4 lg:block">
        <div className={`${PILL} ${notice ? 'border-red-300 !bg-red-50/90 !text-red-800' : ''}`}>
          {notice ?? (onFirstPage ? 'Pick any artwork to begin · reach the target in as few clicks as you can' : 'Reach the target in as few clicks as you can · going back costs a click')}
        </div>
      </div>
      <div className="fixed right-3 top-3 z-50 flex items-center gap-2 sm:right-4 sm:top-4">
        {streak &&<div className={PILL} title="Days in a row solved"><Flame size={15} style={{ color: AMBER }} />{streak.count}</div>}
        <div className={PILL} title={par === null ? `Daily #${puzzle.number} · par appears after ${puzzle.parUnlockAt} players have finished` : `Daily #${puzzle.number} · par is the average of all players`}>
          Clicks <b className="text-sm">{clicks}</b>
          {par !== null && <> · Par <b className="text-sm">{par}</b></>}
        </div>
        <AccountButton className={PILL} />
        <div className="absolute right-0 top-full mt-2 flex gap-2 xl:static xl:mt-0">
          {solved && !showCongrats && (
            <button type="button" onClick={() => setShowCongrats(true)} className={`${PILL} transition-colors hover:bg-white/75`}>Results</button>
          )}
          <button type="button" onClick={() => setShowHelp(true)} aria-label="How to play" title="How to play"
            className={`${PILL} transition-colors hover:bg-white/75`}>
            <CircleHelp size={15} />
          </button>
        </div>
      </div>

      <GameField step={clicks} seed={(shown.card?.id ?? puzzle.target.id) + current.at} tiles={shown.neighbors}
        pathIds={pathIds} targetId={puzzle.target.id} disabled={busy || solved} onPick={pick}>
        <FocalCard target={puzzle.target} />
      </GameField>

      {notice && <p className="fixed inset-x-3 top-14 z-40 rounded-[12px] border border-red-300 bg-red-50/95 px-3 py-2 text-center text-xs text-red-800 lg:hidden">{notice}</p>}

      {showCongrats && result && result.valid && result.solved && (
        <CongratsModal
          target={puzzle.target}
          route={result.path.map((id) => tiles.current.get(id)).filter((t): t is GameTile => !!t)}
          clicks={result.clicks} jumps={jumps} par={par} overPar={overPar} number={puzzle.number}
          streak={streak?.count ?? null} stats={stats} shareStatus={shareStatus} onShare={share}
          onClose={() => setShowCongrats(false)} saveToAccount={saveToAccount}
        />
      )}

      <NavigationOverlay
        navigationHistory={history}
        currentFocalId={onFirstPage ? 'main-grid' : current.id}
        onNavigateToHistoryItem={(item) => { if (item.id !== current.id) void go(typeof item.id === 'number' ? item.id : START, 'back') }}
        describeItem={(item) => {
          const name = item.title ?? 'Untitled'
          return item.id === current.id ? `You are here: ${name}` : `Go back to ${name} (costs a click)`
        }}
        leading={<>
          <span className="whitespace-nowrap text-[13px] text-[#8d887e]">Target</span>
          <NavigationThumbnail item={barItem(puzzle.target.id, puzzle.target)} isCurrentFocal={false}
            label={`Your target: ${puzzle.target.title ?? 'Untitled'}`}
            preview={<ArtworkPreview card={puzzle.target} tag="Your target" tagColor={AMBER} />} />
        </>}
        currentPreview={shown.card && <ArtworkPreview card={shown.card} tag="You are here" tagColor="#d9d4c8" />}
        onSharePath={solved ? share : undefined}
        shareStatus={shareStatus}
      />
      <FractalWidget />
      {showHelp && <HowToPlay onClose={() => { setShowHelp(false); writeJson(HELP_KEY, true) }} />}
    </main>
  )
}
