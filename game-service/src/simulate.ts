// Plays every puzzle with made-up players, to check how hard the pages in pages.ts are.
//   npx tsx src/simulate.ts [rounds per puzzle] ['{"shrink":0.6}' to try other tuning]
// Players see about half of a page (the first screen) and pick what looks most like the target,
// with a sharper or duller eye. "Anything" clicks at random, and "wanderer" ignores the target and
// follows whatever looks most like the artwork they are on.
import { createPages, TUNING, PAGE } from "./pages.js";
import { loadSnapshot } from "./snapshot.js";

const { snapshot, space, byId } = loadSnapshot();
const LIMIT = 40, ROUNDS = Number(process.argv[2] ?? 10), SEEN = 26;
const EYES: Record<string, number> = { sharp: 0.01, normal: 0.04, dull: 0.1, anything: Infinity, wanderer: 0.04 };

function run(tuning: typeof TUNING) {
  const pages = createPages(space, tuning);
  const out: Record<string, number[]> = {};
  const steps: number[][] = [];
  for (const [eye, blur] of Object.entries(EYES)) {
    const clicksTaken: number[] = [];
    for (const p of snapshot.puzzles) {
      const target = byId.get(p.target)!;
      const { rank } = pages.rankingFor(target);
      for (let round = 0; round < ROUNDS; round++) {
        let x: number | null = null, clicks = 0; // null is the first page
        const been = new Set<number>();
        while (x !== target && clicks < LIMIT) {
          const page: number[] = pages.tilesFor(x, target, clicks);
          if (new Set(page).size !== PAGE) throw new Error(`Page has ${new Set(page).size} different tiles`);
          let next: number = target;
          if (!page.includes(target) || eye === "wanderer") {
            const seen = page.filter((i) => !been.has(i)).sort(() => Math.random() - 0.5).slice(0, SEEN);
            const like = seen.map((i) => eye === "wanderer" ? (x === null ? 0 : pages.similarity(i, x)) : pages.similarity(i, target)), best = Math.max(...like);
            const weight = like.map((s) => Math.exp((s - best) / blur));
            let pick = Math.random() * weight.reduce((a, b) => a + b, 0), k = 0;
            while (k < seen.length - 1 && (pick -= weight[k]!) > 0) k++;
            next = seen[k]!;
          }
          x = next; been.add(next); clicks++;
          if (eye === "normal") (steps[clicks] ??= []).push(rank[next]!);
        }
        clicksTaken.push(x === target ? clicks : Infinity);
      }
    }
    out[eye] = clicksTaken.sort((a, b) => a - b);
  }
  const pct = (v: number[], q: number) => v[Math.min(v.length - 1, Math.floor(q * v.length))];
  for (const [eye, v] of Object.entries(out)) {
    const within = (c: number) => `${Math.round((100 * v.filter((x) => x <= c).length) / v.length)}%`;
    console.log(eye.padEnd(9), `best ${v[0]}  typical ${pct(v, 0.1)}-${pct(v, 0.5)}-${pct(v, 0.9)}  worst ${v.at(-1)}  within 10: ${within(10)}  within 20: ${within(20)}`);
  }
  console.log("normal eye, closeness rank after each click (median):", steps.slice(1, 13).map((s) => s.sort((a, b) => a - b)[s.length >> 1]).join(" "));
}
run({ ...TUNING, ...JSON.parse(process.argv[3] ?? "{}") });
