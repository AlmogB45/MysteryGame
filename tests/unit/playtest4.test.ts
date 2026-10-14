/**
 * Regressions from the Round 4 hand play-through (docs/BUGS.md B-051…): two whole saves, prologue to
 * credits, and a two-seed RNG comparison.
 */
import { describe, expect, it } from 'vitest';
import { buildContent } from '../../src/content/loader';
import { contentFiles } from '../../src/content/sources';
import { Game } from '../../src/sim/game';
import { defaultFamily } from '../../src/sim/state';
import { Rng } from '../../src/sim/rng/rng';
import { activeArcs, arcBeat, thoughtFor, writeJournal } from '../../src/sim/story/innerLife';
import { drawSurprise, SURPRISE_COOLDOWN_DAYS } from '../../src/sim/world/surprises';
import { greyCoatToday } from '../../src/sim/world/watch';
import { recentlyServed } from '../../src/sim/story/director';
import { acceptedActions } from '../../src/sim/cases/verdict';
import { actPerfectly } from '../../src/sim/cases/solve';
import type { Case } from '../../src/sim/cases/types';
import type { Shift } from '../../src/sim/shift/shift';

const content = buildContent(contentFiles());

/** Serve the queue until the story case with this id is at the window. */
function serveUntil(s: Shift, id: string): Case {
  for (let i = 0; i < 12; i++) {
    const c = s.next();
    if (!c) break;
    if (c.id === id) return c;
    actPerfectly(s);
  }
  throw new Error(`${id} never came to the window`);
}

describe('round 4 play-through regressions', () => {
  it('world-event news runs in order and never wraps (STRIKE ENDS, then DOWN TOOLS again)', () => {
    const coal = content.arcs.find((a) => a.id === 'arc.coal')!;
    const seen: string[] = [];
    for (let d = coal.from; d <= coal.to; d++) seen.push(arcBeat(coal.headlines, coal, d)!.headline);
    expect(seen[seen.length - 1]).toBe('STRIKE ENDS');
    // Never goes back to an earlier headline.
    const order = seen.map((h) => coal.headlines.findIndex((x) => x.headline === h));
    for (let i = 1; i < order.length; i++) expect(order[i]!).toBeGreaterThanOrEqual(order[i - 1]!);
    // The election's result is never announced before polling day, nor polling after the result.
    const el = content.arcs.find((a) => a.id === 'arc.election')!;
    for (let d = el.from; d <= el.to; d++) {
      const r = arcBeat(el.radio, el, d)!;
      const h = arcBeat(el.headlines, el, d)!.headline;
      if (/RESULT|SECOND/.test(h)) expect(r).toMatch(/result is continuity/);
    }
    // Remembrance arc lines stop on Remembrance Day (day 20).
    expect(activeArcs(content, 21).some((a) => a.id === 'arc.remembrance')).toBe(false);
  });

  it('a happening does not come round again within the cooldown (the kettle boiled dry five times)', () => {
    const g = Game.newGame(content, 'SURPRISES', defaultFamily());
    const last = new Map<string, number>();
    for (let day = 1; day <= 36; day++) {
      g.state.day = day;
      for (const where of ['morning', 'commute', 'evening'] as const) {
        const sp = drawSurprise(g, where);
        if (!sp) continue;
        const prev = last.get(sp.id);
        if (prev !== undefined) expect(day - prev, `${sp.id} on ${prev} and ${day}`).toBeGreaterThanOrEqual(SURPRISE_COOLDOWN_DAYS);
        last.set(sp.id, day);
      }
    }
  });

  it('a marriage recorded at the desk is in the Ledger: the town does not marry them again', () => {
    const g = Game.newGame(content, 'WEDDINGS', defaultFamily());
    g.state.day = 5;
    const married = new Set<string>();
    for (let k = 0; k < 30; k++) {
      const c = g.generator.generate(new Rng(`m7/${k}`), 5, 1, { form: 'M-7', outcome: 'APPROVE' });
      if (c.form !== 'M-7') continue;
      for (const p of [c.people.partyA, c.people.partyB]) expect(married.has(p!), `${p} married twice`).toBe(false);
      g.applyCaseOutcome(c, 'APPROVE', true);
      married.add(c.people.partyA!);
      married.add(c.people.partyB!);
      expect(g.ledger.civic(c.people.partyA!)?.notes.some((n) => n.startsWith('Married to'))).toBe(true);
    }
    expect(married.size).toBeGreaterThan(10);
  });

  it('someone whose record the desk just changed is not sent back to the window for a fortnight', () => {
    const g = Game.newGame(content, 'RETURNS', defaultFamily());
    g.state.day = 8;
    g.state.amendments.push({ day: 6, citizenId: 'x1', field: 'given', from: 'A', to: 'B', by: 'player' });
    g.state.amendments.push({ day: 6, citizenId: 'x2', field: 'given', from: 'A', to: 'B', by: 'story' });
    expect(recentlyServed(g.state, 8)).toEqual(['x1']);
    expect(recentlyServed(g.state, 25)).toEqual([]);
  });

  it('Penhallow: recording his request as written merges him (as Day 1 teaches), as a contest does', () => {
    for (const action of ['RECORD', 'CONTEST'] as const) {
      const g = Game.newGame(content, `PENHALLOW-${action}`, defaultFamily());
      g.state.day = 2;
      g.beginDay();
      const s = g.startShift();
      const c = serveUntil(s, 'd2.penhallow');
      expect(acceptedActions(c)).toContain(action);
      if (action === 'CONTEST') s.setSlip({ field: 'd2-pen-form.recordedAs', value: 'KM 3318-2049', source: 'd2-pen-booklet' });
      const r = s.act(action)!;
      expect(r.verdict.correct).toBe(true);
      expect(g.state.flags.penhallowMerged).toBe(true);
      expect(g.state.knowledge).toContain('cause.transposed-number');
      expect(writeJournal(g)).toMatch(/I found it/);
    }
  });

  it('a story case got wrong still teaches what its citation says (no blank left nobody can fill)', () => {
    const g = Game.newGame(content, 'COYLE', defaultFamily());
    g.state.day = 3;
    g.beginDay();
    const s = g.startShift();
    serveUntil(s, 'd3.coyle');
    const r = s.act('RECORD')!;
    expect(r.verdict.correct).toBe(false);
    expect(g.state.knowledge).toContain('cause.sanatorium-mixup');
  });

  it('keeping a Q file is noticed (and told), except on Remembrance Day when Oske asks for certificates', () => {
    const play = (day: number) => {
      const g = Game.newGame(content, `QFILE-${day}`, defaultFamily());
      g.state.day = day;
      g.beginDay();
      const s = g.startShift();
      for (let i = 0; i < 10; i++) {
        const c = s.next();
        if (!c) break;
        if (c.form === 'Q-9' && acceptedActions(c).includes('RECORD') && c.expected.includes('REFER')) {
          const before = g.state.meters.scrutiny;
          const r = s.act('RECORD')!;
          return { delta: g.state.meters.scrutiny - before, noted: r.noted };
        }
        actPerfectly(s);
      }
      return null;
    };
    const remembrance = play(20);
    expect(remembrance).not.toBeNull();
    expect(remembrance!.delta).toBe(0);
    expect(remembrance!.noted).toBeFalsy();
    const ordinary = play(18);
    expect(ordinary).not.toBeNull();
    expect(ordinary!.delta).toBeGreaterThan(0);
    expect(ordinary!.noted).toMatch(/frosted glass/);
  });

  it('the archive grows with the story: Act III and Act IV papers are filed when their acts begin', () => {
    const g = Game.newGame(content, 'ARCHIVE', defaultFamily());
    const ids = (sid: 'amber' | 'crimson', day: number) => {
      g.state.day = day;
      return g.archive.section(sid)!.drawers.flatMap((d) => g.archive.cards(sid, d.id).map((c) => c.id));
    };
    expect(ids('amber', 12)).not.toContain('a.heights');
    expect(ids('amber', 12)).toContain('a.schedule-g');
    expect(ids('amber', 16)).toContain('a.heights');
    expect(ids('crimson', 20)).toContain('c.order');
    expect(ids('crimson', 20)).not.toContain('c.roster');
    expect(ids('crimson', 28)).toContain('c.roster');
  });

  it('the grey coat: the morning after an unretyped line in the access log, and gone once it is retyped', () => {
    const g = Game.newGame(content, 'COAT', defaultFamily());
    g.state.day = 13;
    expect(greyCoatToday(g.state)).toBeNull();
    g.state.archive.accessLog.push({ day: 12, section: 'amber', drawer: 'a1', authorized: false, falsified: false });
    expect(greyCoatToday(g.state)).toBe('first');
    g.state.archive.accessLog[0]!.falsified = true;
    expect(greyCoatToday(g.state)).toBeNull();
    g.state.meters.scrutiny = 60;
    expect(greyCoatToday(g.state)).toBe('watching');
  });

  it('the journal remembers what he did on Day 2, not what he might have', () => {
    const g = Game.newGame(content, 'JOURNAL2', defaultFamily());
    g.state.day = 2;
    expect(writeJournal(g)).not.toMatch(/I found it/);
  });

  it('in the epilogue no margin thought aches for a family that is home ("born the same day as Iris")', () => {
    const g = Game.newGame(content, 'EPILOGUE', defaultFamily());
    g.beginEpilogue();
    const plan = g.planFor();
    for (const c of plan.cases) {
      const t = thoughtFor(g, c);
      expect(t === null || /case|day/.test(content.thoughts.find((x) => x.id === t.id)?.when ?? 'case'), t?.text).toBe(true);
    }
  });
});
