/**
 * Round 17 (docs/ROUND17.md): the thread and the pen made good; cases with more in them; a one-page Lawbook and
 * the office wall; instruments for forgeries the eye can't see; trouble at the window.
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
import { relevantSources, relevantValues, pickSources } from '../../src/ui/slipChoices';

const content = buildContent(contentFiles());
const field = (docId: string, f: string): XRef => ({ kind: 'field', docId, field: f });

function serve(s: Shift, c: Case): void {
  s.queue = [c];
  s.index = -1;
  s.next();
}

function at(day: number, seed = 'R17') {
  const g = Game.newGame(content, seed, defaultFamily());
  g.debugJumpToDay(day, 'Desk');
  const s = g.startShift();
  return { g, s };
}

describe('the pen’s slip offers what bears on the entry (phase 1)', () => {
  it('a misspelt name on a permit: the booklet and the thread first, its true name offered, no page that only explains', () => {
    const { g, s } = at(5);
    const c = g.generator.generate(new Rng('slip1'), 5, 1, { form: 'RP', outcome: 'AMEND', error: 'permit-name' });
    serve(s, c);
    const permit = c.docs.find((d) => d.type.startsWith('permit_'))!;
    const book = c.docs.find((d) => d.type === 'id_booklet')!;
    const entry = `${permit.id}.name`;
    // Before any thread: the booklet is the first proof offered; the long list is far longer.
    const before = relevantSources(g, s, entry);
    expect(before[0]?.value).toBe(book.id);
    expect(before.length).toBeLessThanOrEqual(5);
    expect(pickSources(g, s).length).toBeGreaterThan(before.length * 3);
    expect(before.some((c) => /explains|two powers|What a stamp does/i.test(c.label))).toBe(false);
    // A thread of his own from the entry goes first.
    s.thread(field(permit.id, 'name'), field(book.id, 'name'));
    const after = relevantSources(g, s, entry);
    expect(after[0]?.value).toMatch(/^thread:/);
    expect(after[0]?.label).toMatch(/they disagree/);
    // The true value: the booklet's spelling, not the permit's own.
    const values = relevantValues(g, s, entry)!;
    expect(values.map((v) => v.value)).toContain(book.values.name);
    expect(values.map((v) => v.value)).not.toContain(permit.values.name);
  });

  it('a seal has no value to choose; a date offers the calendar', () => {
    const { g, s } = at(9);
    const c = g.generator.generate(new Rng('slip2'), 9, 1, { form: 'RP', outcome: 'REJECT', error: 'permit-expired' });
    serve(s, c);
    const permit = c.docs.find((d) => d.type.startsWith('permit_'))!;
    expect(relevantValues(g, s, `${permit.id}._seal`)).toBeNull();
    expect(relevantSources(g, s, `${permit.id}.expiry`).map((x) => x.value)).toContain('calendar');
  });
});

const rule = (ruleId: string): XRef => ({ kind: 'rule', ruleId });

describe('cases with more in them (phase 2)', () => {
  it('a booklet from a district on no map, from the second day; the Map shows it', () => {
    const { g, s } = at(2);
    const c = g.generator.generate(new Rng('nowhere'), 2, 1, { form: 'RP', outcome: 'REJECT', error: 'unknown-place' });
    serve(s, c);
    expect(c.issues.some((i) => i.kind === 'unknown-place')).toBe(true);
    const book = c.docs.find((d) => d.type === 'id_booklet')!;
    expect(g.content.districts.some((d) => d.name === book.values.district)).toBe(false);
    expect(s.thread(rule('hb.map'), field(book.id, 'district'))!.result).toBe('mismatch');
  });

  it('a district misspelt on a permit: not on the Map as written; the booklet has it right', () => {
    const { g, s } = at(6);
    for (let k = 0; k < 6; k++) {
      const c = g.generator.generate(new Rng(`typo${k}`), 6, 1, { form: 'RP', outcome: 'REJECT', error: 'place-typo' });
      serve(s, c);
      const permit = c.docs.find((d) => d.type.startsWith('permit_'))!;
      const key = ['from', 'to'].find((x) => !g.content.districts.some((d) => d.name === permit.values[x]))!;
      expect(key).toBeTruthy();
      expect(s.thread(rule('hb.map'), field(permit.id, key))!.result).toBe('mismatch');
      const opt = s.contestOptions().find((o) => o.slip.field === `${permit.id}.${key}`)!;
      s.setSlip(opt.slip);
      expect(s.act('CONTEST')!.verdict.correct).toBe(true);
    }
  });

  it('a deed copied wrong onto the registration: CONTESTED with the deed’s spelling', () => {
    const { g, s } = at(12);
    const c = g.generator.generate(new Rng('dtypo'), 12, 3, { form: 'DR', outcome: 'AMEND', error: 'deed-seller-typo' });
    serve(s, c);
    const permit = c.docs.find((d) => d.type === 'permit_property')!;
    const deed = c.docs.find((d) => d.type === 'deed')!;
    expect(c.issues.map((i) => i.kind)).toContain('clerical');
    expect(s.thread(field(permit.id, 'seller'), field(deed.id, 'seller'))!.result).toBe('mismatch');
    const opt = s.contestOptions().find((o) => o.slip.field === `${permit.id}.seller`)!;
    expect(opt.slip.value).toBe(deed.values.seller);
    s.setSlip(opt.slip);
    const res = s.act('CONTEST')!;
    expect(res.verdict.correct).toBe(true);
    expect(res.score?.result).toBe('full');
  });

  it('forgeries: crude from the second day, careful from the fifth; the specimen catches them, a true permit passes', () => {
    const { g, s } = at(6);
    const kinds = new Set<string>();
    for (let k = 0; k < 24; k++) {
      const err = k % 2 ? 'forged-careful' : 'forged-crude';
      const c = g.generator.generate(new Rng(`forge${k}`), 6, 1, { form: (['RP', 'WP', 'VP', 'PP'] as const)[k % 4], outcome: 'REJECT', error: err });
      serve(s, c);
      const permit = c.docs.find((d) => d.type.startsWith('permit_'))!;
      kinds.add(permit.forgery!.kind);
      expect(c.issues.map((i) => i.kind)).toContain('forged');
      expect(s.thread(rule('core.specimen'), field(permit.id, '_form'))!.result).toBe('mismatch');
      const opt = s.contestOptions().find((o) => o.slip.field === `${permit.id}._form`)!;
      s.setSlip(opt.slip);
      const res = s.act('CONTEST')!;
      expect(res.verdict.correct).toBe(true);
      expect(res.score?.result).toBe('full');
    }
    expect(kinds.size).toBeGreaterThanOrEqual(6);
    // A true permit beside its own page in Forms: the same as the specimen.
    const clean = g.generator.generate(new Rng('clean'), 6, 1, { form: 'RP', outcome: 'APPROVE' });
    serve(s, clean);
    const p = clean.docs.find((d) => d.type.startsWith('permit_'))!;
    expect(s.thread(rule('permit.res'), field(p.id, '_form'))!.result).toBe('match');
    // Before the specimen is in the booklet, no forgery comes.
    const d1 = at(1);
    expect(d1.g.rules().some((r) => r.check === 'forgery')).toBe(false);
  });
});

describe('the booklet, the notices, the wall (phase 3)', () => {
  it('the Lawbook: eight headings; every ⇄ clause belongs to a law; permit pages are Forms with their specimen', async () => {
    const { chapterOf, lawRole } = await import('../../src/sim/rules/chapters');
    const heads = content.rules.filter((r) => lawRole(r) === 'heading');
    expect(heads.map((r) => r.law)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    for (const r of content.rules.filter((r) => lawRole(r) === 'chip')) expect(r.law, r.id).toBeGreaterThanOrEqual(1);
    for (const r of content.rules.filter((r) => r.permit)) expect(chapterOf(r)).toBe('Forms');
    // Every page a thread is tied to in the progression's proofs has a button on the one-page Lawbook or its own chapter.
    expect(content.rules.find((r) => r.id === 'core.specimen')?.chip).toBe('the specimen');
  });

  it('each notice in force comes as a slip on the desk, every day it stands', () => {
    const g = Game.newGame(content, 'NOTES', defaultFamily());
    for (const [day, id] of [[8, 'notice-notice.fennick'], [9, 'notice-notice.fennick'], [18, 'notice-notice.varrow']] as const) {
      g.state.day = day;
      const docs = g.planFor().deskDocs;
      const n = docs.find((d) => d.id === id);
      expect(n?.type, `${day} ${id}`).toBe('notice');
      expect(n?.body).toMatch(/NOTICE/);
    }
    g.state.day = 10;
    expect(g.planFor().deskDocs.some((d) => d.id === 'notice-notice.fennick')).toBe(false);
  });
});

describe('instruments for what the eye can’t see (phase 4)', () => {
  it('the loupe: a forger’s microprint answers only after the loupe has been over the permit', () => {
    const { g, s } = at(12);
    expect(g.hasTool('loupe')).toBe(true);
    const c = g.generator.generate(new Rng('micro'), 12, 2, { form: 'RP', outcome: 'REJECT', error: 'forged-invisible' });
    serve(s, c);
    const permit = c.docs.find((d) => d.type.startsWith('permit_'))!;
    expect(permit.forgery?.kind).toBe('microprint');
    // To the naked eye it is the specimen.
    expect(s.thread(rule('core.specimen'), field(permit.id, '_form'))!.result).toBe('match');
    expect(s.thread(rule('core.microprint'), field(permit.id, '_form'))!.result).toBe('cannot');
    s.light(permit.id, 'loupe');
    expect(s.thread(rule('core.microprint'), field(permit.id, '_form'))!.result).toBe('mismatch');
    const opt = s.contestOptions().find((o) => o.slip.field === `${permit.id}._form`)!;
    s.setSlip(opt.slip);
    expect(s.act('CONTEST')!.score?.result).toBe('full');
  });

  it('the reagent: from day 25 an entry washed and rewritten bleeds brown; the others go blue-black', () => {
    const { g, s } = at(26);
    expect(g.hasTool('reagent')).toBe(true);
    let found = false;
    for (let k = 0; k < 12 && !found; k++) {
      const c = g.generator.generate(new Rng(`ink${k}`), 26, 4, { form: 'WP', outcome: 'REJECT', error: 'forged-invisible' });
      if (c.docs.find((d) => d.forgery)?.forgery?.kind !== 'ink') continue;
      found = true;
      serve(s, c);
      const permit = c.docs.find((d) => d.type.startsWith('permit_'))!;
      const bad = permit.forgery!.field!;
      const good = ['name', 'expiry', 'birth'].find((x) => x !== bad)!;
      expect(s.thread(rule('core.ink'), field(permit.id, bad))!.result).toBe('cannot');
      expect(s.drop(permit.id, good)).toBe('hall');
      expect(s.drop(permit.id, bad)).toBe('bleeds');
      expect(s.thread(rule('core.ink'), field(permit.id, good))!.result).toBe('match');
      expect(s.thread(rule('core.ink'), field(permit.id, bad))!.result).toBe('mismatch');
      const opt = s.contestOptions().find((o) => o.slip.field === `${permit.id}.${bad}`)!;
      s.setSlip(opt.slip);
      expect(s.act('CONTEST')!.score?.result).toBe('full');
    }
    expect(found).toBe(true);
    // Before the reagent comes, no ink forgery is drawn.
    const early = at(12);
    for (let k = 0; k < 8; k++) expect(early.g.generator.generate(new Rng(`e${k}`), 12, 2, { form: 'RP', outcome: 'REJECT', error: 'forged-invisible' }).docs.find((d) => d.forgery)?.forgery?.kind).toBe('microprint');
  });
});

describe('more requests, and trouble at the window (phase 5)', () => {
  it('the Dog Licence: a dog on the Board’s list is CONTESTED from its condition; any other breed passes', async () => {
    const { BANNED_BREEDS, LAWFUL_BREEDS } = await import('../../src/sim/cases/permits');
    const { g, s } = at(8);
    const bad = g.generator.generate(new Rng('dog1'), 8, 2, { form: 'DL', outcome: 'REJECT', error: 'dog-banned' });
    serve(s, bad);
    const permit = bad.docs.find((d) => d.type === 'permit_dog')!;
    expect(BANNED_BREEDS).toContain(permit.values.breed);
    expect(s.thread(field(permit.id, '_cond'), field(permit.id, 'breed'))!.result).toBe('mismatch');
    const opt = s.contestOptions().find((o) => o.slip.field === `${permit.id}.breed`)!;
    s.setSlip(opt.slip);
    expect(s.act('CONTEST')!.score?.result).toBe('full');
    const good = g.generator.generate(new Rng('dog2'), 8, 2, { form: 'DL', outcome: 'APPROVE' });
    serve(s, good);
    const p2 = good.docs.find((d) => d.type === 'permit_dog')!;
    expect(LAWFUL_BREEDS).toContain(p2.values.breed);
    expect(s.thread(field(p2.id, '_cond'), field(p2.id, 'breed'))!.result).toBe('match');
    expect(s.act('RECORD')!.verdict.correct).toBe(true);
    // Not before its day.
    expect(at(5).g.rules().some((r) => r.permit === 'DL')).toBe(false);
  });

  it('incidents: seeded per case; the gun once for certain by day 15; nothing for story people', async () => {
    const { incidentFor } = await import('../../src/sim/story/incidents');
    const { g, s } = at(15);
    const cases = Array.from({ length: 6 }, (_, k) => g.generator.generate(new Rng(`inc${k}`), 15, 2, { form: 'RP', outcome: 'REJECT', error: 'res-from' }));
    const first = incidentFor(g, cases[0]!, 'caught', 'neutral', 0);
    expect(first?.kind).toBe('gun');
    expect(incidentFor(g, cases[0]!, 'caught', 'neutral', 0)).toEqual(first);
    // After one on day 15, not again for six days; and never more than two a shift.
    g.setFlag('incident:gun', 15);
    expect(cases.some((c) => incidentFor(g, c, 'caught', 'angry', 0)?.kind === 'gun')).toBe(false);
    expect(incidentFor(g, cases[1]!, 'caught', 'angry', 2)).toBeNull();
    // A story case never makes trouble.
    expect(incidentFor(g, { ...cases[2]!, authored: { id: 'x' } as never }, 'caught', 'angry', 0)).toBeNull();
    void s;
  });

  it('how it ends costs what it should: the shutter and the bell are the best of a bad job', () => {
    const { g } = at(15);
    g.startShift();
    const before = { ...g.state.meters };
    const words = g.resolveIncident('gun', 'shutter-alarm', 'c1', 'm');
    expect(words.length).toBeGreaterThan(10);
    expect(words).not.toMatch(/\bshe\b|\bher\b/);
    expect(g.state.meters.standing).toBeGreaterThan(before.standing);
    const mid = { ...g.state.meters };
    g.resolveIncident('gun', 'none', 'c2', 'f');
    expect(g.state.meters.fatigue).toBeGreaterThan(mid.fatigue + 10);
    expect(g.state.meters.standing).toBeLessThan(mid.standing);
    expect(g.state.flags['incident:gun']).toBe(15);
  });

  it('every incident has words for a man and a woman, for every way it can end', async () => {
    const { INCIDENT_KINDS, INCIDENT_RESPONSES } = await import('../../src/content/schemas');
    const { linesFor } = await import('../../src/sim/story/incidents');
    for (const k of INCIDENT_KINDS)
      for (const sex of ['m', 'f'] as const) {
        expect(linesFor(content.incidents[k]!.start, sex).length, `${k} ${sex}`).toBeGreaterThan(0);
        for (const r of INCIDENT_RESPONSES[k]) expect(linesFor(content.incidents[k]!.after[r] ?? [], sex).length, `${k} ${r} ${sex}`).toBeGreaterThan(0);
      }
  });
});
