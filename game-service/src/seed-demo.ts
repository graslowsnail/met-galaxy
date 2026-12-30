// Writes made-up results for today's sample puzzles so the results screen can be previewed.
//   npx tsx src/seed-demo.ts        then start the service with GAME_DEMO=1
// Output goes to data/results.demo.json. The service only reads it when GAME_DEMO=1 and
// never mixes it into the real results file. Nothing here is real player data.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const out = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "data", "results.demo.json");
const date = new Date().toISOString().slice(0, 10);

let seed = 12345;
const rand = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);

const fake: Record<string, { player: string; clicks: number; at: string }[]> = {};
for (const n of [0, 1, 2]) {
  // Mostly 7 to 14 clicks, with a long tail of lost wanderers.
  fake[`${date}:${n}`] = Array.from({ length: 640 }, (_, i) => {
    const u = rand();
    const clicks = Math.min(60, Math.round(6 + 3 + -Math.log(1 - u * 0.999) * 4.5 + rand() * 3));
    return { player: `demo-${n}-${i}-xxxxxxxx`, clicks, at: new Date().toISOString() };
  });
}
fs.writeFileSync(out, JSON.stringify(fake));
console.log(`Wrote ${Object.keys(fake).length} demo puzzles to ${out}`);
