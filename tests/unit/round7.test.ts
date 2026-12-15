/**
 * Round 7 (docs/DESK_REDESIGN.md §13): the window's everyday business is two papers — the bearer's
 * Identity Booklet and one Permit (Residence, Work, Visitation, Provision), each its own colour, each with
 * its own condition printed along its foot. A thread from CONDITIONS checks it; the booklet is the
 * authority, so a disagreement between the two is the permit's fault.
 */
import { describe, expect, it } from 'vitest';
import { buildContent } from '../../src/content/loader';
import { contentFiles } from '../../src/content/sources';
import { Game } from '../../src/sim/game';
import { defaultFamily } from '../../src/sim/state';
import { Rng } from '../../src/sim/rng/rng';
import { acceptedActions } from '../../src/sim/cases/verdict';
import { contestable, scoreSlip } from '../../src/sim/cases/slip';
import { requestDoc } from '../../src/sim/cases/analyze';
import { threadRoute } from '../../src/sim/cases/solve';
import { handbookShows } from '../../src/sim/cases/handbook';
import { ageOn, isPermitForm, PERMIT_FROM_DAY, underAge, visitDays, visitTooLong, type PermitForm } from '../../src/sim/cases/permits';
import { parseOfficial } from '../../src/sim/calendar/calendar';
import { routesFor } from '../../src/sim/story/audit';
import type { XRef } from '../../src/sim/cases/crossref';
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

function caseWith(seed: string, form: PermitForm, outcome: 'APPROVE' | 'AMEND' | 'REJECT' | 'REFER', error: string | undefined, day = 12) {
  const g = Game.newGame(content, seed, defaultFamily());
  g.debugJumpToDay(day, 'Desk');
  const s = g.startShift();
  const c = g.generator.generate(new Rng(`${seed}:${error}`), day, 2, { form, outcome, error });
  serve(s, c);
  return { g, s, c, permit: requestDoc(c)!, booklet: c.docs.find((d) => d.type === 'id_booklet')! };
}

describe('the permits', () => {
  it('reads ages and visits the way the Handbook says', () => {
    expect(ageOn({ y: 372, m: 3, d: 2 }, { y: 388, m: 3, d: 2 })).toBe(16);
    expect(ageOn({ y: 372, m: 3, d: 3 }, { y: 388, m: 3, d: 2 })).toBe(15);
    expect(underAge('3.III.372', { y: 388, m: 3, d: 2 })).toEqual({ age: 15, under: true });
    expect(visitDays(parseOfficial('3.III.388')!, parseOfficial('16.III.388')!)).toBe(14);
    expect(visitTooLong('3.III.388', '16.III.388')).toEqual({ days: 14, tooLong: false });
    expect(visitTooLong('25.III.388', '9.IV.388')).toEqual({ days: 16, tooLong: true });
  });

  it('everyday cases are a booklet and one permit, each kind from its own day', () => {
    for (const seed of ['R7A', 'R7B']) {
      const g = Game.newGame(content, seed, defaultFamily());
      for (let day = 1; day <= 35; day++) {
        g.state.day = day;
        const plan = g.planFor();
        for (const c of plan.cases.filter((x) => !x.authored)) {
          expect(isPermitForm(c.form), `day ${day} ${c.form}`).toBe(true);
          expect(day, `${c.form} before its day`).toBeGreaterThanOrEqual(PERMIT_FROM_DAY[c.form as PermitForm]);
          // (A property sale brings its deed; a census day's ration permit, the enumerator's return.)
          // (Round 18: a paper a notice demands rides along in the pocket.)
          expect(c.docs.filter((d) => d.type !== c.demand?.paper).length, `day ${day} ${c.id}`).toBeLessThanOrEqual(c.form === 'DR' || c.docs.some((d) => d.type === 'census_return') ? 3 : 2);
          expect(c.docs[0]!.type).toMatch(/^permit_/);
        }
      }
    }
  });

  it('every permit kind has its page in the Handbook from the day it comes', () => {
    for (const [form, day] of Object.entries(PERMIT_FROM_DAY)) {
      // (A property sale has no printed condition: its law is Law 7, a page of its own.)
      if (form === 'DR') continue;
      const page = content.rules.find((r) => r.permit === form)!;
      expect(page, form).toBeDefined();
      expect(page.from).toBe(day);
      expect(content.docTypeById.get(requestDoc({ form: form as PermitForm, docs: [{ id: 'x', type: `permit_${{ RP: 'residence', WP: 'work', VP: 'visit', PP: 'provision', DL: 'dog' }[form as Exclude<PermitForm, 'DR'>]}`, roles: {}, values: {}, stamps: [] }] })!.type)?.condition).toBeDefined();
    }
  });

  it('a permit that disagrees with the booklet is the permit’s fault; the slip takes the booklet’s word', () => {
    for (const error of ['permit-name', 'permit-ledgerNo', 'permit-birth']) {
      const { g, s, c, permit, booklet } = caseWith(`R7N-${error}`, 'RP', 'AMEND', error);
      expect(acceptedActions(c)).toEqual(['CONTEST']);
      const issue = contestable(c)[0]!;
      expect(issue.wrong?.startsWith(permit.id)).toBe(true);
      const key = issue.wrong!.split('.')[1]!;
      expect(s.thread(field(permit.id, key), field(booklet.id, key))!.result).toBe('mismatch');
      const opt = s.contestOptions().find((o) => o.slip.field === issue.wrong)!;
      expect(opt.slip.value).toBe(booklet.values[key]);
      expect(scoreSlip(c, opt.slip, s.deskDocs(), s.currentThreads()).result).toBe('full');
      expect(routesFor(g, c, issue).length).toBeGreaterThanOrEqual(2);
    }
  });

  it('each permit’s own condition: broken, shown by a thread from CONDITIONS, contested EXACT, two routes', () => {
    const cases: [PermitForm, string, (p: { id: string }, b: { id: string }) => XRef][] = [
      ['RP', 'res-from', (_p, b) => field(b.id, 'district')],
      ['PP', 'prov-district', (_p, b) => field(b.id, 'district')],
      ['WP', 'underage', (_p, b) => field(b.id, 'birth')],
      ['VP', 'visit-long', (p) => field(p.id, 'expiry')],
    ];
    for (const [form, error, other] of cases) {
      const { g, s, c, permit, booklet } = caseWith(`R7C-${form}`, form, 'REJECT', error);
      expect(acceptedActions(c), form).toEqual(['CONTEST']);
      const issue = contestable(c)[0]!;
      const t = s.thread(field(permit.id, '_cond'), other(permit, booklet))!;
      expect(t.result, `${form}: ${t.text}`).toBe('mismatch');
      // The card never offers the printed condition as the wrong entry.
      expect(s.contestOptions().some((o) => o.slip.field.endsWith('._cond'))).toBe(false);
      const opt = s.contestOptions()[0]!;
      expect(scoreSlip(c, opt.slip, s.deskDocs(), s.currentThreads()).result, `${form} ${opt.slip.field}`).toBe('full');
      expect(routesFor(g, c, issue).length, form).toBeGreaterThanOrEqual(2);
      expect(threadRoute(s, c), form).not.toBeNull();
      // The permit's Handbook page checks the same thing.
      const page = content.rules.find((r) => r.permit === form)!;
      expect(s.thread(rule(page.id), other(permit, booklet))!.result, `${form} page`).toBe('mismatch');
    }
  });

  it('near misses are not faults: a sixteen-year-old may work, a fourteen-day visit is a visit', () => {
    let young = 0,
      fourteen = 0;
    const g = Game.newGame(content, 'R7NEAR', defaultFamily());
    g.debugJumpToDay(12, 'Desk');
    const s = g.startShift();
    for (let i = 0; i < 400 && (young < 3 || fourteen < 3); i++) {
      const form = i % 2 ? 'WP' : 'VP';
      const c = g.generator.generate(new Rng(`near${i}`), 12, 2, { form, outcome: 'APPROVE' });
      if (!c.herrings?.some((h) => h === 'work-young' || h === 'visit-fourteen')) continue;
      serve(s, c);
      const permit = requestDoc(c)!;
      const booklet = c.docs.find((d) => d.type === 'id_booklet')!;
      expect(acceptedActions(c)).toEqual(['RECORD']);
      const t = form === 'WP' ? s.thread(field(permit.id, '_cond'), field(booklet.id, 'birth')) : s.thread(field(permit.id, 'from'), field(permit.id, 'expiry'));
      expect(t!.result, t!.text).toBe('match');
      if (form === 'WP') young++;
      else fourteen++;
    }
    expect(young).toBeGreaterThanOrEqual(3);
    expect(fourteen).toBeGreaterThanOrEqual(3);
  });

  it('a booklet marked Q goes in the tray; in the weeks the memo says so, it is recorded as it stands', () => {
    const { c, booklet } = caseWith('R7Q', 'RP', 'REFER', 'qclass-id', 3);
    expect(booklet.values.class).toBe('Q');
    expect(acceptedActions(c)).toEqual(['TRAY']);
    const plain = caseWith('R7G', 'RP', 'APPROVE', undefined, 3);
    expect(plain.booklet.values.class).toBeUndefined();
  });

  it('day 1 teaches with permits: record, contest the permit, an expired booklet, and a Q for the tray', () => {
    const g = Game.newGame(content, 'R7D1', defaultFamily());
    g.state.day = 1;
    const authored = g.planFor().cases.filter((c) => c.authored?.startsWith('d1.'));
    expect(authored.map((c) => c.form)).toEqual(['RP', 'RP', 'RP', 'RP']);
    expect(authored.map((c) => acceptedActions(c)[0])).toEqual(['RECORD', 'CONTEST', 'CONTEST', 'TRAY']);
  });

  it('the Handbook shows a story form’s pages only on a day one comes', () => {
    const l12 = content.ruleById.get('req.l12')!;
    expect(handbookShows(l12, new Set(['RP', 'WP']))).toBe(false);
    expect(handbookShows(l12, new Set(['RP', 'L-12']))).toBe(true);
    expect(handbookShows(content.ruleById.get('permit.visit')!, new Set(['RP']))).toBe(true);
    expect(handbookShows(content.ruleById.get('core.expiry')!, new Set())).toBe(true);
    expect(handbookShows(content.ruleById.get('herring.married')!, new Set(['RP']))).toBe(false);
  });
});
