import { describe, expect, it } from 'vitest';
import { Rng, hash32 } from '../../src/sim/rng/rng';
import {
  GAME_START,
  addDays,
  dayToDate,
  dateToDay,
  formatGarden,
  formatOfficial,
  formatWords,
  formatLong,
  fromOrdinal,
  gardenYear,
  parseOfficial,
  toOrdinal,
  weekday,
  yearsBetween,
  isSunday,
} from '../../src/sim/calendar/calendar';
import { EventBus } from '../../src/sim/bus';
import { MemoryStorage, SaveManager, migrate, SaveError } from '../../src/sim/save/save';
import { createInitialState, defaultFamily, STATE_VERSION } from '../../src/sim/state';

describe('Rng', () => {
  it('is deterministic for a seed', () => {
    const a = new Rng('OSTREL');
    const b = new Rng('OSTREL');
    const xs = Array.from({ length: 20 }, () => a.nextU32());
    const ys = Array.from({ length: 20 }, () => b.nextU32());
    expect(xs).toEqual(ys);
  });

  it('differs across seeds', () => {
    expect(new Rng('A').nextU32()).not.toEqual(new Rng('B').nextU32());
  });

  it('forks are independent of consumption order', () => {
    const r1 = new Rng('S');
    const f1 = r1.fork('population').nextU32();
    const r2 = new Rng('S');
    r2.next();
    r2.next();
    const f2 = r2.fork('population').nextU32();
    expect(f1).toEqual(f2);
    expect(new Rng('S').fork('feed').nextU32()).not.toEqual(f1);
  });

  it('int stays in range and covers it', () => {
    const r = new Rng('range');
    const seen = new Set<number>();
    for (let i = 0; i < 2000; i++) {
      const v = r.int(3, 7);
      expect(v).toBeGreaterThanOrEqual(3);
      expect(v).toBeLessThanOrEqual(7);
      seen.add(v);
    }
    expect([...seen].sort()).toEqual([3, 4, 5, 6, 7]);
  });

  it('weighted never picks zero weights', () => {
    const r = new Rng('w');
    for (let i = 0; i < 500; i++) {
      expect(r.weighted(['a', 'b', 'c'], (x) => (x === 'b' ? 0 : 1))).not.toBe('b');
    }
  });

  it('shuffle is a permutation and sample is distinct', () => {
    const r = new Rng('shuf');
    const items = [1, 2, 3, 4, 5, 6, 7, 8];
    expect(r.shuffle(items).sort()).toEqual(items);
    const s = r.sample(items, 5);
    expect(new Set(s).size).toBe(5);
  });

  it('hash32 is stable', () => {
    expect(hash32('heron')).toBe(hash32('heron'));
  });
});

describe('calendar', () => {
  it('day 1 is Monday 2.III.388', () => {
    expect(formatOfficial(dayToDate(1))).toBe('2.III.388');
    expect(weekday(GAME_START)).toBe('Monday');
    expect(formatLong(GAME_START)).toBe('Monday, 2 March 388');
  });

  it('Remembrance Day is day 20, a Saturday; Sundays are rest days', () => {
    expect(formatOfficial(dayToDate(20))).toBe('21.III.388');
    expect(weekday(dayToDate(20))).toBe('Saturday');
    expect(isSunday(dayToDate(7))).toBe(true);
    expect(isSunday(dayToDate(35))).toBe(true);
    expect(formatOfficial(dayToDate(35))).toBe('5.IV.388');
    expect(formatOfficial(dayToDate(36))).toBe('6.IV.388');
  });

  it('ordinal roundtrips', () => {
    for (const d of [GAME_START, { y: 372, m: 11, d: 14 }, { y: 400, m: 2, d: 29 }, { y: 1, m: 1, d: 1 }]) {
      expect(fromOrdinal(toOrdinal(d))).toEqual(d);
    }
    expect(dateToDay(dayToDate(17))).toBe(17);
    expect(addDays({ y: 388, m: 2, d: 28 }, 1)).toEqual({ y: 388, m: 2, d: 29 }); // 388 is leap
  });

  it('parses official dates', () => {
    expect(parseOfficial('14.XI.372')).toEqual({ y: 372, m: 11, d: 14 });
    expect(parseOfficial('31.II.372')).toBeNull();
    expect(parseOfficial('nonsense')).toBeNull();
  });

  it('Garden year turns on the Quiet Morning', () => {
    // Round 16: G.1 began on 21.III.380, the first spring above.
    expect(gardenYear({ y: 388, m: 3, d: 19 })).toBe(8);
    expect(gardenYear({ y: 388, m: 3, d: 21 })).toBe(9);
    expect(formatGarden({ y: 388, m: 3, d: 19 })).toBe('19 March, G.8');
    expect(gardenYear({ y: 380, m: 3, d: 21 })).toBe(1);
  });

  it('formats dates in words, and computes ages', () => {
    expect(formatWords({ y: 370, m: 3, d: 2 })).toBe('the second of March');
    expect(formatWords({ y: 370, m: 6, d: 21 })).toBe('the twenty-first of June');
    expect(yearsBetween({ y: 343, m: 6, d: 1 }, GAME_START)).toBe(44);
    expect(yearsBetween({ y: 343, m: 3, d: 2 }, GAME_START)).toBe(45);
  });
});

describe('EventBus', () => {
  it('emits to subscribers and unsubscribes', () => {
    const bus = new EventBus();
    const got: number[] = [];
    const off = bus.on('day.started', (p) => got.push(p.day));
    bus.emit('day.started', { day: 3 });
    off();
    bus.emit('day.started', { day: 4 });
    expect(got).toEqual([3]);
  });
});

describe('save system', () => {
  it('roundtrips a state through a slot', () => {
    const sm = new SaveManager(new MemoryStorage());
    const st = createInitialState('SEED1', defaultFamily());
    st.day = 5;
    st.flags.metPim = true;
    expect(sm.save(st, 'slot1', 'test')).toBe(true);
    const f = sm.load('slot1');
    expect(f?.state.day).toBe(5);
    expect(f?.state.flags.metPim).toBe(true);
    expect(f?.summary.protagonist).toBe(st.family.protagonist);
  });

  it('latest() picks the newest slot', async () => {
    const sm = new SaveManager(new MemoryStorage());
    const st = createInitialState('S', defaultFamily());
    sm.save(st, 'slot2');
    await new Promise((r) => setTimeout(r, 5));
    st.day = 9;
    sm.save(st, 'auto');
    expect(sm.latest()?.state.day).toBe(9);
  });

  it('migrates v0 saves', () => {
    const st = createInitialState('S', defaultFamily()) as unknown as Record<string, unknown>;
    delete st.setbacks;
    (st.feed as Record<string, unknown>).leaked = undefined;
    const migrated = migrate({ version: 0, state: st });
    expect(migrated.version).toBe(STATE_VERSION);
    expect(migrated.setbacks).toBe(0);
    expect(migrated.feed.leaked).toEqual([]);
  });

  it('rejects garbage and future versions', () => {
    const sm = new SaveManager(new MemoryStorage());
    expect(() => sm.parse('not json')).toThrow(SaveError);
    expect(() => sm.parse(JSON.stringify({ format: 'other' }))).toThrow(SaveError);
    expect(() => migrate({ version: STATE_VERSION + 1, state: {} })).toThrow(SaveError);
  });
});
