/**
 * Round 18 (docs/ROUND18.md): how often the people a notice is about, and the faults it makes, come to the window.
 *   npx tsx tools/notice-frequency.ts [days=3,4,5,...]
 */
import { nodeContentFiles } from './node-content';
import { buildContent } from '../src/content/loader';
import { Game } from '../src/sim/game';
import { defaultFamily } from '../src/sim/state';
const content = buildContent(nodeContentFiles());
const days = (process.argv[2] ?? '3,4,5,9,10,16,17,22,23,25,26,27,33,34').split(',').map(Number);
for (const day of days) {
  const tally = new Map<string, number>();
  let n = 0, dem = 0, focus = 0;
  for (const seed of ['F1', 'F2', 'F3', 'F4']) {
    const g = Game.newGame(content, seed, defaultFamily());
    g.debugJumpToDay(day, 'Desk');
    const sh = g.startShift();
    const qs = [...sh.queue];
    for (let k = 0; k < 6; k++) qs.push(g.director.extraCase(day, seed, g.act, k));
    for (const c of qs) {
      if (c.authored) continue;
      n++;
      if (c.demand) dem++;
      const e = c.intent.error ?? 'clean';
      tally.set(e, (tally.get(e) ?? 0) + 1);
      const P = g.analysisContext().params;
      const d = g.population.byId.get(c.subjectId ?? '')?.district;
      if ([...P.demands, ...P.lookups, ...P.trays].some((m) => m.district === d)) focus++;
    }
  }
  const top = [...tally].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => `${k}:${v}`).join(' ');
  console.log(`day ${day}: ${n} generated; demanded ${dem}; from a notice's district ${focus} | ${top}`);
}
