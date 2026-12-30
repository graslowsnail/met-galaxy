// Chooses the 48 tiles on each page of a round.
//
// The whole collection is ranked by how much each artwork looks like the target (rank 0 is the
// target itself). A round opens on a set of random objects that belongs to the puzzle, not to any
// artwork, so everyone starts from the same screen and nothing is on the path yet. Part of that set
// leads toward the target (TUNING.opening). After that a page has three parts:
//   - look-alikes of the artwork you clicked, so you can wander wherever you like;
//   - leads: artworks closer to the target than the one you are on, half of them the ones that
//     look most like it, so the step feels natural;
//   - wildcards: a varied handful from further out.
// Leads and wildcards come from a slice of the ranking that gets slimmer with every click, and the
// share of leads grows, so every page sits nearer the target than the one before, even off course.
//
// A page depends only on (artwork, target, clicks when you got there), so everyone gets the same
// pages and a route can be replayed exactly.

export type Space = { n: number; dim: number; vectors: Int8Array; neighbors: number[][] };

export const PAGE = 48;

export const TUNING = {
  /** Share of the first page that leads toward the target. The rest is random. */
  opening: 0.25,
  /** Share of the collection left in the slice after each click. */
  shrink: 0.65,
  /** Every lead is at least this much closer than you are (0.7 = at most 70% of your rank). */
  step: 0.7,
  /** Leads are at most this many times closer than the slice's outer edge, so nobody skips ahead. */
  reach: 4,
  /** The target itself shows up once you are on one of this many closest artworks. */
  arrive: 60,
  /** It never shows up on an earlier page than this. */
  earliest: 3,
  /** Wildcards and leads per page, by clicks made (the last entry repeats). Look-alikes fill the rest. */
  wild: [0, 12, 9, 6, 4, 2],
  leads: [0, 18, 21, 24, 26, 28],
};

/** A small seeded random generator, so the same page is always dealt the same way. */
function seeded(...parts: number[]) {
  let s = 0x9e3779b9;
  for (const p of parts) s = Math.imul(s ^ p, 0x85ebca6b) ^ (s >>> 13);
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createPages({ n, dim, vectors, neighbors }: Space, tuning = TUNING) {
  const norm = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let sum = 0;
    for (let k = i * dim, end = k + dim; k < end; k++) sum += vectors[k]! * vectors[k]!;
    norm[i] = Math.sqrt(sum) || 1;
  }
  const similarity = (a: number, b: number) => {
    let sum = 0;
    for (let k = 0, i = a * dim, j = b * dim; k < dim; k++) sum += vectors[i + k]! * vectors[j + k]!;
    return sum / (norm[a]! * norm[b]!);
  };

  // The collection ordered by closeness to one target, and each artwork's place in that order.
  const rankings = new Map<number, { order: Int32Array; rank: Int32Array }>();
  function rankingFor(target: number) {
    let hit = rankings.get(target);
    if (!hit) {
      const score = Float32Array.from({ length: n }, (_, i) => (i === target ? 2 : similarity(i, target)));
      const order = Int32Array.from({ length: n }, (_, i) => i).sort((a, b) => score[b]! - score[a]!);
      const rank = new Int32Array(n);
      order.forEach((i, at) => { rank[i] = at; });
      hit = { order, rank };
      if (rankings.size >= 50) rankings.clear();
      rankings.set(target, hit);
    }
    return hit;
  }

  function build(x: number | null, target: number, clicks: number): number[] {
    const { order, rank } = rankingFor(target);
    const random = seeded(x ?? -1, target, clicks);
    const page: number[] = [];
    const used = new Set([target]);
    if (x !== null) used.add(x);

    // Takes artworks in the given order, skipping any that look too much like one already on the page.
    const take = (from: number[], count: number, tooAlike: number) => {
      for (let limit = tooAlike; count > 0 && limit < 1.05; limit += 0.05) {
        for (const i of from) {
          if (count === 0) break;
          if (used.has(i) || page.some((p) => similarity(p, i) > limit)) continue;
          used.add(i); page.push(i); count--;
        }
      }
    };
    /** `count` random artworks from ranks lo..hi (may repeat), or with `closer`, more of the nearer ones. */
    const sample = (lo: number, hi: number, count: number, closer = false) => {
      const from = Math.max(1, Math.floor(lo)), to = Math.max(from + 1, Math.min(n, Math.ceil(hi)));
      return Array.from({ length: count }, () =>
        order[Math.floor(closer ? from * (to / from) ** random() : from + random() * (to - from))]!);
    };

    if (x === null) {
      // The first page. The ones that lead on are related to the target but never the very closest,
      // and no two objects on the page look much alike.
      const leading = Math.round(PAGE * tuning.opening);
      take(sample(0.01 * n, 0.04 * n, 100), Math.ceil(leading / 2), 0.8);
      take(sample(0.04 * n, 0.15 * n, 200), Math.floor(leading / 2), 0.8);
      take(sample(0.15 * n, n, 600), PAGE - page.length, 0.7);
      return page;
    }

    const at = <T>(list: T[]) => list[Math.min(clicks, list.length - 1)]!;
    const here = rank[x]!;
    const near = neighbors[x]!;
    if (clicks >= tuning.earliest && (here <= tuning.arrive || near.slice(0, PAGE).includes(target))) page.push(target);

    // The slice for this page: what is left after this many clicks, and always closer than you are.
    const hi = Math.max(tuning.arrive, Math.min(here * tuning.step, n * tuning.shrink ** clicks));
    const lo = hi <= tuning.arrive ? 1 : hi / tuning.reach;
    const slice = Array.from(order.subarray(Math.max(1, Math.floor(lo)), Math.ceil(hi)));
    const leads = at(tuning.leads);
    const likeness = new Map(slice.map((i) => [i, similarity(i, x)]));
    take([...slice].sort((a, b) => likeness.get(b)! - likeness.get(a)!), Math.ceil(leads / 2), 0.92);
    take(sample(lo, hi, 200, true), Math.floor(leads / 2), 0.92);
    take(sample(hi, hi * 6, 200), at(tuning.wild), 0.8);
    take(near, PAGE - page.length, 0.95);
    return page;
  }

  const cache = new Map<string, number[]>();
  return {
    similarity,
    rankingFor,
    /** The tiles on artwork `x` (null is the first page), reached after `clicks` moves, with `target` as the goal. */
    tilesFor(x: number | null, target: number, clicks: number): number[] {
      const key = `${x}:${target}:${clicks}`;
      let page = cache.get(key);
      if (!page) {
        page = build(x, target, clicks);
        if (cache.size >= 5000) cache.clear();
        cache.set(key, page);
      }
      return page;
    },
  };
}
