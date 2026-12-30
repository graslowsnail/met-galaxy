import { API_CONFIG } from '@/types/api'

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

export type LeaderboardRow = { rank: number; name: string; clicks: number; you: boolean }

/** `you` is null for a guest. `name` is null until the player picks a username, `clicks` until they have a saved score. */
export type Leaderboard = { rows: LeaderboardRow[]; you: { name: string | null; clicks: number | null } | null }

const jsonHeaders = (token: string | null) =>
  ({ 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) })

async function getJson<T>(path: string, init?: RequestInit): Promise<T> {
  const url = new URL(`${API_CONFIG.endpoints.game}${path}`, API_CONFIG.baseUrl)
  const response = await fetch(url, init)
  if (response.status === 503) throw new Error('The daily puzzle is temporarily unavailable.')
  if (!response.ok) {
    const body = await response.json().catch(() => null) as { error?: string } | null
    throw new Error(body?.error ?? `Game request failed (${response.status})`)
  }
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

export const submitResult = (moves: Move[], offset: number, player: string, token: string | null) =>
  getJson<ResultResponse>('/result', {
    method: 'POST',
    headers: jsonHeaders(token),
    body: JSON.stringify({ moves, n: offset, player }),
  })

export const fetchLeaderboard = (token: string | null) =>
  getJson<Leaderboard>('/leaderboard/today', { headers: jsonHeaders(token) })

/** Throws, with a message for the player, when the username is invalid or taken. */
export const checkUsername = (name: string) =>
  getJson<{ name: string }>(`/player/available?name=${encodeURIComponent(name)}`)

export const saveUsername = (name: string, token: string | null) =>
  getJson<{ name: string }>('/player', {
    method: 'PUT',
    headers: jsonHeaders(token),
    body: JSON.stringify({ name }),
  })
