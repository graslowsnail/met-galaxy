// Client for the separate game service (met-galaxy-game). It never calls the main API's
// GET /api/artworks/:id, which writes to the database.
export const GAME_API_URL = process.env.NEXT_PUBLIC_GAME_API_URL ?? 'http://localhost:8090/api/game'

export type GameCard = {
  id: number
  title: string | null
  artist: string | null
  date: string | null
  medium: string | null
  department: string | null
  classification: string | null
  /** Missing until the game service runs on a snapshot that has it. */
  culture?: string | null
  highlight: boolean
  hasDescription: boolean
  img: string | null
  full: string | null
}

export type GameTile = Pick<GameCard, 'id' | 'title' | 'artist' | 'img'>

export type Puzzle = {
  date: string
  number: number
  /** Community par. Null until enough players have finished (see parUnlockAt). */
  par: number | null
  players: number
  parUnlockAt: number
  k: number
  offset: number
  target: GameCard
}

/** Stands for the first page of a round, wherever an artwork id is expected. */
export const START = 0

/** `card` is null on the first page, which belongs to no artwork. */
export type NodeResponse = { card: GameCard | null; neighbors: GameTile[] }

export type Move = { id: number; kind: 'step' | 'back' }

export type CheckResponse =
  | { valid: true; solved: boolean; clicks: number; par: number | null; overPar: number | null; path: number[] }
  | { valid: false; reason: string; badStep?: number }

/** Where everyone's scores for one puzzle land. `histogram` maps clicks to number of players. */
export type Stats = {
  players: number
  par: number | null
  parUnlockAt: number
  histogram: Record<string, number>
  average: number | null
  yourClicks: number | null
  /** Share of players who needed more clicks than you. Null when it cannot be worked out yet. */
  betterThanPct: number | null
  /** True when the numbers are made-up demo data. */
  synthetic: boolean
}

export type ResultResponse = Extract<CheckResponse, { valid: true }> & { firstAttempt: boolean; stats: Stats }

async function getJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${GAME_API_URL}${path}`, init)
  if (!response.ok) throw new Error(`Game service said ${response.status}`)
  return response.json() as Promise<T>
}

export const fetchPuzzle = (offset: number) =>
  getJson<Puzzle>(`/puzzle/today${offset ? `?n=${offset}` : ''}`)

// `clicks` is how many clicks it took to get to this artwork: the more clicks, the closer its tiles sit to the target.
export const fetchNode = (id: number, offset = 0, clicks = 0) => getJson<NodeResponse>(`/node/${id}?n=${offset}&c=${clicks}`)

export const checkRoute = (moves: Move[], offset: number) =>
  getJson<CheckResponse>('/check', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ moves, n: offset }),
  })

export const submitResult = (moves: Move[], offset: number, player: string) =>
  getJson<ResultResponse>('/result', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ moves, n: offset, player }),
  })
