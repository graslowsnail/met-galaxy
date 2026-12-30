// Loads the frozen data: artwork cards, nearest neighbours, puzzles and the image vectors.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Space } from "./pages.js";

export type Card = {
  id: number; title: string | null; artist: string | null; date: string | null;
  medium: string | null; department: string | null; classification: string | null;
  culture: string | null; objectId: number | null;
  highlight: boolean; hasDescription: boolean; img: string | null; full: string | null;
};
// `start` and `par` (the shortest route over plain nearest neighbours) were only used to choose
// puzzles. Rounds open on a shared random page, and the par players see is the community par (results.ts).
export type Snapshot = { k: number; cards: Card[]; neighbors: number[][]; puzzles: { start: number; target: number; par: number }[] };

const data = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "data");

export function loadSnapshot() {
  const snapshot: Snapshot = JSON.parse(fs.readFileSync(path.join(data, "snapshot.json"), "utf8"));
  const bytes = fs.readFileSync(path.join(data, "vectors.i8"));
  const vectors = new Int8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const n = snapshot.cards.length, dim = vectors.length / n;
  if (!Number.isInteger(dim)) throw new Error("vectors.i8 does not match snapshot.json. Rebuild both with build_snapshot.py.");
  const space: Space = { n, dim, vectors, neighbors: snapshot.neighbors };
  return { snapshot, space, byId: new Map(snapshot.cards.map((c, i) => [c.id, i])) };
}
