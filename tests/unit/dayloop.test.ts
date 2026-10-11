import { describe, expect, it } from 'vitest';
import { buildContent } from '../../src/content/loader';
import { contentFiles } from '../../src/content/sources';
import { Game } from '../../src/sim/game';
import { defaultFamily } from '../../src/sim/state';
import type { Stamp } from '../../src/sim/cases/types';
import { MemoryStorage, SaveManager } from '../../src/sim/save/save';

const content = buildContent(contentFiles());

function playDay(g: Game, accuracy = 1): void {
  g.beginDay();
  const plan = g.planFor();
  if (!plan.rest) {
    const s = g.startShift();
    let i = 0;
    for (;;) {
      const c = s.next();
      if (!c || i >= plan.quota + 1) break;
      const right = c.expected[0] as Stamp;
      const wrong = (['APPROVE', 'AMEND', 'REJECT', 'REFER'] as Stamp[]).find((x) => !c.expected.includes(x)) as Stamp;
      s.stamp(i % 10 < accuracy * 10 ? right : wrong);
      s.tick(45);
      i++;
    }
    g.finishShift();
  } else g.state.phase = 'evening';
}

describe('day loop', () => {
  it('a careful clerk survives a fortnight and stays solvent', () => {
    const g = Game.newGame(content, 'LOOP', defaultFamily());
    for (let d = 1; d <= 14; d++) {
      playDay(g);
      const night = g.sleep();
      expect(night.gameOver).toBeNull();
    }
    expect(g.state.day).toBe(15);
    expect(g.state.meters.money).toBeGreaterThan(0);
    expect(g.state.meters.standing).toBeGreaterThan(50);
    expect(g.state.history.length).toBe(12); // two Sundays
  });

  it('skipping coal and rations costs health; a long cold spell ends in collapse', () => {
    const g = Game.newGame(content, 'COLD', defaultFamily());
    g.state.budget = { coal: false, rations: false, medicine: false, extras: [] };
    let reason = null;
    for (let d = 1; d <= 20 && !reason; d++) {
      playDay(g);
      reason = g.sleep().gameOver;
    }
    expect(reason).toBe('collapse');
  });

  it('three nights in debt means eviction', () => {
    const g = Game.newGame(content, 'DEBT', defaultFamily());
    g.state.meters.money = -5;
    let reason = null;
    for (let d = 0; d < 4 && !reason; d++) {
      g.state.phase = 'evening';
      g.state.meters.money = Math.min(g.state.meters.money, -5);
      reason = g.sleep().gameOver;
    }
    expect(reason).toBe('evicted');
  });

  it('Scrutiny at 100 means reassignment', () => {
    const g = Game.newGame(content, 'SCRUT', defaultFamily());
    g.state.meters.scrutiny = 100;
    g.state.phase = 'evening';
    // decay happens first? No: reassignment is checked after the night.
    g.state.meters.scrutiny = 103;
    expect(g.sleep().gameOver).toBe('reassigned');
  });

  it('beginDay is idempotent and survives a save/load in the morning', () => {
    const g = Game.newGame(content, 'IDEM', defaultFamily());
    g.beginDay();
    const money = g.state.meters.money;
    g.beginDay();
    expect(g.state.meters.money).toBe(money);
    const sm = new SaveManager(new MemoryStorage());
    sm.save(g.state, 'auto');
    const g2 = new Game(content, sm.load('auto')!.state);
    g2.beginDay();
    expect(g2.state.unlockedTools).toEqual(g.state.unlockedTools);
  });

  it('random events are drawn deterministically and sometimes happen', () => {
    const g = Game.newGame(content, 'EVENTS', defaultFamily());
    const ids: string[] = [];
    for (let d = 2; d <= 30; d++) {
      const e = g.director.pickEvent(d, 'EVENTS', null, g.conditionEnv());
      if (e) ids.push(e.id);
      expect(g.director.pickEvent(d, 'EVENTS', null, g.conditionEnv())?.id).toBe(e?.id);
    }
    expect(ids.length).toBeGreaterThan(3);
  });
});
