// Fills the explorer's endless grid with one artwork's few dozen matches, reused over and over.
// Every match appears once, as close to the target card as the screen's shape allows, before any
// repeats. After that each spot gets an artwork whose nearest copy is far away, so repeats are
// hard to notice. A spot keeps its artwork, so panning back shows the same tiles.
// The target card comes back too, at regular spots, so panning far never loses it for long.
import {
  calculateImageDimensions, calculateOptimalChunkLayout, generateAspectRatio,
} from '@/components/grid-legacy/grid/utils/chunkCalculations'
import { ARTWORK_TILE_WIDTH, DESKTOP_GRID_SCALE } from '@/components/grid-legacy/grid/utils/constants'
import { CHUNK_HEIGHT, CHUNK_LAYOUT, CHUNK_SIZE, CHUNK_WIDTH } from '@/components/similarity-field/utils/constants'
import type { GameTile } from '@/lib/game-api'

type Point = { x: number; y: number }
type Slot = { chunk: string; index: number; x: number; y: number; h: number; center: Point }
/** `first` marks the one copy that keyboards and screen readers use. */
export type PlacedTile = Omit<Slot, 'center' | 'chunk'> & { tile: GameTile; first: boolean }

const OPENING_CHUNKS = 2 // how many chunks out from the card the first copies may land
const CARD_EVERY = 4 // the target card fills every 4th chunk across and down, so 3 chunks sit between cards
const TARGET_WITHIN = 18 // the target lands in any of this many spots nearest the card: findable, never given away
const SPREAD = 0.85 // 1 always picks the farthest copy, which looks like a pattern; lower is more random

const chunkKey = (x: number, y: number) => `${x},${y}`

// The same masonry the explorer draws for this chunk, at the size it is shown on screen.
function slotsOf(chunkX: number, chunkY: number): Slot[] {
  const sizes = Array.from({ length: CHUNK_SIZE }, (_, i) =>
    calculateImageDimensions(generateAspectRatio(chunkX, chunkY, i)))
  const chunk = chunkKey(chunkX, chunkY)
  return calculateOptimalChunkLayout(sizes, chunkX, chunkY, CHUNK_LAYOUT).flatMap((p, index) => {
    // The layout leaves out images that do not fit.
    if (!p) return []
    const x = p.x * DESKTOP_GRID_SCALE, y = p.y * DESKTOP_GRID_SCALE, h = p.height * DESKTOP_GRID_SCALE
    return [{ chunk, index, x, y, h, center: { x: x + ARTWORK_TILE_WIDTH / 2, y: y + h / 2 } }]
  })
}

// Small seeded generator (mulberry32), so a reload deals the same board.
function seeded(seed: number) {
  let s = seed | 0
  return () => {
    s = (s + 0x6d2b79f5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const isCard = (chunkX: number, chunkY: number) => chunkX % CARD_EVERY === 0 && chunkY % CARD_EVERY === 0

/**
 * `aspect` is the screen's width / height. Returns a function giving the tiles of any chunk, or
 * null where the target card goes.
 */
export function recycleTiles(tiles: GameTile[], targetId: number, seed: number, aspect: number) {
  const random = seeded(seed)

  // Shuffled, because the service lists its helper tiles last and they must not all land at the
  // edge. When the target is reachable it lands somewhere on the first screen, never in a fixed spot.
  const order = tiles
    .filter((tile) => tile.id !== targetId)
    .map((tile) => ({ tile, at: random() }))
    .sort((a, b) => a.at - b.at)
    .map(({ tile }) => tile)
  const target = tiles.find((tile) => tile.id === targetId)
  if (target) order.splice(Math.floor(random() * TARGET_WITHIN), 0, target)
  const deck = order.map((tile) => ({ tile, copies: [] as Point[] }))

  const dealt = new Map<string, PlacedTile>()
  const place = (slot: Slot, card: (typeof deck)[number]) => {
    const { chunk, center, ...spot } = slot
    const placed = { ...spot, tile: card.tile, first: card.copies.length === 0 }
    card.copies.push(center)
    dealt.set(`${chunk}:${slot.index}`, placed)
    return placed
  }

  const opening: Slot[] = []
  for (let x = -OPENING_CHUNKS; x <= OPENING_CHUNKS; x++) {
    for (let y = -OPENING_CHUNKS; y <= OPENING_CHUNKS; y++) {
      if (!isCard(x, y)) opening.push(...slotsOf(x, y))
    }
  }
  const reach = ({ center }: Slot) =>
    Math.max(Math.abs(center.x - CHUNK_WIDTH / 2) / aspect, Math.abs(center.y - CHUNK_HEIGHT / 2))
  opening.sort((a, b) => reach(a) - reach(b))
  deck.forEach((card, i) => { if (opening[i]) place(opening[i], card) })

  const recycle = (slot: Slot) => {
    const gaps = deck.map((card) =>
      Math.min(...card.copies.map((c) => Math.hypot(c.x - slot.center.x, c.y - slot.center.y))))
    const widest = Math.max(...gaps)
    const far = deck.filter((_, i) => gaps[i]! >= widest * SPREAD)
    return place(slot, far[Math.floor(random() * far.length)]!)
  }

  const chunks = new Map<string, PlacedTile[]>()
  return (chunkX: number, chunkY: number): PlacedTile[] | null => {
    if (isCard(chunkX, chunkY)) return null
    if (deck.length === 0) return []
    const key = chunkKey(chunkX, chunkY)
    let placed = chunks.get(key)
    if (!placed) {
      placed = slotsOf(chunkX, chunkY).map((slot) => dealt.get(`${key}:${slot.index}`) ?? recycle(slot))
      chunks.set(key, placed)
    }
    return placed
  }
}
