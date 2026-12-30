// Met game service: serves a frozen snapshot from memory. No database connection.
import express from "express";
import cors from "cors";
import { record, statsFor } from "./results.js";
import { createPages, PAGE } from "./pages.js";
import { loadSnapshot, type Card } from "./snapshot.js";

type Move = { id: number; kind: "step" | "back" };

const { snapshot, space, byId } = loadSnapshot();
const { tilesFor } = createPages(space); // which 48 artworks each page shows: see pages.ts
console.log(`Loaded ${snapshot.cards.length} artworks and ${snapshot.puzzles.length} puzzles`);

// Stands for the first page, wherever an artwork id is expected. No artwork has this id.
const START = 0;
if (byId.has(START)) throw new Error("An artwork has id 0, which is reserved for the first page");
/** The page's artwork as an index, or null for the first page. */
const indexOf = (id: number) => (id === START ? null : byId.get(id)!);

const slim = (c: Card) => ({ id: c.id, title: c.title, artist: c.artist, img: c.img });

// One puzzle a day, the same for everyone. Resets at 00:00 UTC (reset time is still undecided).
const today = () => new Date().toISOString().slice(0, 10);
const dayNumber = (date: string) => Math.floor(Date.parse(date + "T00:00:00Z") / 86_400_000);
const puzzleFor = (date: string, offset = 0) => {
  const list = snapshot.puzzles;
  return list[(((dayNumber(date) + offset) % list.length) + list.length) % list.length]!;
};
// ?n= lets us try other sample puzzles locally. Results are kept per puzzle.
const offsetOf = (raw: unknown) => (Number.isInteger(Number(raw)) && Math.abs(Number(raw)) < 1000 ? Number(raw) : 0);
const keyOf = (date: string, offset: number) => `${date}:${offset}`;

// Replays a route. A move is either a step to one of the tiles on the current page, or a jump back
// to any earlier artwork on the path or to the first page (the path is cut back to it). Every move costs one click, and
// the round ends the moment the target is reached. A page is set by how many clicks it took to
// reach it (`at`), so jumping back shows the very page you left.
type Replay = { valid: true; solved: boolean; clicks: number; path: number[] } | { valid: false; reason: string; badStep?: number };
function replay(moves: Move[], target: number): Replay {
  const stack = [{ id: START, at: 0 }];
  const goal = byId.get(target)!;
  for (const [s, m] of moves.entries()) {
    const top = stack[stack.length - 1]!;
    if (top.id === target) return { valid: false, reason: "Moves after reaching the target", badStep: s };
    const earlier = stack.findIndex((stop) => stop.id === m.id);
    if (m.kind === "step") {
      const to = byId.get(m.id);
      if (to === undefined || earlier >= 0 || !tilesFor(indexOf(top.id), goal, top.at).includes(to)) {
        return { valid: false, reason: `Move ${s + 1} is not available`, badStep: s };
      }
      stack.push({ id: m.id, at: s + 1 });
    } else {
      if (earlier < 0 || earlier === stack.length - 1) return { valid: false, reason: `Move ${s + 1} is not on your path`, badStep: s };
      stack.length = earlier + 1;
    }
  }
  return { valid: true, solved: stack[stack.length - 1]!.id === target, clicks: moves.length, path: stack.slice(1).map((stop) => stop.id) };
}

const parseMoves = (raw: unknown): Move[] | null =>
  Array.isArray(raw) && raw.length <= 500 && raw.every((m) => m && Number.isInteger(m.id) && (m.kind === "step" || m.kind === "back"))
    ? (raw as Move[]) : null;

const app = express();
app.use(cors({ origin: ["http://localhost:3000", "http://127.0.0.1:3000"] }));
app.use(express.json({ limit: "20kb" }));

app.get("/api/game/puzzle/today", (req, res) => {
  const date = today();
  const offset = offsetOf(req.query.n);
  const p = puzzleFor(date, offset);
  const stats = statsFor(keyOf(date, offset));
  res.json({
    date, number: dayNumber(date) + offset, k: PAGE, offset,
    par: stats.par, players: stats.players, parUnlockAt: stats.parUnlockAt, // par is null until enough people have played
    target: snapshot.cards[byId.get(p.target)!],
  });
});

// One artwork and the tiles on its page, or the first page for id 0 (no artwork). ?n= is which puzzle, ?c= is how many clicks it took to get here.
app.get("/api/game/node/:id", (req, res) => {
  const id = Number(req.params.id);
  if (id !== START && !byId.has(id)) return res.status(404).json({ error: "Unknown artwork" });
  const i = indexOf(id), c = Number(req.query.c);
  const clicks = i !== null && Number.isInteger(c) ? Math.min(500, Math.max(0, c)) : 0;
  const target = byId.get(puzzleFor(today(), offsetOf(req.query.n)).target)!;
  res.json({ card: i === null ? null : snapshot.cards[i], neighbors: tilesFor(i, target, clicks).map((j) => slim(snapshot.cards[j]!)) });
});

const withPar = (clicks: number, par: number | null) => ({ par, overPar: par === null ? null : clicks - par });

// Checks a played route without recording it.
app.post("/api/game/check", (req, res) => {
  const date = today(), offset = offsetOf(req.body?.n);
  const p = puzzleFor(date, offset);
  const moves = parseMoves(req.body?.moves);
  if (!moves) return res.status(400).json({ error: "moves must be a list of {id, kind}" });
  const r = replay(moves, p.target);
  if (!r.valid) return res.json(r);
  const par = statsFor(keyOf(date, offset)).par;
  res.json({ ...r, ...withPar(r.clicks, r.solved ? par : null) });
});

// Records a finished round (the first one per player and puzzle counts) and returns where it
// lands among everyone's. The route is replayed here, so a score cannot be made up.
app.post("/api/game/result", (req, res) => {
  const date = today(), offset = offsetOf(req.body?.n);
  const p = puzzleFor(date, offset);
  const moves = parseMoves(req.body?.moves);
  const player = req.body?.player;
  if (!moves || typeof player !== "string" || !/^[A-Za-z0-9_-]{8,64}$/.test(player)) {
    return res.status(400).json({ error: "moves and a player id are required" });
  }
  const r = replay(moves, p.target);
  if (!r.valid || !r.solved) return res.status(422).json({ error: "That route does not reach today's target" });
  const key = keyOf(date, offset);
  const { added } = record(key, player, r.clicks);
  const stats = statsFor(key, player);
  // The player's score is the one on file, which may be an earlier attempt.
  const clicks = stats.yourClicks ?? r.clicks;
  res.json({ ...r, clicks, firstAttempt: added, ...withPar(clicks, stats.par), stats });
});

app.get("/api/game/stats/today", (req, res) => {
  const player = typeof req.query.player === "string" ? req.query.player : undefined;
  res.json(statsFor(keyOf(today(), offsetOf(req.query.n)), player));
});

const port = Number(process.env.PORT ?? 8090);
app.listen(port, () => console.log(`Game service on http://localhost:${port}`));
