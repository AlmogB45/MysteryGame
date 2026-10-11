import { describe, expect, it } from 'vitest';
import { buildContent } from '../../src/content/loader';
import { contentFiles } from '../../src/content/sources';
import { Game } from '../../src/sim/game';
import { defaultFamily } from '../../src/sim/state';
import type { Stamp } from '../../src/sim/cases/types';

const content = buildContent(contentFiles());

describe('day 1', () => {
  it('plans the four tutorial cases with their intended verdicts', () => {
    const g = Game.newGame(content, 'D1', defaultFamily());
    g.beginDay();
    const plan = g.planFor(1);
    const authored = plan.cases.filter((c) => c.authored);
    expect(authored.map((c) => c.id)).toEqual(['d1.c1', 'd1.c2', 'd1.c3', 'd1.c4']);
    expect(authored.map((c) => c.expected[0])).toEqual(['APPROVE', 'AMEND', 'REJECT', 'REFER']);
    expect(plan.quota).toBe(4);
    expect(g.hasTool('terminal')).toBe(true);
    for (const c of authored) expect(c.tutorial.length).toBeGreaterThan(0);
  });

  it('referring the Q file queues Oske’s call and pleases him', () => {
    const g = Game.newGame(content, 'D1B', defaultFamily());
    g.beginDay();
    const s = g.startShift();
    let rang = false;
    for (let i = 0; i < 4; i++) {
      const c = s.next()!;
      const res = s.stamp(c.expected[0] as Stamp)!;
      if (c.id === 'd1.c4') rang = res.calls.includes('oske.d1.qcall');
    }
    expect(rang).toBe(true);
    expect(g.state.flags.d1ReferredQ).toBe(true);
    expect(g.state.relationships.oske).toBe(1);
  });

  it('plans are deterministic for a seed', () => {
    const a = Game.newGame(content, 'SAME', defaultFamily());
    const b = Game.newGame(content, 'SAME', defaultFamily());
    a.beginDay();
    b.beginDay();
    const pa = a.planFor(1).cases.map((c) => `${c.form}:${c.subjectId}:${c.expected[0]}`);
    const pb = b.planFor(1).cases.map((c) => `${c.form}:${c.subjectId}:${c.expected[0]}`);
    expect(pa).toEqual(pb);
  });
});

describe('save/load determinism', () => {
  it('re-planning a day after a reload gives the same cases and the same Ledger', async () => {
    const { SaveManager, MemoryStorage } = await import('../../src/sim/save/save');
    const g = Game.newGame(content, 'RELOAD', defaultFamily());
    g.beginDay();
    const before = g.planFor(1).cases.map((c) => `${c.form}:${c.subjectId}:${c.expected[0]}:${JSON.stringify(c.docs.map((d) => d.values))}`);
    const amendCount = g.state.amendments.length;
    const sm = new SaveManager(new MemoryStorage());
    sm.save(g.state, 'auto');
    const g2 = new Game(content, sm.load('auto')!.state);
    const after = g2.planFor(1).cases.map((c) => `${c.form}:${c.subjectId}:${c.expected[0]}:${JSON.stringify(c.docs.map((d) => d.values))}`);
    expect(after).toEqual(before);
    expect(g2.state.amendments.length).toBe(amendCount);
  });
});
