/**
 * Round 6 (docs/DESK_REDESIGN.md §12): the Clerk's Handbook and its CROSS-REFERENCE button. A page of the
 * Handbook is one end of a thread: the map of Anselbury against a place on a paper, the Ledger prefixes
 * against a Ledger number, a sanction against a date of birth. Each new fault the Handbook shows is
 * generated, judged by the analyzer, reachable by one thread, and has two routes to its proof.
 */
import { describe, expect, it } from 'vitest';
import { buildContent } from '../../src/content/loader';
import { contentFiles } from '../../src/content/sources';
import { Game } from '../../src/sim/game';
import { requestDoc } from '../../src/sim/cases/analyze';
import { defaultFamily } from '../../src/sim/state';
import { Rng } from '../../src/sim/rng/rng';
import { acceptedActions } from '../../src/sim/cases/verdict';
import { scoreSlip } from '../../src/sim/cases/slip';
import { refValue, type XRef } from '../../src/sim/cases/crossref';
import { threadRoute } from '../../src/sim/cases/solve';
import { difference } from '../../src/sim/cases/compare';
import { barApplies, mapPlaces, onMap, prefixOf, withPrefix } from '../../src/sim/cases/handbook';
import { routesFor } from '../../src/sim/story/audit';
import { contestable } from '../../src/sim/cases/slip';
import type { Case } from '../../src/sim/cases/types';
import type { Shift } from '../../src/sim/shift/shift';

const content = buildContent(contentFiles());
const field = (docId: string, f: string): XRef => ({ kind: 'field', docId, field: f });
const rule = (ruleId: string): XRef => ({ kind: 'rule', ruleId });

function serve(s: Shift, c: Case): void {
  s.queue = [c];
  s.index = -1;
  s.next();
}

/** A generated case with this fault, served at a fresh shift on `day`. */
function caseWith(seed: string, form: Case['form'], outcome: 'APPROVE' | 'AMEND' | 'REJECT', error: string | undefined, day = 12) {
  const g = Game.newGame(content, seed, defaultFamily());
  g.debugJumpToDay(day, 'Desk');
  const s = g.startShift();
  const c = g.generator.generate(new Rng(`${seed}:${error}`), day, 2, { form, outcome, error });
  serve(s, c);
  const booklet = c.docs.find((d) => d.type === 'id_booklet')!;
  return { g, s, c, req: requestDoc(c)!, booklet };
}

describe('the Handbook pages', () => {
  it('are in force: the map and the prefixes from day 1, the Coal Order from day 6, the Elders’ Dole from day 11', () => {
    const ids = (day: number) => content.rules.filter((r) => r.from <= day && (r.until === undefined || day <= r.until)).map((r) => r.id);
    expect(ids(1)).toEqual(expect.arrayContaining(['hb.map', 'hb.prefixes']));
    expect(ids(5)).not.toContain('bar.coal');
    expect(ids(6)).toContain('bar.coal');
    expect(ids(11)).toContain('bar.dole');
    // Every rule has its fact in one line.
    expect(content.rules.filter((r) => !r.short).map((r) => r.id)).toEqual([]);
  });

  it('the map is the seven listed districts; Upper Ostrel is on none', () => {
    expect(mapPlaces(content)).toHaveLength(7);
    expect(onMap(content, 'hallow junction')).toBe(true);
    expect(onMap(content, 'Upper Ostrel')).toBe(false);
    expect(onMap(content, 'Ostrelford')).toBe(false);
  });

  it('a number under the wrong letters is a clerical slip; prefixes read and rewrite', () => {
    expect(prefixOf('KM 3318-2049')).toBe('KM');
    expect(withPrefix('KM 3318-2049', 'OS')).toBe('OS 3318-2049');
    expect(difference('ledgerNo', 'SM 3318-2049', 'KM 3318-2049')).toBe('clerical');
    expect(difference('ledgerNo', 'KM 3318-2094', 'KM 3318-2049')).toBe('clerical');
    expect(difference('ledgerNo', 'KM 1111-2049', 'KM 3318-2049')).toBe('substantive');
  });

  it('a sanction bars by form, years and district', () => {
    const coal = content.ruleById.get('bar.coal')!;
    expect(barApplies(content, coal, 'RP', { d: 1, m: 1, y: 355 }, 'Kessmoor')).toBe(true);
    expect(barApplies(content, coal, 'RP', { d: 1, m: 1, y: 371 }, 'Kessmoor')).toBe(false);
    expect(barApplies(content, coal, 'RP', { d: 1, m: 1, y: 355 }, 'Ostrel')).toBe(false);
    expect(barApplies(content, coal, 'WP', { d: 1, m: 1, y: 355 }, 'Kessmoor')).toBe(false);
  });
});

describe('cross-referencing a page', () => {
  it('the map against a booklet’s district: MATCH for a real district', () => {
    const { s, booklet } = caseWith('HB1', 'RP', 'APPROVE', undefined);
    const t = s.thread(rule('hb.map'), field(booklet.id, 'district'))!;
    expect(t.result).toBe('match');
    expect(t.text).toMatch(/is on the map of Anselbury/);
  });

  it('the map against something that is not a place: can’t compare, and says why', () => {
    const { s, booklet } = caseWith('HB2', 'RP', 'APPROVE', undefined);
    const t = s.thread(rule('hb.map'), field(booklet.id, 'name'))!;
    expect(t.result).toBe('cannot');
    expect(t.text).toMatch(/places/);
  });

  it('a town on no map: generated, contested, shown by the map in one thread, and by the Ledger too', () => {
    for (const [seed, form] of [['HB3', 'RP'], ['HB4', 'PP'], ['HB5', 'VP'], ['HB5b', 'WP']] as const) {
      const { g, s, c } = caseWith(seed, form, 'REJECT', 'unknown-place');
      expect(acceptedActions(c), `${form}`).toEqual(['CONTEST']);
      const issue = contestable(c)[0]!;
      expect(issue.kind).toBe('unknown-place');
      const [docId, key] = issue.wrong!.split('.') as [string, string];
      const t = s.thread(rule('hb.map'), field(docId, key))!;
      expect(t.result).toBe('mismatch');
      expect(t.text).toMatch(/on no map of Anselbury/);
      const opt = s.contestOptions().find((o) => o.slip.field === issue.wrong)!;
      expect(scoreSlip(c, opt.slip, s.deskDocs(), s.currentThreads()).result).toBe('full');
      expect(routesFor(g, c, issue).length).toBeGreaterThanOrEqual(2);
      expect(threadRoute(s, c)).not.toBeNull();
    }
  });

  it('a number under the wrong district’s letters: the prefix table shows it and fills the slip with the right number', () => {
    // The permit's number under the wrong letters (the booklet, the authority, has them right).
    const { g, s, c, req } = caseWith('HB6', 'RP', 'AMEND', 'permit-prefix');
    expect(acceptedActions(c)).toEqual(['CONTEST']);
    const issue = contestable(c)[0]!;
    expect(issue.wrong).toBe(`${req.id}.ledgerNo`);
    expect(issue.sources).toContain('rule:hb.prefixes');
    const t = s.thread(rule('hb.prefixes'), field(req.id, 'ledgerNo'))!;
    expect(t.result).toBe('mismatch');
    expect(refValue(content, c, s.deskDocs(), rule('hb.prefixes'), s.plan.date, field(req.id, 'ledgerNo'))).toBe(issue.truth);
    const opt = s.contestOptions().find((o) => o.slip.field === issue.wrong)!;
    expect(opt.slip.value).toBe(issue.truth);
    expect(scoreSlip(c, opt.slip, s.deskDocs(), s.currentThreads()).result).toBe('full');
    expect(routesFor(g, c, issue).length).toBeGreaterThanOrEqual(2);
  });

  it('a right number: the prefix table agrees', () => {
    const { s, booklet } = caseWith('HB7', 'RP', 'APPROVE', undefined);
    expect(s.thread(rule('hb.prefixes'), field(booklet.id, 'ledgerNo'))!.result).toBe('match');
  });

  it('the Coal Order against a Kessmoor collier’s date of birth: barred, contested in one thread', () => {
    const { g, s, c, req, booklet } = caseWith('HB8', 'RP', 'REJECT', 'barred', 8);
    expect(acceptedActions(c)).toEqual(['CONTEST']);
    const issue = contestable(c)[0]!;
    expect(issue.kind).toBe('barred');
    expect(booklet.values.district).toBe('Kessmoor');
    for (const end of [field(req.id, 'birth'), field(booklet.id, 'birth')]) {
      const t = s.thread(rule('bar.coal'), end)!;
      expect(t.result).toBe('mismatch');
      expect(t.text).toMatch(/barred by The Coal Order/);
    }
    const opt = s.contestOptions().find((o) => o.slip.field === issue.wrong)!;
    expect(scoreSlip(c, opt.slip, s.deskDocs(), s.currentThreads()).result).toBe('full');
    expect(routesFor(g, c, issue).length).toBeGreaterThanOrEqual(2);
  });

  it('the Elders’ Dole bars an old Fennick holder’s Provision Permit', () => {
    const { s, c, req } = caseWith('HB9', 'PP', 'REJECT', 'barred', 12);
    expect(contestable(c)[0]!.kind).toBe('barred');
    expect(s.thread(rule('bar.dole'), field(req.id, 'birth'))!.result).toBe('mismatch');
  });

  it('a sanction on another form, or on someone it does not cover, agrees', () => {
    const { s, req } = caseWith('HB10', 'RP', 'APPROVE', undefined, 12);
    expect(s.thread(rule('bar.dole'), field(req.id, 'birth'))!.result).toBe('match');
  });
});
