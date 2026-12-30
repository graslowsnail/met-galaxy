// Finished rounds, kept in a small JSON file next to the snapshot. This is the game's own
// storage: it never touches the artwork database. It is a stand-in until accounts and a real
// results database exist (see issue #12), so it has no accounts, no rate limits, and an
// anonymous player id that anyone can reset by clearing their browser.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// Par stays hidden until this many different players have finished a puzzle.
export const PAR_MIN_PLAYERS = 100;

type Entry = { player: string; clicks: number; at: string; synthetic?: boolean };
type Bucket = { par: number | null; results: Entry[] };

const dataDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "data");
const realFile = path.join(dataDir, "results.json");
const demoFile = path.join(dataDir, "results.demo.json");

const store: Record<string, Bucket> = fs.existsSync(realFile) ? JSON.parse(fs.readFileSync(realFile, "utf8")) : {};

// Demo data is for looking at the screens only. It is loaded only with GAME_DEMO=1,
// marked synthetic, and never written back to the real file.
const demo = process.env.GAME_DEMO === "1" && fs.existsSync(demoFile);
if (demo) {
  const fake: Record<string, Entry[]> = JSON.parse(fs.readFileSync(demoFile, "utf8"));
  for (const [key, list] of Object.entries(fake)) {
    const b = (store[key] ??= { par: null, results: [] });
    b.results.push(...list.map((e) => ({ ...e, synthetic: true })));
  }
  console.log("GAME_DEMO=1: demo results are loaded. They are synthetic and are not saved.");
}

const save = () => {
  const real: Record<string, Bucket> = {};
  for (const [key, b] of Object.entries(store)) {
    const results = b.results.filter((e) => !e.synthetic);
    if (results.length) real[key] = { par: results.length === b.results.length ? b.par : null, results };
  }
  fs.writeFileSync(realFile, JSON.stringify(real));
};

const mean = (b: Bucket) => b.results.reduce((s, e) => s + e.clicks, 0) / Math.max(1, b.results.length);

// Once enough players have finished, par is fixed at the rounded average and never moves again.
function parOf(key: string): number | null {
  const b = store[key];
  if (!b) return null;
  if (b.par === null && b.results.length >= PAR_MIN_PLAYERS) {
    b.par = Math.max(1, Math.round(mean(b)));
    save();
  }
  return b.par;
}

export function record(key: string, player: string, clicks: number): { added: boolean } {
  const b = (store[key] ??= { par: null, results: [] });
  if (b.results.some((e) => e.player === player)) return { added: false }; // first finish counts
  b.results.push({ player, clicks, at: new Date().toISOString() });
  save();
  return { added: true };
}

export function statsFor(key: string, player?: string) {
  const b = store[key];
  const results = b?.results ?? [];
  const histogram: Record<number, number> = {};
  for (const e of results) histogram[e.clicks] = (histogram[e.clicks] ?? 0) + 1;
  const yours = player ? results.find((e) => e.player === player)?.clicks ?? null : null;
  const worse = yours === null ? null : results.filter((e) => e.clicks > yours).length;
  return {
    players: results.length,
    par: parOf(key),
    parUnlockAt: PAR_MIN_PLAYERS,
    histogram,
    average: results.length ? Math.round(mean(b!) * 10) / 10 : null,
    yourClicks: yours,
    betterThanPct: worse === null || results.length < 2 ? null : Math.floor((100 * worse) / results.length) /* round down: never claim 100% */,
    synthetic: results.some((e) => e.synthetic),
  };
}
