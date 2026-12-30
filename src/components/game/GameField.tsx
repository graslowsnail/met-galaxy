'use client'

// The explorer's endless grid, for a round of the game. Same dragging and gliding (useViewport),
// same chunks and masonry, same tile size. The target card sits where the explorer puts the focal
// artwork and comes back at regular spots, and every other chunk is filled by recycling the
// current artwork's matches.
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, type FocusEvent, type MouseEvent, type ReactNode } from 'react'
import ArtworkImage from '@/components/grid-legacy/grid/ArtworkImage'
import { useChunkCoordinates } from '@/components/grid-legacy/grid/hooks/useChunkCoordinates'
import { useViewport } from '@/components/grid-legacy/grid/hooks/useViewport'
import {
  ARTWORK_TILE_WIDTH, CLICK_MOVE_THRESHOLD, DESKTOP_GRID_SCALE, GRID_BACKGROUND_COLOR, IMAGE_BORDER_RADIUS,
} from '@/components/grid-legacy/grid/utils/constants'
import { calculateViewportBounds } from '@/components/similarity-field/utils/chunkCalculations'
import { CHUNK_HEIGHT, CHUNK_WIDTH } from '@/components/similarity-field/utils/constants'
import type { GameTile } from '@/lib/game-api'
import { recycleTiles, type PlacedTile } from './recycle-tiles'

type TileState = { pathIds: Set<number>; disabled: boolean }
type PickHandler = (tile: GameTile, e: MouseEvent) => void

const Tile = memo(function Tile({ placed, inPath, disabled, onPick, onFocus }: {
  placed: PlacedTile; inPath: boolean; disabled: boolean
  onPick: PickHandler; onFocus: (e: FocusEvent<HTMLElement>) => void
}) {
  const { tile, first, x, y, h } = placed
  const label = [tile.title ?? 'Untitled', tile.artist].filter(Boolean).join(' — ')
  return (
    <button
      type="button"
      // Not `disabled`: a disabled button swallows the press, so the grid could not be dragged from it.
      aria-disabled={disabled}
      // Only the first copy is announced and tabbable, so nobody has to step through the repeats.
      aria-hidden={first ? undefined : true}
      tabIndex={first ? 0 : -1}
      aria-label={inPath ? `Go back to ${label}` : label}
      title={inPath ? `Go back to ${label} (costs a click)` : undefined}
      onClick={(e) => onPick(tile, e)}
      onFocus={onFocus}
      className="group absolute overflow-hidden border border-neutral-200 bg-white shadow-sm transition-shadow duration-200 hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-[#e8a020]"
      style={{
        left: x, top: y, width: ARTWORK_TILE_WIDTH, height: h,
        borderRadius: IMAGE_BORDER_RADIUS * DESKTOP_GRID_SCALE, cursor: disabled ? 'inherit' : 'pointer',
      }}
    >
      {tile.img && <ArtworkImage src={tile.img} alt="" width={ARTWORK_TILE_WIDTH} height={Math.round(h)} />}
      {inPath && <span className="pointer-events-none absolute inset-0 bg-[#efece4]/60" />}
      <span className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent p-1.5 text-left text-[10px] leading-tight text-white opacity-0 transition-opacity duration-200 group-hover:opacity-100">
        <span className="block truncate font-medium">{tile.title ?? 'Untitled'}</span>
        {tile.artist && <span className="block truncate text-white/80">{tile.artist}</span>}
      </span>
    </button>
  )
})

// Memoized, so dragging moves the layer without redrawing its tiles.
const Chunk = memo(function Chunk({ tiles, pathIds, disabled, onPick, onFocus }: TileState & {
  tiles: PlacedTile[]; onPick: PickHandler; onFocus: (e: FocusEvent<HTMLElement>) => void
}) {
  return tiles.map((p) => (
    <Tile key={p.index} placed={p} inPath={pathIds.has(p.tile.id)}
      disabled={disabled} onPick={onPick} onFocus={onFocus} />
  ))
})

export default function GameField({ step, seed, tiles, pathIds, targetId, disabled, onPick, children }: TileState & {
  /** Changes with every move. The grid is dealt again and returns to the card. */
  step: number
  seed: number
  tiles: GameTile[]
  /** Only decides where the target may land. Its tile must look like any other. */
  targetId: number
  onPick: (tile: GameTile) => void
  /** The target card. The one in the middle is the real one, the rest are copies of it. */
  children: ReactNode
}) {
  const {
    viewport, translate, isInitialized, isDragging, dragDistance, containerRef,
    handlePointerDown, handlePointerMove, handlePointerUp, handlePointerCancel, handleClickCapture,
    setViewportPosition, updatePosition,
  } = useViewport(1, 1)

  // These change on every frame of a drag. Reading them through a ref keeps the tiles still.
  const live = useRef({ dragDistance, setViewportPosition, updatePosition })
  live.current = { dragDistance, setViewportPosition, updatePosition }

  // The layer hangs from the middle of the screen, so this centers the card at any window size.
  useLayoutEffect(() => {
    if (isInitialized) live.current.setViewportPosition({ x: -CHUNK_WIDTH / 2, y: -CHUNK_HEIGHT / 2 })
  }, [isInitialized, step])

  useEffect(() => {
    const container = containerRef.current
    if (!container) return
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey) return // browser zoom
      e.preventDefault()
      live.current.updatePosition(-e.deltaX, -e.deltaY)
    }
    container.addEventListener('wheel', onWheel, { passive: false })
    return () => container.removeEventListener('wheel', onWheel)
  }, [containerRef])

  const pick = useCallback<PickHandler>((tile, e) => {
    if (disabled) return
    // `detail` counts clicks: 0 is the keyboard, and 2 is the end of a double click, which would
    // otherwise spend a second move on whatever tile has just appeared under the pointer.
    if (e.detail > 1 || (e.detail === 1 && live.current.dragDistance > CLICK_MOVE_THRESHOLD)) return
    onPick(tile)
  }, [disabled, onPick])

  // Tabbing to a tile beyond the edge brings it to the middle.
  const reveal = useCallback((e: FocusEvent<HTMLElement>) => {
    if (!e.currentTarget.matches(':focus-visible')) return
    const r = e.currentTarget.getBoundingClientRect()
    if (r.left >= 0 && r.top >= 0 && r.right <= window.innerWidth && r.bottom <= window.innerHeight) return
    live.current.updatePosition(window.innerWidth / 2 - (r.left + r.right) / 2, window.innerHeight / 2 - (r.top + r.bottom) / 2)
  }, [])

  // Measured once per move, so resizing the window does not reshuffle the board under the player.
  const tilesOf = useMemo(
    () => recycleTiles(tiles, targetId, seed, window.innerWidth / Math.max(1, window.innerHeight)),
    [tiles, targetId, seed],
  )

  const bounds = calculateViewportBounds({
    ...viewport,
    translateX: viewport.translateX + viewport.width / 2,
    translateY: viewport.translateY + viewport.height / 2,
  })
  const chunks = useChunkCoordinates(bounds, CHUNK_WIDTH, CHUNK_HEIGHT, isInitialized)

  return (
    <div
      ref={containerRef}
      // `clip`, not `hidden`: focusing a tile must not scroll the container behind the grid's back.
      className="fixed inset-0 touch-none select-none overflow-clip"
      style={{ backgroundColor: GRID_BACKGROUND_COLOR, cursor: isDragging ? 'grabbing' : 'grab' }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
      onClickCapture={handleClickCapture}
    >
      <div className="absolute left-1/2 top-1/2" style={{ transform: `translate3d(${translate.x}px, ${translate.y}px, 0)`, willChange: 'transform' }}>
        {chunks.map(({ x, y }) => {
          const placed = tilesOf(x, y)
          if (placed) {
            return (
              <Chunk key={`${step}:${x},${y}`} tiles={placed} pathIds={pathIds}
                disabled={disabled} onPick={pick} onFocus={reveal} />
            )
          }
          // No step in the key, so the card stays put (and loaded) from one move to the next.
          return (
            <div key={`card:${x},${y}`} data-target-card aria-hidden={x === 0 && y === 0 ? undefined : true}
              className="absolute flex items-center justify-center"
              style={{ left: x * CHUNK_WIDTH, top: y * CHUNK_HEIGHT, width: CHUNK_WIDTH, height: CHUNK_HEIGHT }}>
              {children}
            </div>
          )
        })}
      </div>
    </div>
  )
}
