/**
 * Round 18 (docs/ROUND18.md): photographs torn out, a lookalike's, put back; notices that change the day — papers
 * handed over only at ASK, permits for the tray, bearers to look up — and the hall full of the people they are about.
 */
import { describe, expect, it } from 'vitest';
import { buildContent } from '../../src/content/loader';
import { contentFiles } from '../../src/content/sources';
import { Game } from '../../src/sim/game';
import { defaultFamily } from '../../src/sim/state';
import { Rng } from '../../src/sim/rng/rng';
import type { Case } from '../../src/sim/cases/types';
import type { Shift } from '../../src/sim/shift/shift';
import type { XRef } from '../../src/sim/cases/crossref';
import { scoreSlip } from '../../src/sim/cases/slip';
import { solveCase } from '../../src/sim/cases/solve';

const content = buildContent(contentFiles());
const field = (docId: string, f: string): XRef => ({ kind: 'field', docId, field: f });

function serve(s: Shift, c: Case): void {
  s.queue = [c];
  s.index = -1;
  s.next();
}
function at(day: number, seed = 'R18') {
  const g = Game.newGame(content, seed, defaultFamily());
  g.debugJumpToDay(day, 'Desk');
  return { g, s: g.startShift() };
}
const gen = (g: Game, day: number, seed: string, form: string, outcome: string, error: string | null) =>
  g.generator.generate(new Rng(seed), day, 1, { form: form as never, outcome: outcome as never, error: error ?? undefined });

describe('photographs (D-092)', () => {
  for (const [error, day, text] of [
    ['photo-missing', 4, /torn out/],
    ['photo-lookalike', 8, /somebody else/],
    ['photo-resealed', 11, /does not meet/],
  ] as const) {
    it(`${error}: the photograph against the face is a mismatch, contested EXACT`, () => {
      const { g, s } = at(day);
      const c = gen(g, day, `ph-${error}`, 'RP', 'REJECT', error);
      expect(c.intent.error).toBe(error);
      serve(s, c);
      const book = c.docs.find((d) => d.type === 'id_booklet')!;
      const t = s.thread(field(book.id, '_photo'), { kind: 'face' })!;
      expect(t.result).toBe('mismatch');
      expect(t.text).toMatch(text);
      const o = s.contestOptions().find((x) => x.slip.field === `${book.id}._photo`)!;
      expect(scoreSlip(c, o.slip, s.deskDocs(), s.currentThreads()).result).toBe('full');
    });
  }
  it('a clean booklet’s photograph is the face at the window', () => {
    const { g, s } = at(11);
    const c = gen(g, 11, 'ph-clean', 'RP', 'APPROVE', null);
    serve(s, c);
    const book = c.docs.find((d) => d.type === 'id_booklet')!;
    expect(s.thread(field(book.id, '_photo'), { kind: 'face' })!.result).not.toBe('mismatch');
  });
});

describe('notices that change the day (D-093)', () => {
  it('every pinned notice says who, what to do, and its verb', () => {
    for (const r of content.rules.filter((x) => x.pin)) {
      expect(r.who, r.id).toBeTruthy();
      expect(r.do, r.id).toBeTruthy();
      expect(r.verb, r.id).toBeTruthy();
    }
  });

  it('a demanded paper is in the pocket until ASK; recording without asking is a mistake', () => {
    const { g, s } = at(3);
    const c = gen(g, 3, 'dm-clean', 'RP', 'APPROVE', null);
    // A Saltmere bearer on day 3 carries a Health Certificate.
    const cases = [c, ...Array.from({ length: 30 }, (_, i) => gen(g, 3, `dm${i}`, 'RP', 'APPROVE', null))].filter((x) => x.demand?.has);
    expect(cases.length).toBeGreaterThan(0);
    const k = cases[0]!;
    serve(s, k);
    expect(s.deskDocs().some((d) => d.type === 'health_cert')).toBe(false);
    expect(s.act('RECORD')!.verdict.correct).toBe(false);
    const { s: s2 } = at(3);
    serve(s2, k);
    const got = s2.askForPaper()!;
    expect(got.doc?.type).toBe('health_cert');
    expect(got.line.length).toBeGreaterThan(5);
    expect(s2.deskDocs().some((d) => d.type === 'health_cert')).toBe(true);
    expect(s2.act('RECORD')!.verdict.correct).toBe(true);
  });

  it('no paper to show: the notice tied to the permit, CONTESTED EXACT', () => {
    const { g, s } = at(3);
    const c = gen(g, 3, 'dm-missing', 'RP', 'REJECT', 'demand-missing');
    expect(c.intent.error).toBe('demand-missing');
    serve(s, c);
    const got = s.askForPaper()!;
    expect(got.doc).toBeNull();
    const permit = c.docs.find((d) => d.type.startsWith('permit_'))!;
    const t = s.thread({ kind: 'rule', ruleId: 'notice.saltmere-health' }, field(permit.id, '_form'))!;
    expect(t.result).toBe('mismatch');
    const o = s.contestOptions().find((x) => x.slip.field === `${permit.id}._form`)!;
    expect(scoreSlip(c, o.slip, s.deskDocs(), s.currentThreads()).result).toBe('full');
  });

  it('the paper out of date, or in someone else’s name, is shown by the calendar and the booklet', () => {
    const { g, s } = at(16);
    for (const [error, other] of [
      ['demand-expired', 'expiry'],
      ['demand-other', 'name'],
    ] as const) {
      const c = gen(g, 16, `dm-${error}`, 'WP', 'REJECT', error);
      expect(c.intent.error).toBe(error);
      serve(s, c);
      s.askForPaper();
      const paper = s.deskDocs().find((d) => d.type === 'engagement_letter')!;
      const book = c.docs.find((d) => d.type === 'id_booklet')!;
      const t = s.thread(field(paper.id, other), other === 'expiry' ? { kind: 'calendar' } : field(book.id, 'name'))!;
      expect(t.result).toBe('mismatch');
    }
  });

  it('the tray’s notice: those permits go to Oske', () => {
    const { g } = at(5);
    const c = gen(g, 5, 'tray', 'RP', 'REFER', 'notice-tray');
    expect(c.intent.error).toBe('notice-tray');
    expect(c.expected[0]).toBe('REFER');
    expect(g.population.byId.get(c.subjectId!)?.district).toBe('corrow');
  });

  it('a look-up day: recording a bearer unlooked-up is a mistake; a borrowed number is contested from the Ledger', () => {
    const { g, s } = at(10);
    const c = gen(g, 10, 'borrow', 'RP', 'REJECT', 'borrowed-number');
    expect(c.intent.error).toBe('borrowed-number');
    serve(s, c);
    expect(s.noticeSkipped(c)).toMatch(/looking the bearer up/);
    const sol = solveCase(s, c);
    expect(sol.action).toBe('CONTEST');
    expect(s.noticeSkipped(c)).toBeNull();
    const book = c.docs.find((d) => d.type === 'id_booklet')!;
    expect(sol.slip?.field.endsWith('.ledgerNo')).toBe(true);
    expect(sol.issue?.truth).not.toBe(book.values.ledgerNo);
  });

  it('while a notice stands, the hall fills with the people it is about (and not on other days)', () => {
    const share = (day: number) => {
      const g = Game.newGame(content, 'FOCUS', defaultFamily());
      g.debugJumpToDay(day, 'Desk');
      const cs = Array.from({ length: 40 }, (_, i) => g.director.extraCase(day, 'FOCUS', g.act, i)).filter((c) => !c.authored);
      return cs.filter((c) => g.population.byId.get(c.subjectId ?? '')?.district === 'saltmere').length / cs.length;
    };
    expect(share(3)).toBeGreaterThan(share(2) + 0.12);
  });
});
