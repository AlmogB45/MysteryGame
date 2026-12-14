/**
 * Round 16 (docs/ROUND16.md): the story streamlined (379, nine years, the Hall of Records), the clerk's booklet
 * (the Map, eight Laws, Notices), day notices that change the rules, property deeds, the Recording Act.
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
import { chapterOf } from '../../src/sim/rules/chapters';
import { familyDates } from '../../src/sim/family/family';
import { mergeParams, activeRules } from '../../src/sim/rules/rules';
import { isPermitForm, requestSpeech } from '../../src/sim/cases/permits';
import { requestDoc } from '../../src/sim/cases/analyze';

const content = buildContent(contentFiles());
const field = (docId: string, f: string): XRef => ({ kind: 'field', docId, field: f });
const rule = (ruleId: string): XRef => ({ kind: 'rule', ruleId });

function serve(s: Shift, c: Case): void {
  s.queue = [c];
  s.index = -1;
  s.next();
}

function at(day: number, seed = 'R16') {
  const g = Game.newGame(content, seed, defaultFamily());
  g.debugJumpToDay(day, 'Desk');
  const s = g.startShift();
  return { g, s };
}

describe('the story, nine years on', () => {
  it('the family went in 379, and the children were old enough to remember him', () => {
    const fam = { ...defaultFamily(), children: [{ given: 'A', sex: 'f' as const }, { given: 'B', sex: 'm' as const }, { given: 'C', sex: 'f' as const }] };
    for (const seed of ['F1', 'F2', 'F3', 'F4']) {
      const d = familyDates(seed, fam);
      expect(d.recordedDeath.y).toBe(379);
      const ages = d.childBirths.map((b) => 379 - b.y);
      expect(Math.max(...ages)).toBeGreaterThanOrEqual(12);
      expect(Math.min(...ages)).toBeGreaterThanOrEqual(6);
    }
  });

  it('no Closing Act, no Closed Records, no market in dead people’s booklets', () => {
    const text = JSON.stringify([...content.dialogues.values(), content.rules, [...content.circulars.values()]]);
    expect(text).not.toMatch(/Closing Act|Office of Closed Records|dead man's booklet/);
    expect(content.rules.some((r) => r.id === 'core.closed')).toBe(false);
    expect(content.rules.find((r) => r.id === 'duty.recording')?.title).toBe('The Recording Act');
  });

  it('the prologue is the Jubilee excursion: the draw, the note, the 6:10 that never came', () => {
    const p = ['prologue.ledgerman', 'prologue.door', 'prologue.door.after', 'prologue.lottery'].map((id) => content.dialogues.get(id)!.lines.map((l) => l.text).join(' ')).join(' ');
    expect(p).toMatch(/Jubilee/);
    expect(p).toMatch(/Belvedere Gardens/);
    expect(p).toMatch(/Wren cutting/);
    expect(p).toMatch(/weighed nothing like it should/);
  });
});

describe('the clerk’s booklet', () => {
  it('eight laws, each with its heading; the map and prefixes on the Map; notices apart', () => {
    for (let n = 1; n <= 8; n++) {
      const head = content.rules.find((r) => r.id === `law.${n}`)!;
      expect(head.law).toBe(n);
      expect(chapterOf(head)).toBe('Laws');
    }
    expect(chapterOf(content.rules.find((r) => r.check === 'map')!)).toBe('Map');
    expect(chapterOf(content.rules.find((r) => r.id === 'notice.varrow')!)).toBe('Notices');
    expect(chapterOf(content.rules.find((r) => r.id === 'core.photo')!)).toBe('Laws');
  });

  it('Oske’s tray is explained without a word about 379', () => {
    const q = content.rules.find((r) => r.id === 'core.q')!;
    expect(q.title).toBe('Matters above the counter');
    expect(`${q.short} ${q.text}`).not.toMatch(/379|Quieting|dead/);
  });
});

describe('day notices', () => {
  it('pinned for a day or two; a notice may change a permit’s own condition', () => {
    const pins = content.rules.filter((r) => r.pin);
    expect(pins.length).toBeGreaterThanOrEqual(10);
    for (const r of pins) expect(r.until, r.id).toBeDefined();
    expect(mergeParams(activeRules(content, 15)).workMin).toBe(15);
    expect(mergeParams(activeRules(content, 17)).workMin).toBe(16);
    expect(mergeParams(activeRules(content, 19)).visitMax).toBe(21);
    expect(mergeParams(activeRules(content, 32)).visitMax).toBe(7);
  });

  it('on the Apprentice Order a fifteen-year-old’s Work Permit is lawful (the card still says sixteen)', () => {
    const { g, s } = at(15, 'APP15');
    const c = g.generator.generate(new Rng('app15'), 15, 3, { form: 'WP', outcome: 'APPROVE', age: [15, 15] });
    expect(c.expected).toEqual(['APPROVE']);
    serve(s, c);
    const permit = c.docs[0]!;
    expect(s.thread(field(permit.id, '_cond'), field(permit.id, 'birth'))!.result).toBe('match');
  });

  it('a closure notice closes the way in', () => {
    const { g, s } = at(8, 'FEN');
    const c = g.generator.generate(new Rng('fen'), 8, 2, { form: 'VP', outcome: 'REJECT', error: 'quarantine' });
    expect(c.docs[0]!.values.visiting).toBe('Fennick');
    serve(s, c);
    expect(s.thread(rule('notice.fennick'), field(c.docs[0]!.id, 'visiting'))!.result).toBe('mismatch');
  });
});

describe('property and deeds (Law 7)', () => {
  it('a seller the Ledger does not know: look them up first, then the deed’s page catches it', () => {
    const { g, s } = at(12);
    const c = g.generator.generate(new Rng('deed1'), 12, 3, { form: 'DR', outcome: 'REJECT', error: 'deed-unknown' });
    expect(c.issues.map((i) => i.kind)).toEqual(['deed-unknown']);
    serve(s, c);
    const deed = c.docs.find((d) => d.type === 'deed')!;
    expect(s.thread(rule('deed.lawful'), field(deed.id, 'seller'))!.result).toBe('cannot');
    const found = s.query({ name: deed.values.seller! });
    expect(found.records.filter((r) => `${r.given} ${r.surname}` === deed.values.seller)).toHaveLength(0);
    expect(s.thread(rule('deed.lawful'), field(deed.id, 'seller'))!.result).toBe('mismatch');
    const opt = s.contestOptions().find((o) => o.slip.field === `${deed.id}.seller`)!;
    s.setSlip(opt.slip);
    const res = s.act('CONTEST')!;
    expect(res.verdict.correct).toBe(true);
    expect(res.score?.result).toBe('full');
  });

  it('a clean sale: the seller owns the house, the deed is witnessed and dated', () => {
    const { g, s } = at(12, 'R16CLEAN');
    const c = g.generator.generate(new Rng('deed-clean'), 12, 3, { form: 'DR', outcome: 'APPROVE' });
    expect(c.expected).toEqual(['APPROVE']);
    serve(s, c);
    const deed = c.docs.find((d) => d.type === 'deed')!;
    s.query({ name: deed.values.seller! });
    for (const k of ['seller', 'witness', 'deedDate']) expect(s.thread(rule('deed.lawful'), field(deed.id, k))!.result, k).toBe('match');
  });

  it('the other three faults', () => {
    for (const err of ['deed-not-owner', 'deed-unwitnessed', 'deed-postdated']) {
      const { g } = at(14 + (err.length % 3), `R16${err}`);
      const c = g.generator.generate(new Rng(err), g.day, 3, { form: 'DR', outcome: 'REJECT', error: err });
      expect(c.issues.map((i) => i.kind), err).toEqual([err]);
    }
  });
});

import { playDay } from './playthrough';

describe('how he finds out (phase 3)', () => {
  it('every anomaly comes, inside its window, on every save', () => {
    const anomalies = content.vignettes.filter((v) => v.anomaly);
    expect(anomalies.length).toBeGreaterThanOrEqual(8);
    for (const seed of ['AN1', 'AN2', 'AN3']) {
      const g = Game.newGame(content, seed, defaultFamily());
      const came = new Map<string, number>();
      while (g.day <= 32) {
        for (const c of g.planFor().cases) if (c.vignette) came.set(c.vignette, g.day);
        playDay(g);
        if (g.sleep().gameOver) break;
      }
      for (const v of anomalies) {
        const d = came.get(v.id);
        expect(d, `${seed} ${v.id}`).toBeDefined();
        expect(d!).toBeGreaterThanOrEqual(v.days[0]);
        expect(d!).toBeLessThanOrEqual(v.days[1]);
      }
    }
  });

  it('the tray’s letters grow plainer; none names 379 before it has been opened; the street preacher is right', () => {
    const letters = content.trayLetters;
    expect(letters.length).toBe(5);
    expect(letters[0]!.body).not.toMatch(/379/);
    expect(letters.map((l) => l.body).join(' ')).toMatch(/winter of 379|the fever/i);
    expect(content.doomsayers.size).toBeGreaterThanOrEqual(10);
    expect(content.doomsayers.get(8)!.text).toMatch(/WARD C/);
  });
});

describe('Oske’s letter is one of the day’s papers', () => {
  it('on its days it lies on the desk among the rest; once it has gone in the tray (or been opened) it does not come back', () => {
    const g = Game.newGame(content, 'TRAY', defaultFamily());
    g.state.day = 7;
    const letters = () => g.planFor().deskDocs.filter((d) => d.type === 'tray_letter');
    expect(letters().map((d) => d.id)).toEqual(['tray-tray.consignments']);
    // (Plans are made once a day: the next morning's desk is the one without it.)
    g.state.flags['tray:tray.consignments'] = 'delivered';
    g.state.day = 8;
    expect(letters()).toHaveLength(0);
    g.state.day = 11;
    expect(letters()).toHaveLength(0);
  });
});

describe('the request is said at the window (phase 4)', () => {
  it('every story case on an authored form says plainly what it asks, with no gaps', () => {
    const forms = new Set<string>();
    for (let day = 1; day <= 36; day++) {
      const { g, s } = at(day, 'SPEAK');
      for (const c of s.queue) {
        if (!c.petitioner || isPermitForm(c.form)) continue;
        const req = requestDoc(c);
        if (!req) continue; // a statement (S-1): their own words are the request
        const said = g.text(requestSpeech(c.form, req.values));
        expect(said, c.id).toMatch(/^So: /);
        expect(said, c.id).not.toContain('?');
        forms.add(c.form);
      }
    }
    expect([...forms].sort()).toEqual(expect.arrayContaining(['L-12', 'P-4', 'Q-9', 'R-3']));
  });
});

describe('Oske’s letter on a replayed day', () => {
  it('opening it costs Scrutiny once, however often the day is played; a letter put in the tray cannot then be opened', () => {
    const g = Game.newGame(content, 'TRAY2', defaultFamily());
    g.state.day = 7;
    g.planFor(); // the morning's plan, cached for the day
    const before = g.state.meters.scrutiny;
    expect(g.trayLetterWaiting('tray-tray.consignments')).toBe(true);
    expect(g.trayLetter('tray.consignments', 'opened')).toBe(true);
    const after = g.state.meters.scrutiny;
    expect(after).toBeGreaterThan(before);
    // The cached plan still has it; the desk asks first, and a second opening changes nothing.
    expect(g.planFor().deskDocs.some((d) => d.id === 'tray-tray.consignments')).toBe(true);
    expect(g.trayLetterWaiting('tray-tray.consignments')).toBe(false);
    expect(g.trayLetter('tray.consignments', 'opened')).toBe(false);
    expect(g.state.meters.scrutiny).toBe(after);
    expect(g.state.flags['tray:tray.consignments']).toBe('opened');
    // Delivered first: stays delivered.
    const h = Game.newGame(content, 'TRAY3', defaultFamily());
    h.state.day = 7;
    expect(h.trayLetter('tray.consignments', 'delivered')).toBe(true);
    expect(h.trayLetter('tray.consignments', 'opened')).toBe(false);
    expect(h.state.flags['tray:tray.consignments']).toBe('delivered');
  });
});
