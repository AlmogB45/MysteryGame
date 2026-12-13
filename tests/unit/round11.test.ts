import { describe, it, expect } from 'vitest';
import { buildContent } from '../../src/content/loader';
import { nodeContentFiles } from '../../tools/node-content';
import { Game } from '../../src/sim/game';
import { defaultFamily } from '../../src/sim/state';
import { fastForward } from '../../src/sim/dev/autoplay';
import { asideFor, askKiosk, breakfast, hadBreakfast, homeObjectText, kioskLineToday, kioskTea, markAside, whatIKnow } from '../../src/sim/world/errands';
import { TUNING } from '../../src/sim/tuning';

/** Round 11 (docs/ROUND11.md): his thoughts as they happen, the flat and the kiosk as places to do things. */
const content = buildContent(nodeContentFiles());
const fresh = (seed = 'R11') => Game.newGame(content, seed, defaultFamily());

describe('asides: what he thinks, as it happens', () => {
  it('the first morning has its thought, once, and then no other in that place that day', () => {
    const g = fresh();
    g.beginDay();
    const a = asideFor(g, 'morning');
    expect(a?.id).toBe('a.m.envelope');
    markAside(g, a!);
    expect(asideFor(g, 'morning')).toBeNull();
    // The street still has its own.
    expect(asideFor(g, 'street')?.id).toBe('a.s.rise');
  });

  it('a thought that needs a discovery waits for it', () => {
    const g = fresh('R11B');
    fastForward(g, 20, 'morning');
    // By day 20 a careful clerk has her requisition: the morning thought about her hand comes.
    expect(g.state.knowledge).toContain('clue.seed-requisition');
    expect(asideFor(g, 'morning')?.id).toBe('a.m.her-hand');
  });

  it('every working day has a thought somewhere, and none is shown twice', () => {
    const g = fresh('R11C');
    const seen = new Set<string>();
    let daysWith = 0;
    while (g.day <= 35) {
      let any = false;
      for (const where of ['morning', 'street', 'evening'] as const) {
        const a = asideFor(g, where);
        if (!a) continue;
        expect(seen.has(a.id)).toBe(false);
        seen.add(a.id);
        markAside(g, a);
        any = true;
      }
      if (any) daysWith++;
      fastForward(g, g.day + 1, 'morning');
      if (g.day >= 36) break;
    }
    // (Checked at each morning: evening thoughts that wait on that day's own discovery come later in play.)
    expect(daysWith).toBeGreaterThanOrEqual(33);
    expect(seen.size).toBeGreaterThanOrEqual(45);
  });
});

describe('the flat', () => {
  it('breakfast takes the edge off fatigue, once a morning, and bread costs a crown', () => {
    const g = fresh();
    g.beginDay();
    g.state.meters.fatigue = 40;
    const money = g.state.meters.money;
    expect(breakfast(g, 'bread').ok).toBe(true);
    expect(g.state.meters.fatigue).toBe(40 + TUNING.round11.breakfast.fatigue);
    expect(g.state.meters.money).toBe(money - TUNING.round11.breakfast.cost);
    expect(hadBreakfast(g)).toBe(true);
    expect(breakfast(g, 'tea')).toEqual({ ok: false, why: 'done' });
  });

  it('no bread without a crown; tea is free', () => {
    const g = fresh();
    g.beginDay();
    g.state.meters.money = 0;
    expect(breakfast(g, 'bread')).toEqual({ ok: false, why: 'money' });
    expect(breakfast(g, 'tea').ok).toBe(true);
  });

  it('the things in the flat change as he learns more, and name his family', () => {
    const g = fresh('R11D');
    g.beginDay();
    const early = homeObjectText(g, 'heights')!;
    for (const c of g.state.family.children) expect(early).toContain(c.given);
    fastForward(g, 31, 'morning');
    expect(g.state.knowledge).toContain('clue.family-alive');
    expect(homeObjectText(g, 'heights')).not.toBe(early);
    expect(homeObjectText(g, 'coats')).toMatch(/Not yet/);
  });

  it('the notebook gathers what he knows, in story order, without its brackets', () => {
    const g = fresh('R11E');
    fastForward(g, 14, 'morning');
    const k = whatIKnow(g);
    expect(k.length).toBeGreaterThanOrEqual(5);
    for (const line of k) expect(line).not.toMatch(/^\(|\)$/);
    expect(k[0]).toMatch(/Provision Records/);
    // Story order: what came first is written first.
    const rook = k.findIndex((l) => /Rook/.test(l));
    const coyle = k.findIndex((l) => /stand in front of you/.test(l));
    expect(coyle).toBeGreaterThan(0);
    expect(rook).toBeGreaterThan(coyle);
  });
});

describe('the kiosk', () => {
  it('has a line every day the street is walked (1–35)', () => {
    for (let d = 1; d <= 35; d++) expect(content.kiosk.some((k) => k.day === d), `day ${d}`).toBe(true);
  });

  it('a tip worth keeping goes on the board once, and teaches what it teaches', () => {
    const g = fresh('R11F');
    fastForward(g, 12, 'morning');
    g.beginDay();
    expect(kioskLineToday(g)?.note).toBe(true);
    const n = g.state.notebook.length;
    const r = askKiosk(g)!;
    expect(r.pinned).toBe(true);
    expect(r.text).toMatch(/Saltmere/);
    expect(g.state.notebook.length).toBe(n + 1);
    expect(g.state.knowledge).toContain('clue.pim-not-saltmere');
    // Asked again: the same words, no second note.
    expect(askKiosk(g)!.pinned).toBe(false);
    expect(g.state.notebook.length).toBe(n + 1);
  });

  it('tea costs a crown, once a morning; free on the 28th', () => {
    const g = fresh();
    g.beginDay();
    g.state.meters.fatigue = 30;
    const money = g.state.meters.money;
    expect(kioskTea(g).ok).toBe(true);
    expect(g.state.meters.money).toBe(money - 1);
    expect(g.state.meters.fatigue).toBe(30 + TUNING.round11.kioskTea.fatigue);
    expect(kioskTea(g)).toEqual({ ok: false, why: 'done' });
    g.state.day = 28;
    g.state.meters.money = 0;
    expect(kioskTea(g).ok).toBe(true);
  });
});

describe('content checks', () => {
  it('every aside fits within the days of the game and has a home', () => {
    for (const a of content.asides) {
      expect(a.minDay).toBeLessThanOrEqual(a.maxDay);
      expect(a.maxDay).toBeLessThanOrEqual(37);
    }
    expect(content.asides.filter((a) => a.where === 'morning').length).toBeGreaterThanOrEqual(15);
    expect(content.asides.filter((a) => a.where === 'street').length).toBeGreaterThanOrEqual(8);
    expect(content.asides.filter((a) => a.where === 'evening').length).toBeGreaterThanOrEqual(10);
  });
});
