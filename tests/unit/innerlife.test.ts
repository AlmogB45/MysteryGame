/**
 * The protagonist's inner life and the living world (docs/STORY_BIBLE.md "Inner life", docs/WORLD.md §9):
 * margin thoughts, the journal, memories, dreams, unsent letters, world events that change the desk,
 * and the save migration that brings old saves into the two-powers model.
 */
import { describe, expect, it } from 'vitest';
import { buildContent } from '../../src/content/loader';
import { contentFiles } from '../../src/content/sources';
import { Game } from '../../src/sim/game';
import { createInitialState, defaultFamily, STATE_VERSION } from '../../src/sim/state';
import { Rng } from '../../src/sim/rng/rng';
import { analyzeCase } from '../../src/sim/cases/analyze';
import { activeArcs, broadcastTonight, deliverLetter, dreamTonight, letterChoices, officeToday, pendingMemory, streetToday, thoughtFor, writeJournal, writeLetter } from '../../src/sim/story/innerLife';
import { migrate } from '../../src/sim/save/save';
import { addDays, formatOfficial } from '../../src/sim/calendar/calendar';
import { familyDates } from '../../src/sim/family/family';
import type { Case } from '../../src/sim/cases/types';

const content = buildContent(contentFiles());
const newGame = (seed: string, day = 1) => {
  const g = Game.newGame(content, seed, defaultFamily());
  g.state.day = day;
  return g;
};

describe('thoughts in the margin', () => {
  it('a story case sets off its own thought, once', () => {
    const g = newGame('inner-1', 8);
    const c = g.planFor().cases.find((x) => x.id === 'd8.marrow') as Case;
    expect(c).toBeTruthy();
    const t = thoughtFor(g, c);
    expect(t?.id).toBe('t.d8-marrow');
    expect(t?.linger).toMatch(/one letter/);
    expect(thoughtFor(g, c)).toBeNull();
  });

  it('a birthday the same as a child’s is noticed, by name, and sparingly', () => {
    const g = newGame('inner-2', 5);
    const fam = g.state.family;
    const b = familyDates(g.state.seed, fam).childBirths[0]!;
    const c = g.generator.generate(new Rng('b'), 5, 1, { form: 'L-12' });
    const cert = c.docs.find((d) => d.values.birth) ?? c.docs[0]!;
    cert.values.birth = formatOfficial({ y: 350, m: b.m, d: b.d });
    let hit = null;
    // (The days' own thoughts — "a dead person's number…", Round 11 — come first; this is about the paper's.)
    for (const t of g.content.thoughts) if (t.when === 'day') g.state.flags[`thought:${t.id}`] = true;
    // Generic thoughts only fire some of the time; over a few cases on fresh days one comes.
    for (let day = 5; day < 15 && !hit; day++) {
      g.state.day = day;
      c.id = `gen-${day}`;
      hit = thoughtFor(g, c);
    }
    expect(hit?.text).toContain(fam.children[0]!.given);
    // At most one generic thought a day.
    g.state.flags[`thoughtDay:${g.state.day}`] = true;
    delete g.state.flags['thought:t.birthday'];
    c.id = 'again';
    expect(thoughtFor(g, c)).toBeNull();
  });
});

describe('the journal', () => {
  it('one entry a night, in his voice, with what he has learned', () => {
    const g = newGame('inner-3', 14);
    g.state.knowledge.push('clue.withdrawn-order');
    const text = writeJournal(g);
    expect(text).toMatch(/Withdrawn/);
    expect(text).toMatch(/Order 379\/118/);
    expect(writeJournal(g)).toBe(text);
    expect(g.state.journal).toHaveLength(1);
    g.state.day = 15;
    expect(writeJournal(g)).not.toMatch(/379\/118\.\)/); // recap lines are written once
  });

  it('the tone moves with the act: numb, doubt, hope, dread, resolve', () => {
    for (const d of [1, 8, 16, 24, 32]) expect(content.journal.get(d)?.text.length).toBeGreaterThan(20);
    expect(content.journal.get(36)?.text).toBe('Moth.');
    for (let d = 1; d <= 36; d++) expect(content.journal.has(d)).toBe(true);
  });
});

describe('memories, dreams and letters', () => {
  it('objects set off memories once, which teach a motif', () => {
    const g = newGame('inner-4', 4);
    g.state.flags.weather = 'rain';
    expect(pendingMemory(g, 'morning')?.id).toBe('mem.rain');
    expect(pendingMemory(g, 'morning')).toBeNull();
    g.state.knowledge.push('song.up-the-hill');
    const m = pendingMemory(g, 'evening');
    expect(m?.id).toBe('mem.lullaby');
    expect(content.dialogues.get(m!.dialogue)?.effects?.learn).toContain('motif.cracked-bell');
  });

  it('dreams come on their nights and grow stranger', () => {
    const g = newGame('inner-5', 22);
    const d = dreamTonight(g);
    expect(d?.id).toBe('dream.headstone');
    expect(g.text(d!.lines[1]!)).toContain(g.state.family.protagonist);
    expect(dreamTonight(g)).toBeNull();
    g.state.day = 23;
    expect(dreamTonight(g)).toBeNull();
  });

  it('letters say only what he knows; one goes up the hill and the reunion quotes it', () => {
    const g = newGame('inner-6', 3);
    const early = letterChoices(g);
    expect(early.middles.some((m) => /alive/.test(m))).toBe(false);
    g.state.knowledge.push('clue.family-alive');
    expect(letterChoices(g).middles.some((m) => /alive/.test(m))).toBe(true);
    writeLetter(g, ['Dear X,', 'The lamp is lit.', 'Yours.']);
    expect(deliverLetter(g, 'fisk')).toBe(true);
    expect(g.state.flags.letterDelivered).toBe('fisk');
    expect(g.text('{@letterLine}')).toBe('Dear X,');
    expect(deliverLetter(g, 'fisk')).toBe(false);
  });
});

describe('a living world', () => {
  it('world events change the cases at the window', () => {
    const plain = newGame('arc-1', 2);
    const g = newGame('arc-1', 4);
    expect(activeArcs(content, 4).map((a) => a.id)).toContain('arc.ration');
    // The ration review sends people with Provision Permits (Round 7: the window's business is permits).
    const pp = g.planFor().cases.filter((c) => c.form === 'PP').length;
    expect(pp).toBeGreaterThanOrEqual(1);
    expect(plain.planFor().cases.length).toBeGreaterThan(0);
  });

  it('the coal strike raises the price, and it comes down after', () => {
    const g = newGame('arc-2', 10);
    g.beginDay();
    expect(g.state.flags.coalPrice).toBe(8);
    g.state.day = 16;
    g.beginDay();
    expect(g.state.flags.coalPrice).toBe(5);
  });

  it('the paper, the wireless, the street and the staff follow the world', () => {
    // On days without a story newspaper, the front page is the world's.
    let checked = 0;
    for (let day = 3; day <= 35; day++) {
      const gd = newGame('arc-3', day);
      const plan = gd.planFor();
      const arcs = activeArcs(content, day).filter((a) => a.headlines.length);
      if (plan.rest || !arcs.length) continue;
      const page = [plan.newspaper.headline, plan.newspaper.feature?.headline ?? '', ...plan.newspaper.stories].join(' ').toUpperCase();
      expect(arcs.some((a) => a.headlines.some((h) => page.includes(h.headline.toUpperCase())))).toBe(true);
      checked++;
    }
    expect(checked).toBeGreaterThan(5);
    const g = newGame('arc-3', 25);
    expect(broadcastTonight(g).join(' ')).toMatch(/Saltmere|Census|census|Board of Health/);
    expect(streetToday(g).lines.join(' ')).toMatch(/Hadley/);
    g.state.day = 27;
    expect(officeToday(g).join(' ')).toMatch(/Wendle/);
  });

  it('the flood grace: a Saltmere booklet a few days out of date is not a fault (a red herring)', () => {
    const g = newGame('arc-4', 25);
    let seen = 0;
    for (let i = 0; i < 40 && seen < 3; i++) {
      const c = g.generator.generate(new Rng(`flood${i}`), 25, 4, { form: 'L-12', district: 'saltmere' });
      if (!c.herrings?.includes('flood-grace')) continue;
      seen++;
      const a = analyzeCase(c, g.analysisContext());
      expect(a.issues.some((x) => x.kind === 'expired')).toBe(false);
    }
    expect(seen).toBeGreaterThan(0);
    // The same booklet after the grace has lapsed is expired.
    const g2 = newGame('arc-4', 33);
    const c = g.generator.generate(new Rng('flood-late'), 25, 4, { form: 'L-12', district: 'saltmere' });
    const id = c.docs.find((d) => d.type === 'id_booklet');
    if (id) {
      id.values.expiry = formatOfficial(addDays(g2.today, -5));
      expect(analyzeCase(c, g2.analysisContext()).issues.some((x) => x.kind === 'expired')).toBe(true);
    }
  });
});

describe('save migration to the two-powers model', () => {
  it('maps old stamp names and adds the journal', () => {
    const s = createInitialState('old', defaultFamily()) as unknown as Record<string, unknown>;
    delete s.journal;
    delete s.unsent;
    s.version = 1;
    s.history = [{ day: 1, cases: [{ id: 'a', stamp: 'APPROVE' }, { id: 'b', stamp: 'AMEND' }, { id: 'c', stamp: 'REFER' }, { id: 'd', stamp: 'SEAL' }] }];
    const out = migrate({ version: 1, state: s });
    expect(out.version).toBe(STATE_VERSION);
    expect((out.history[0] as unknown as { cases: { stamp: string }[] }).cases.map((c) => c.stamp)).toEqual(['RECORD', 'CONTEST', 'TRAY', 'RECORD']);
    expect(out.journal).toEqual([]);
    expect(out.unsent).toEqual([]);
  });
});
