/**
 * Round 8: which petitioners with a story of their own (content/dialogue/vignettes.yaml) come to the
 * window, on which days, over whole headless saves — and any that were due but could not be built (their
 * papers didn't come out as written). A storied petitioner that never comes is a story nobody reads.
 *
 *   npx tsx tools/vignette-report.ts [seeds=3]
 */
import { nodeContentFiles } from './node-content';
import { buildContent } from '../src/content/loader';
import { Game } from '../src/sim/game';
import { defaultFamily } from '../src/sim/state';
import { playDay } from '../tests/unit/playthrough';

const content = buildContent(nodeContentFiles());
const seeds = Number(process.argv[2] ?? 3);
const served = new Map<string, number[]>();
let perDay = 0,
  days = 0;
for (let s = 0; s < seeds; s++) {
  const g = Game.newGame(content, `VIG${s}`, defaultFamily());
  const line: string[] = [];
  while (g.day <= 35) {
    const plan = g.planFor();
    const vig = plan.cases.filter((c) => c.vignette).map((c) => `${c.vignette}`);
    if (plan.cases.length) {
      days++;
      perDay += vig.length;
    }
    for (const id of vig) served.set(id, [...(served.get(id) ?? []), g.day]);
    if (vig.length) line.push(`d${g.day}: ${vig.join(', ')}`);
    playDay(g);
    if (g.sleep().gameOver) break;
  }
  console.log(`seed VIG${s}\n  ${line.join('\n  ')}`);
}
console.log(`\n${(perDay / Math.max(1, days)).toFixed(2)} storied petitioners a working day`);
const never = content.vignettes.filter((v) => !served.has(v.id)).map((v) => v.id);
console.log(`never came (${never.length}/${content.vignettes.length}): ${never.join(', ') || 'none'}`);
