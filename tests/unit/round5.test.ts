/**
 * Round 5 (docs/DESK_REDESIGN.md §11): the thread is always in hand, and a contest is made from it —
 * the clerk picks the end of one of his own disagreeing threads that is wrong, and the slip fills itself
 * from the other end. Plus the comparisons that made that possible for nearly every fault: a clause that
 * lists the papers a form needs against the request, a permit clause from either end, a seal against
 * the seals clause.
 */
import { describe, expect, it } from 'vitest';
import { buildContent } from '../../src/content/loader';
import { contentFiles } from '../../src/content/sources';
import { Game } from '../../src/sim/game';
import { defaultFamily } from '../../src/sim/state';
import { Rng } from '../../src/sim/rng/rng';
import { acceptedActions } from '../../src/sim/cases/verdict';
import { contestable, contestableEnd, scoreSlip } from '../../src/sim/cases/slip';
import { pullThread, refFromKey } from '../../src/sim/cases/thread';
import { refValue, type XRef } from '../../src/sim/cases/crossref';
import { docType } from '../../src/sim/cases/analyze';
import { threadRoute } from '../../src/sim/cases/solve';
import type { Case } from '../../src/sim/cases/types';
import type { Shift } from '../../src/sim/shift/shift';

const content = buildContent(contentFiles());
const newGame = (seed: string, day = 12) => {
  const g = Game.newGame(content, seed, defaultFamily());
  g.debugJumpToDay(day, 'Desk');
  return g;
};
function serve(s: Shift, c: Case): void {
  s.queue = [c];
  s.index = -1;
  s.next();
}
const field = (docId: string, f: string): XRef => ({ kind: 'field', docId, field: f });

/** A generated case with this fault, served at a fresh shift. */
function caseWith(seed: string, form: Case['form'], outcome: 'AMEND' | 'REJECT', error: string, day = 12) {
  const g = newGame(seed, day);
  const s = g.startShift();
  const c = g.generator.generate(new Rng(`${seed}:${error}`), day, 3, { form, outcome, error });
  serve(s, c);
  return { g, s, c, req: c.docs.find((d) => d.type.startsWith('form_'))! };
}

describe('contesting from a thread', () => {
  it('offers both ends of a mismatch; the wrong end makes an exact slip, the right end a wrong reason', () => {
    const { s, c, req } = caseWith('R5A', 'R-3', 'AMEND', 'form-name');
    const booklet = c.docs.find((d) => d.type === 'id_booklet')!;
    expect(s.contestOptions()).toEqual([]);
    const t = s.thread(field(req.id, 'name'), field(booklet.id, 'name'))!;
    expect(t.result).toBe('mismatch');
    const opts = s.contestOptions();
    expect(opts.map((o) => o.slip.field).sort()).toEqual([`${booklet.id}.name`, `${req.id}.name`].sort());
    const onReq = opts.find((o) => o.slip.field === `${req.id}.name`)!;
    expect(onReq.slip.value).toBe(booklet.values.name);
    expect(onReq.slip.source).toBe(`thread:${t.id}`);
    expect(scoreSlip(c, onReq.slip, s.deskDocs(), s.currentThreads()).result).toBe('full');
    const onBooklet = opts.find((o) => o.slip.field === `${booklet.id}.name`)!;
    expect(scoreSlip(c, onBooklet.slip, s.deskDocs(), s.currentThreads()).result).toBe('wrong-reason');
    // Chosen, clipped and stamped: a full correction.
    s.setSlip(onReq.slip);
    expect(s.act('CONTEST')?.score?.result).toBe('full');
  });

  it("never offers the calendar, a clause or a hand as the wrong end, nor an L-12's own correction", () => {
    expect(contestableEnd('calendar')).toBe(false);
    expect(contestableEnd('rule:core.photo')).toBe(false);
    expect(contestableEnd('hand:oske')).toBe(false);
    expect(contestableEnd('face')).toBe(true);
    expect(contestableEnd('f1.name')).toBe(true);
    const { s, req } = caseWith('R5B', 'L-12', 'AMEND', 'recordedAs-slip');
    const t = s.thread(field(req.id, 'recordedAs'), field(req.id, 'correctValue'))!;
    expect(t.result).toBe('mismatch');
    expect(t.explained).toBe(true);
    expect(s.contestOptions()).toEqual([]);
  });

  it('an expired booklet: the calendar end gives today as the true value', () => {
    const { s, c } = caseWith('R5C', 'R-3', 'REJECT', 'expired-id');
    const booklet = c.docs.find((d) => d.type === 'id_booklet')!;
    s.thread(field(booklet.id, 'expiry'), { kind: 'calendar' });
    const o = s.contestOptions().find((x) => x.slip.field === `${booklet.id}.expiry`)!;
    expect(o).toBeTruthy();
    expect(scoreSlip(c, o.slip, s.deskDocs(), s.currentThreads()).result).toBe('full');
  });
});

describe('comparisons that a contest can rest on', () => {
  it('a clause listing the papers a form needs, tied to the request, names what is missing', () => {
    const { g, s, c, req } = caseWith('R5D', 'R-3', 'REJECT', 'missing-id');
    const rule = g.rules().find((r) => r.requires['R-3'])!;
    expect(rule).toBeTruthy();
    const t = s.thread({ kind: 'rule', ruleId: rule.id }, field(req.id, '_form'))!;
    expect(t.result).toBe('mismatch');
    expect(t.text).toMatch(/Missing/);
    const o = s.contestOptions().find((x) => x.slip.field === `${req.id}._form`)!;
    expect(scoreSlip(c, o.slip, s.deskDocs(), s.currentThreads()).result).toBe('full');
  });

  it('a removal clause against the new district says the same from either end', () => {
    const g = newGame('R5E', 12);
    const s = g.startShift();
    let c: Case | null = null;
    for (let i = 0; i < 40 && !c; i++) {
      const x = g.generator.generate(new Rng(`R5E:${i}`), 12, 3, { form: 'R-3', outcome: 'REJECT', error: 'permit-missing' });
      if (contestable(x)[0]?.kind === 'permit') c = x;
    }
    expect(c).toBeTruthy();
    serve(s, c!);
    const req = c!.docs[0]!;
    const rule = contestable(c!)[0]!.sources!.find((x) => x.startsWith('rule:'))!.slice(5);
    const one = pullThread(content, c!, s.deskDocs(), field(req.id, 'newDistrict'), { kind: 'rule', ruleId: rule }, s.plan.date);
    const two = pullThread(content, c!, s.deskDocs(), { kind: 'rule', ruleId: rule }, field(req.id, 'newDistrict'), s.plan.date);
    expect(one.result).toBe('mismatch');
    expect(two.result).toBe('mismatch');
  });

  it('a seal against the seals clause: a counterfeit is a mismatch, a true seal agrees', () => {
    const { s, c } = caseWith('R5F', 'L-12', 'REJECT', 'forged-seal', 12);
    const forged = c.docs.find((d) => d.sealForged)!;
    expect(forged).toBeTruthy();
    expect(s.thread({ kind: 'rule', ruleId: 'core.seals' }, field(forged.id, '_seal'))!.result).toBe('mismatch');
    const o = s.contestOptions().find((x) => x.slip.field === `${forged.id}._seal`)!;
    expect(scoreSlip(c, o.slip, s.deskDocs(), s.currentThreads()).result).toBe('full');
  });

  it('a thread end carries a value a slip can use, or none', () => {
    const { s, c, req } = caseWith('R5G', 'R-3', 'AMEND', 'form-name');
    const desk = s.deskDocs();
    expect(refValue(content, c, desk, field(req.id, 'name'), s.plan.date)).toBe(req.values.name);
    expect(refValue(content, c, desk, { kind: 'calendar' }, s.plan.date)).toMatch(/\.\w+\.\d+/);
    expect(refValue(content, c, desk, field(req.id, '_rev'), s.plan.date)).toBe(`Rev. ${req.revision}`);
    expect(refValue(content, c, desk, field(req.id, '_form'), s.plan.date)).toBeNull();
    expect(refValue(content, c, desk, { kind: 'face' }, s.plan.date)).toBeNull();
  });
});

describe('coverage', () => {
  it('nearly every contest a generated day asks for can be made from one thread', () => {
    let n = 0,
      ok = 0;
    const runs = ['COV1', 'COV2'].flatMap((seed) => Array.from({ length: 17 }, (_, i) => [seed, 2 + i * 2] as const));
    for (const [seed, day] of runs) {
      const g = newGame(seed, day);
      const shift = g.startShift();
      for (const c of shift.queue) {
        if (c.authored || acceptedActions(c).length !== 1 || acceptedActions(c)[0] !== 'CONTEST' || !contestable(c)[0]) continue;
        shift.index = shift.queue.indexOf(c);
        for (const who of new Set(Object.values(c.people))) shift.print(`civic:${who}`);
        // (Round 18: a paper a notice demands is asked for first.)
        if (c.demand) shift.askForPaper();
        const desk = shift.deskDocs();
        // Every paper held under the lamp and the violet bulb, as a careful clerk would (Round 14).
        for (const d of desk) d.lit = ['lamp', 'uv'];
        const refs: XRef[] = [{ kind: 'calendar' }, { kind: 'face' }];
        for (const r of g.rules()) if (r.cite || r.check || r.bar || r.demand || Object.keys(r.requires).length || /seal/i.test(r.text)) refs.push({ kind: 'rule', ruleId: r.id });
        for (const d of desk) {
          for (const f of docType(content, d)?.fields ?? []) refs.push(field(d.id, f.key));
          for (const k of ['_rev', '_seal', '_photo', '_sig', '_form']) refs.push(field(d.id, k));
        }
        let found = false;
        for (let i = 0; i < refs.length && !found; i++)
          for (let j = i + 1; j < refs.length && !found; j++) {
            const t = pullThread(content, c, desk, refs[i]!, refs[j]!, shift.plan.date);
            if (t.result !== 'mismatch' || t.explained) continue;
            for (const [end, other] of [
              [t.a, t.b],
              [t.b, t.a],
            ] as const) {
              if (!contestableEnd(end)) continue;
              const value = refValue(content, c, desk, refFromKey(other), shift.plan.date, refFromKey(end));
              if (scoreSlip(c, { field: end, value, source: `thread:${t.id}` }, desk, [t]).result === 'full') found = true;
            }
          }
        n++;
        if (found) ok++;
      }
    }
    expect(n).toBeGreaterThan(30);
    expect(ok / n).toBeGreaterThanOrEqual(0.95);
  });
});

describe('the one-thread route (the last of the hints)', () => {
  it('names the two things to click, and the slip they make is exact', () => {
    const { s, c, req } = caseWith('R5H', 'R-3', 'AMEND', 'form-name');
    const r = threadRoute(s, c)!;
    expect(r).toBeTruthy();
    expect(r.wrong).toEqual({ kind: 'field', docId: req.id, field: 'name' });
    const t = s.thread(r.wrong, r.other)!;
    const o = s.contestOptions().find((x) => x.threadId === t.id && x.slip.field === `${req.id}.name`)!;
    expect(scoreSlip(c, o.slip, s.deskDocs(), s.currentThreads()).result).toBe('full');
  });

  it('finds a route for nearly every generated contest', () => {
    let n = 0,
      ok = 0;
    for (const day of [3, 7, 11, 15, 19, 23, 27, 31]) {
      const g = newGame('ROUTE', day);
      const shift = g.startShift();
      for (const c of shift.queue) {
        if (c.authored || acceptedActions(c).length !== 1 || acceptedActions(c)[0] !== 'CONTEST' || !contestable(c)[0]) continue;
        // (Round 17: a fault only an instrument shows (VOID, the loupe's microprint, the reagent's ink) has no thread until it is used.)
        if (c.docs.some((d) => d.voided || d.forgery?.kind === 'microprint' || d.forgery?.kind === 'ink')) continue;
        shift.index = shift.queue.indexOf(c);
        n++;
        if (threadRoute(shift, c)) ok++;
      }
    }
    expect(n).toBeGreaterThan(10);
    expect(ok / n).toBeGreaterThanOrEqual(0.95);
  });
});
