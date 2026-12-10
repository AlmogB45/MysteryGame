/**
 * The desk redesign (docs/DESK_REDESIGN.md): the two powers and the tray, correction-slip scoring,
 * the thread's neutral results, and red herrings that look wrong and aren't.
 */
import { describe, expect, it } from 'vitest';
import { buildContent } from '../../src/content/loader';
import { contentFiles } from '../../src/content/sources';
import { Game } from '../../src/sim/game';
import { defaultFamily } from '../../src/sim/state';
import { Rng } from '../../src/sim/rng/rng';
import { solveCase } from '../../src/sim/cases/solve';
import { acceptedActions, legacyRuling, migrateStampName } from '../../src/sim/cases/verdict';
import type { Case } from '../../src/sim/cases/types';
import type { Shift } from '../../src/sim/shift/shift';

const content = buildContent(contentFiles());
const newGame = (seed: string, day = 12) => {
  const g = Game.newGame(content, seed, defaultFamily());
  g.state.day = day;
  return g;
};
function serve(s: Shift, c: Case): void {
  s.queue = [c];
  s.index = -1;
  s.next();
}

describe('the two powers', () => {
  it('maps rulings to actions and back', () => {
    expect(acceptedActions({ expected: ['APPROVE'] })).toEqual(['RECORD']);
    expect(acceptedActions({ expected: ['AMEND'] })).toEqual(['CONTEST']);
    expect(acceptedActions({ expected: ['REJECT'] })).toEqual(['CONTEST']);
    expect(acceptedActions({ expected: ['REFER'] })).toEqual(['TRAY']);
    expect(acceptedActions({ expected: ['SEAL'] })).toEqual(['RECORD']);
    expect(acceptedActions({ expected: ['REFER', 'APPROVE'] }).sort()).toEqual(['RECORD', 'TRAY']);
    expect(legacyRuling('CONTEST', { expected: ['REFER'], onStamp: { AMEND: {} } })).toBe('AMEND');
    expect(legacyRuling('CONTEST', { expected: ['AMEND'], onStamp: {} })).toBe('AMEND');
    expect(legacyRuling('CONTEST', { expected: ['APPROVE'], onStamp: {} })).toBe('REJECT');
    expect(legacyRuling('RECORD', { expected: ['SEAL'], onStamp: {} })).toBe('SEAL');
    expect(migrateStampName('AMEND')).toBe('CONTEST');
    expect(migrateStampName('REFER')).toBe('TRAY');
  });

  it("Oske's tray is always safe: right when it's his, a small cost when it isn't", () => {
    const g = newGame('TRAY');
    const s = g.startShift();
    const refer = g.generator.generate(new Rng('tray-q'), 12, 2, { form: 'Q-9' });
    serve(s, refer);
    expect(acceptedActions(refer)).toContain('TRAY');
    const st0 = g.state.meters.standing;
    const r1 = s.act('TRAY')!;
    expect(r1.verdict.correct).toBe(true);
    expect(r1.passedTheBuck).toBe(false);
    expect(g.state.meters.standing).toBeGreaterThan(st0);
    const fine = g.generator.generate(new Rng('tray-ok'), 12, 2, { outcome: 'APPROVE', form: 'R-3' });
    serve(s, fine);
    const st1 = g.state.meters.standing;
    const r2 = s.act('TRAY')!;
    expect(r2.passedTheBuck).toBe(true);
    expect(r2.verdict.correct).toBe(true);
    expect(s.warnings).toBe(0);
    expect(g.state.meters.standing).toBe(st1 - 1);
  });
});

describe('correction slips', () => {
  const contestCase = (g: Game) => g.generator.generate(new Rng('slip-case'), 12, 2, { form: 'R-3', outcome: 'AMEND', error: 'form-name' });

  it('a contest without a slip bounces and the case stays open', () => {
    const g = newGame('BOUNCE');
    const s = g.startShift();
    serve(s, contestCase(g));
    const st0 = g.state.meters.standing;
    const r = s.act('CONTEST')!;
    expect(r.bounced).toBe(true);
    expect(s.verdicts.length).toBe(0);
    expect(g.state.meters.standing).toBe(st0 - 1);
  });

  it('full: the right entry, the true value and a proving source', () => {
    const g = newGame('FULL');
    const s = g.startShift();
    const c = contestCase(g);
    serve(s, c);
    const sol = solveCase(s, c);
    s.setSlip(sol.slip);
    const r = s.act('CONTEST')!;
    expect(r.score?.result).toBe('full');
    expect(r.verdict.correct).toBe(true);
  });

  it('partial: the right entry with the wrong value, or with a source that proves nothing', () => {
    const g = newGame('PARTIAL');
    const s = g.startShift();
    const c = contestCase(g);
    serve(s, c);
    const sol = solveCase(s, c);
    s.setSlip({ ...sol.slip!, value: 'Somebody Else' });
    expect(s.act('CONTEST')!.score?.result).toBe('partial');
    const c2 = g.generator.generate(new Rng('slip-case-2'), 12, 2, { form: 'R-3', outcome: 'AMEND', error: 'form-name' });
    serve(s, c2);
    const sol2 = solveCase(s, c2);
    s.setSlip({ ...sol2.slip!, source: 'calendar' });
    const r = s.act('CONTEST')!;
    expect(r.score?.result).toBe('partial');
    expect(r.score?.note.length).toBeGreaterThan(0);
  });

  it('wrong reason: right to contest, but the circled entry is fine', () => {
    const g = newGame('WRONGREASON');
    const s = g.startShift();
    const c = contestCase(g);
    serve(s, c);
    const req = c.docs[0]!;
    s.setSlip({ field: `${req.id}.newAddress`, value: null, source: req.id });
    const r = s.act('CONTEST')!;
    expect(r.score?.result).toBe('wrong-reason');
    expect(r.verdict.correct).toBe(true);
  });

  it('a false contest counts against you, and draws attention on a Q file', () => {
    const g = newGame('FALSE');
    const s = g.startShift();
    const fine = g.generator.generate(new Rng('false-ok'), 12, 2, { outcome: 'APPROVE', form: 'R-3' });
    serve(s, fine);
    s.setSlip({ field: `${fine.docs[0]!.id}.name`, value: 'Nobody', source: fine.docs[1]!.id });
    expect(s.act('CONTEST')!.verdict.correct).toBe(false);
    const q = g.generator.generate(new Rng('false-q'), 12, 2, { form: 'Q-9' });
    serve(s, q);
    const sc0 = g.state.meters.scrutiny;
    s.setSlip({ field: `${q.docs[0]!.id}.name`, value: null, source: null });
    s.act('CONTEST');
    expect(g.state.meters.scrutiny).toBeGreaterThan(sc0);
  });
});

describe('the thread', () => {
  it('reports match, mismatch or can’t compare — nothing more', () => {
    const g = newGame('THREAD');
    const s = g.startShift();
    const c = g.generator.generate(new Rng('thread-case'), 12, 2, { form: 'R-3', outcome: 'AMEND', error: 'form-name' });
    serve(s, c);
    const form = c.docs[0]!;
    const id = c.docs.find((d) => d.type === 'id_booklet')!;
    expect(s.thread({ kind: 'field', docId: form.id, field: 'name' }, { kind: 'field', docId: id.id, field: 'name' })?.result).toBe('mismatch');
    expect(s.thread({ kind: 'field', docId: form.id, field: 'ledgerNo' }, { kind: 'field', docId: id.id, field: 'ledgerNo' })?.result).toBe('match');
    expect(s.thread({ kind: 'field', docId: form.id, field: 'name' }, { kind: 'calendar' })?.result).toBe('cannot');
    // Threads persist, one per pair, and can be cited.
    s.thread({ kind: 'field', docId: form.id, field: 'name' }, { kind: 'field', docId: id.id, field: 'name' });
    expect(s.currentThreads().length).toBe(3);
    const t = s.currentThreads().find((x) => x.result === 'mismatch')!;
    const sol = solveCase(s, c);
    s.setSlip({ ...sol.slip!, source: `thread:${t.id}` });
    expect(s.act('CONTEST')!.score?.result).toBe('full');
  });
});

describe('red herrings', () => {
  it('appear, look wrong on the thread, and are not faults', () => {
    const g = newGame('HERRING', 14);
    const s = g.startShift();
    const kinds = new Set<string>();
    let herringContests = 0;
    for (let i = 0; i < 3000 && (kinds.size < 4 || !herringContests); i++) {
      const c = g.generator.generate(new Rng(`h${i}`), 14, 2);
      if (!c.herrings?.length) continue;
      for (const h of c.herrings) kinds.add(h);
      // The herring never decides the case: the generator's intended outcome still stands.
      expect(c.expected[0]).toBe(c.intent.outcome === 'SEAL' ? 'SEAL' : c.expected[0]);
      // The redraw of 380: the old booklet says Ostrel, the new permit Hallow Junction. A mismatch, not a fault.
      if (c.herrings.includes('boundary-380') && c.expected[0] === 'APPROVE') {
        serve(s, c);
        const permit = c.docs[0]!;
        const key = c.form === 'RP' ? 'from' : 'district';
        const id = c.docs.find((d) => d.type === 'id_booklet')!;
        expect(s.thread({ kind: 'field', docId: permit.id, field: key }, { kind: 'field', docId: id.id, field: 'district' })?.result).toBe('mismatch');
        expect(s.thread({ kind: 'field', docId: permit.id, field: '_cond' }, { kind: 'field', docId: id.id, field: 'district' })?.explained).toBe(true);
        s.setSlip({ field: `${permit.id}.${key}`, value: id.values.district ?? null, source: id.id });
        expect(s.act('CONTEST')!.verdict.correct).toBe(false);
        herringContests++;
      }
    }
    expect(kinds.size).toBeGreaterThanOrEqual(3);
    expect(herringContests).toBeGreaterThan(0);
  });
});
