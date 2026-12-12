/**
 * Round 9 (docs/ROUND9.md): the window in the office's own lore (the Closing Act), why papers come wrong,
 * a mechanic for every working day, and the Customs House after hours.
 */
import { describe, expect, it } from 'vitest';
import { buildContent } from '../../src/content/loader';
import { contentFiles } from '../../src/content/sources';
import { Game } from '../../src/sim/game';
import { defaultFamily } from '../../src/sim/state';
import { Rng } from '../../src/sim/rng/rng';
import { acceptedActions } from '../../src/sim/cases/verdict';
import { analyzeCase, closedHolder, requestDoc } from '../../src/sim/cases/analyze';
import type { Case } from '../../src/sim/cases/types';
import type { Shift } from '../../src/sim/shift/shift';
import { TUNING } from '../../src/sim/tuning';

const content = buildContent(contentFiles());

function serve(s: Shift, c: Case): void {
  s.queue = [c];
  s.index = -1;
  s.next();
}

function closedCase(seed: string, day: number) {
  const g = Game.newGame(content, seed, defaultFamily());
  g.debugJumpToDay(day, 'Desk');
  const s = g.startShift();
  const c = g.generator.generate(new Rng(`${seed}:closed`), day, 2, { form: 'RP', outcome: 'REFER', error: 'closed-number' });
  serve(s, c);
  return { g, s, c };
}

describe('the Closing Act: why permits come to Closed Records', () => {
  it('the Handbook says why, what a stamp does, and why papers come wrong — pages to read, not to cross-reference', () => {
    for (const id of ['duty.closing', 'duty.stamps', 'duty.why']) {
      const r = content.rules.find((x) => x.id === id)!;
      expect(r, id).toBeDefined();
      expect(r.lore).toBe(true);
      expect(r.short).toBeTruthy();
    }
  });

  it('a closed number is a dead person’s number in a living booklet: Oske’s tray, from day 5', () => {
    for (const seed of ['R9CA', 'R9CB', 'R9CC']) {
      const { g, c } = closedCase(seed, 6);
      const booklet = c.docs.find((d) => d.type === 'id_booklet')!;
      const dead = closedHolder(g.analysisContext(), booklet.values.ledgerNo!, c.subjectId);
      expect(dead, seed).not.toBeNull();
      expect(dead!.status).toBe('dead');
      expect(dead!.qclass).toBe(true);
      // The names are the bearer's own: only the Ledger shows it.
      expect(booklet.values.name).toBe(requestDoc(c)!.values.name);
      expect(booklet.values.ledgerNo).toBe(requestDoc(c)!.values.ledgerNo);
      expect(c.expected).toEqual(['REFER']);
      expect(c.issues.map((i) => i.kind)).toEqual(['closed-number']);
      expect(acceptedActions(c)).toEqual(['TRAY']);
    }
  });

  it('the check itself is allowed: looking up the bearer’s number costs no Scrutiny, even under the Q memo', () => {
    const { g, s, c } = closedCase('R9CQ', 10);
    g.setFlag('qQueriesForbidden', true);
    const before = g.state.meters.scrutiny;
    const no = c.docs.find((d) => d.type === 'id_booklet')!.values.ledgerNo!;
    const res = s.query({ ledgerNo: no });
    expect(res.records.some((r) => r.status === 'dead' && r.qclass)).toBe(true);
    expect(g.state.meters.scrutiny).toBe(before);
    // …but looking into a closed name by itself is still the memo's business.
    const name = `${res.records[0]!.given} ${res.records[0]!.surname}`;
    s.query({ name });
    expect(g.state.meters.scrutiny).toBe(before + TUNING.scrutiny.qclassQuery);
  });

  it('day 5 brings one, with the memo that explains it', () => {
    const g = Game.newGame(content, 'R9D5', defaultFamily());
    g.debugJumpToDay(5, 'Desk');
    const plan = g.planFor();
    const c = plan.cases.find((x) => x.authored === 'd5.closed' || x.id.startsWith('d5.closed'));
    expect(c).toBeDefined();
    expect(c!.expected).toEqual(['REFER']);
    expect(plan.script?.shiftIntro).toBe('oske.d5.intro');
    expect(analyzeCase(c!, g.analysisContext(), { handbook: true }).issues[0]?.kind).toBe('closed-number');
  });

  it('asked about it, a bearer says why the papers are wrong, in words that fit the fault', () => {
    // A closed number shows no mismatch: ASK is where its story is told.
    const { c } = closedCase('R9WHY', 8);
    expect(content.petitionerLines.motive['closed-number']).toContain(c.petitioner!.ask[0]);
    // A slip of the pen: QUESTION the mismatch, and hear about the tired clerk who made it.
    const g = Game.newGame(content, 'R9WHY2', defaultFamily());
    g.debugJumpToDay(8, 'Desk');
    const s = g.startShift();
    const p = g.generator.generate(new Rng('R9WHY2:name'), 8, 2, { form: 'WP', outcome: 'AMEND', error: 'permit-name' });
    serve(s, p);
    const booklet = p.docs.find((d) => d.type === 'id_booklet')!;
    s.thread({ kind: 'field', docId: requestDoc(p)!.id, field: 'name' }, { kind: 'field', docId: booklet.id, field: 'name' });
    const th = s.unasked().pop()!;
    expect(content.petitionerLines.motive['permit-name']).toContain(s.question(th.id));
  });

  it('nobody under sixty speaks as the elderly do', () => {
    const g = Game.newGame(content, 'R9AGE', defaultFamily());
    for (let day = 2; day <= 12; day++) {
      g.state.day = day;
      for (const c of g.planFor().cases) {
        if (c.petitioner?.personality !== 'elderly') continue;
        const born = c.docs.find((d) => d.type === 'id_booklet')?.values.birth;
        if (!born) continue;
        expect(388 - Number(born.split('.').pop())).toBeGreaterThanOrEqual(59);
      }
    }
  });
});
