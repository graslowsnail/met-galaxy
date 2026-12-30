# Game service

The game service for the Open Metropolitan daily puzzle. Express 5 and TypeScript. It serves a frozen snapshot of artworks from memory and has no database connection. It is separate from the website: it has its own dependencies, and the site's build, type checks and lint skip this folder.

Run these from `game-service/`:

```powershell
npm install
npm run dev                 # http://localhost:8090, restarts itself when the code changes
npm run typecheck
```

## Data

It needs `data/snapshot.json` and `data/vectors.i8` (about 36 MB together). They are gitignored because they are built from the artwork database and this repo is public, so ask Leo for them.

To build them from an export of the artworks and their image vectors (Python with numpy and scipy):

```powershell
python scripts/knn.py <export folder>
python scripts/build_snapshot.py <export folder> data/snapshot.json
```

The script that makes the export is not in this repo.

## How the tiles are chosen

`src/pages.ts` picks the 48 tiles on each page. A round opens on 48 random objects, the same for everyone on that puzzle, with no starting artwork. `TUNING.opening` is the share of them that leads toward the target. Every page after it has look-alikes of what you clicked, leads that are closer to the target than you are, and a few wildcards, drawn from a slice of the collection that gets slimmer with every click. The numbers to tune are in `TUNING`. To see how hard a setting is, play it with made-up players:

```powershell
npx tsx src/simulate.ts 5
npx tsx src/simulate.ts 5 '{\"shrink\":0.6}'
```

## Endpoints

- `GET /api/game/puzzle/today`: target card, par. Chosen by UTC date. `?n=` shifts to another sample puzzle for local testing.
- `GET /api/game/node/:id`: one artwork and the 48 tiles on its page. `?n=` is the puzzle and `?c=` how many clicks it took to get there. Id `0` is the first page (`card` is null). 404 for an unknown id.
- `POST /api/game/check`: `{ "moves": [{ "id": 123, "kind": "step" | "back" }] }`. A `step` must be a tile on the current page and not already on the path. A `back` must be an earlier artwork on the path, or `0` for the first page, and cuts the path back to it. Every move costs one click. Returns `{ valid, solved, clicks, par, overPar, path }`, or `{ valid: false, reason, badStep }`.

- `POST /api/game/result`: `{ "moves": [...], "player": "<anonymous id>", "n": 0 }`. Replays the route and, if it reaches the target, records the score (the first finish per player and puzzle counts). Returns the replay plus `stats`.
- `GET /api/game/stats/today?player=&n=`: `players`, `par`, `histogram` (clicks to players), `average`, `yourClicks`, `betterThanPct`, `synthetic`.

## Par

The par players see is the community par, never the true shortest route. It is `null` until 100 different players have finished a puzzle. After that it is fixed at the rounded average of their clicks. The shortest route in the snapshot is used only to choose puzzles.

## Results storage and demo data

Finished rounds go to `data/results.json` (gitignored). This is the game's own storage, not the artwork database. Players are an anonymous browser id with no rate limiting, so it is a stand-in until accounts exist.

To preview the unlocked par and a full chart with made-up players:

```powershell
npx tsx src/seed-demo.ts
$env:GAME_DEMO=1; npx tsx src/index.ts
```

Demo players are marked synthetic, shown with a "Demo data" tag, and never written to `results.json`.

## Before hosting it

- CORS allows `http://localhost:3000` only. Add the site's address.
- Scores are written to a local file, so they are lost on a host without permanent storage.
- It listens on `PORT`, or 8090 if that is not set.
