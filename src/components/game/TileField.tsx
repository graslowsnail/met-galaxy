'use client'

// The 72 neighbour tiles, laid out as a masonry field around a hole for the focal card,
// the way the explorer lays out its gallery (equal-width columns, natural-height tiles).
import { memo, useMemo } from 'react'
import ArtworkImage from '@/components/grid-legacy/grid/ArtworkImage'
import type { GameTile } from '@/lib/game-api'

const GAP = 14
const MARGIN = 14
const aspects = new Map<string, number>() // height / width, remembered per image

export function preloadAspects(urls: string[], timeoutMs = 3500): Promise<void> {
  const todo = urls.filter((u) => !aspects.has(u))
  if (todo.length === 0) return Promise.resolve()
  return new Promise((resolve) => {
    let left = todo.length
    const done = () => { if (--left === 0) resolve() }
    setTimeout(resolve, timeoutMs) // never wait forever on a slow image
    for (const url of todo) {
      const img = new Image()
      img.onload = () => { aspects.set(url, img.naturalHeight / Math.max(1, img.naturalWidth)); done() }
      img.onerror = () => { aspects.set(url, 1); done() }
      img.src = url
    }
  })
}

const aspectOf = (url: string | null) => Math.min(1.5, Math.max(0.7, (url && aspects.get(url)) || 1))

export type Hole = { x: number; y: number; w: number; h: number }
type Placed = { tile: GameTile; x: number; y: number; w: number; h: number }

export function layoutField(tiles: GameTile[], viewW: number, viewH: number, hole: Hole) {
  const avg = tiles.reduce((s, t) => s + aspectOf(t.img), 0) / Math.max(1, tiles.length)
  const free = viewW * viewH * 0.78 -(hole.w + GAP * 2) * (hole.h + GAP * 2)
  const target = Math.sqrt(Math.max(free, 1) / (Math.max(1, tiles.length) * (avg + GAP / 110)))
  const clamped = Math.min(190, Math.max(84, target))
  const cols = Math.max(2, Math.round((viewW - MARGIN * 2 + GAP) / (clamped + GAP)))
  const w = (viewW - MARGIN * 2 - GAP * (cols - 1)) / cols

  const hx0 = hole.x - GAP, hx1 = hole.x + hole.w + GAP
  const hy0 = hole.y - GAP, hy1 = hole.y + hole.h + GAP
  const heights = Array<number>(cols).fill(MARGIN + 44) // room for the top pills
  const placed: Placed[] = []
  for (const tile of tiles) {
    const h = Math.round(w * aspectOf(tile.img))
    let best = -1, bestY = Infinity
    for (let c = 0; c < cols; c++) {
      const x0 = MARGIN + c * (w + GAP), x1 = x0 + w
      let y = heights[c]!
      if (x1 > hx0 && x0 < hx1 && y + h > hy0 && y < hy1) y = hy1 // skip past the focal card
      if (y < bestY - 0.5) { best = c; bestY = y }
    }
    placed.push({ tile, x: MARGIN + best * (w + GAP), y: bestY, w, h })
    heights[best] = bestY + h + GAP
  }
  return { placed, height: Math.max(...heights) }
}

const Tile = memo(function Tile({ p, inPath, isTarget, disabled, onPick }: {
  p: Placed; inPath: boolean; isTarget: boolean; disabled: boolean; onPick: (t: GameTile) => void
}) {
  const label = [p.tile.title ?? 'Untitled', p.tile.artist].filter(Boolean).join(' — ')
  return (
    <button
      type="button"
      onClick={() => onPick(p.tile)}
      disabled={disabled}
      aria-label={inPath ? `Go back to ${label}` : label}
      title={inPath ? `Go back to ${label} (costs a click)` : label}
      className="group absolute overflow-hidden rounded-[8px] bg-[#d3d0ca] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#e8a020] disabled:cursor-default"
      style={{ left: p.x, top: p.y, width: p.w, height: p.h, cursor: disabled ? 'default' : 'pointer' }}
    >
      {p.tile.img && (
        <ArtworkImage
          src={p.tile.img} alt={label} width={Math.round(p.w)} height={p.h}
          className={`h-full w-full object-cover object-center transition-transform duration-200 ${disabled ? '' : 'group-hover:scale-[1.04]'}`}
        />
      )}
      {inPath && <span className="absolute inset-0 bg-[#efece4]/60" />}
      {isTarget && <span className="pointer-events-none absolute inset-0 rounded-[8px] ring-[3px] ring-inset ring-[#e8a020]" />}
    </button>
  )
})

export default function TileField({ tiles, viewW, viewH, hole, pathIds, targetId, disabled, onPick }: {
  tiles: GameTile[]; viewW: number; viewH: number; hole: Hole
  pathIds: Set<number>; targetId: number; disabled: boolean; onPick: (t: GameTile) => void
}) {
  const { placed, height } = useMemo(() => layoutField(tiles, viewW, viewH, hole), [tiles, viewW, viewH, hole])
  return (
    <div className="relative" style={{ width: viewW, height: Math.max(viewH, height + 96) }}>
      {placed.map((p) => (
        <Tile key={p.tile.id} p={p} inPath={pathIds.has(p.tile.id)} isTarget={p.tile.id === targetId}
          disabled={disabled} onPick={onPick} />
      ))}
    </div>
  )
}
