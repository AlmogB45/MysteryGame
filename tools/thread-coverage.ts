/**
 * How often can a contest be made from one thread alone? For every case that needs CONTESTED on a run
 * of days and seeds, try every pair of things on the desk (with the Ledger printed for everyone in the
 * case) and see whether some mismatch thread, with one end chosen as wrong, makes a full slip. The rest
 * need the pen (a fault no comparison shows: a missing paper, a figure written over, a note as proof).
 *
 *   npx tsx tools/thread-coverage.ts [seeds=6] [days=1-35]
 */
import { nodeContentFiles } from './node-content';
import { buildContent } from '../src/content/loader';
import { Game } from '../src/sim/game';
import { defaultFamily } from '../src/sim/state';
import { acceptedActions } from '../src/sim/cases/verdict';
import { contestable, contestableEnd, scoreSlip } from '../src/sim/cases/slip';
import { pullThread, refFromKey } from '../src/sim/cases/thread';
import { refValue, type XRef } from '../src/sim/cases/crossref';
import { docType } from '../src/sim/cases/analyze';

const content = buildContent(nodeContentFiles());
const seeds = Number(process.argv[2] ?? 6);
const byKind = new Map<string, { n: number; thread: number }>();
const misses: string[] = [];

for (let s = 0; s < seeds; s++) {
  for (let day = 1; day <= 35; day++) {
    const g = Game.newGame(content, `COVER${s}`, defaultFamily());
    g.debugJumpToDay(day, 'Desk');
    const shift = g.startShift();
    for (const c of shift.queue) {
      if (!acceptedActions(c).includes('CONTEST') || acceptedActions(c).length > 1) continue;
      const issue = contestable(c)[0];
      if (!issue) continue;
      shift.index = shift.queue.indexOf(c);
      for (const who of new Set(Object.values(c.people))) shift.print(`civic:${who}`);
      const desk = shift.deskDocs();
      const refs: XRef[] = [{ kind: 'calendar' }, { kind: 'face' }];
      for (const r of g.rules()) if (r.cite || r.check || r.bar || r.demand || Object.keys(r.requires).length) refs.push({ kind: 'rule', ruleId: r.id });
      for (const d of desk) {
        const t = docType(content, d);
        for (const f of t?.fields ?? []) refs.push({ kind: 'field', docId: d.id, field: f.key });
        for (const k of ['_rev', '_seal', '_photo', '_sig', '_form']) refs.push({ kind: 'field', docId: d.id, field: k });
      }
      let ok = false;
      for (let i = 0; i < refs.length && !ok; i++)
        for (let j = i + 1; j < refs.length && !ok; j++) {
          const t = pullThread(content, c, desk, refs[i]!, refs[j]!, shift.plan.date);
          if (t.result !== 'mismatch' || t.explained) continue;
          for (const [end, other] of [
            [t.a, t.b],
            [t.b, t.a],
          ] as const) {
            if (!contestableEnd(end)) continue;
            const value = refValue(content, c, desk, refFromKey(other), shift.plan.date, refFromKey(end));
            if (scoreSlip(c, { field: end, value, source: `thread:${t.id}` }, desk, [t]).result === 'full') ok = true;
          }
        }
      const k = byKind.get(issue.kind) ?? { n: 0, thread: 0 };
      k.n++;
      if (ok) k.thread++;
      else if (misses.length < 40) misses.push(`${c.id} ${issue.kind}: ${issue.text}`);
      byKind.set(issue.kind, k);
    }
  }
}
let n = 0,
  t = 0;
for (const [kind, k] of [...byKind].sort((a, b) => b[1].n - a[1].n)) {
  console.log(`${kind.padEnd(20)} ${k.thread}/${k.n}`);
  n += k.n;
  t += k.thread;
}
console.log(`\nby thread alone: ${t}/${n} (${Math.round((100 * t) / n)}%)\n`);
for (const m of misses) console.log(`  pen: ${m}`);
