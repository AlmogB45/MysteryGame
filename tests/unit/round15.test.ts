/**
 * Round 15 (docs/ROUND15.md): the Customs House after hours as escape rooms (the clock room, the boiler room),
 * every lock's answer findable inside the building, the coal chute out; and the Archive's drawer with no number.
 */
import { describe, expect, it } from 'vitest';
import { buildContent } from '../../src/content/loader';
import { contentFiles } from '../../src/content/sources';
import { hasItem } from '../../src/sim/night/night';
import { worldVars } from '../../src/sim/world/worldvars';
import { careful, lit, nightAt } from './nightbot';

const content = buildContent(contentFiles());

describe('escape rooms after hours', () => {
  it('a careful clerk sets the stopped clock from what is in the room, and Pim’s notebook opens his drawer', () => {
    for (const seed of ['R15A', 'R15B', 'R15C']) {
      const { g, run } = nightAt(seed, 13);
      const v = worldVars(g.state.seed);
      // Read the winder's book and the cutting (by lamplight), then set the hands.
      expect(careful(run, 'clock', 4, () => lit(run, () => (run.use('clock.log'), run.use('clock.cutting'), run.tryLock('clock.face', ['II', '00'])))), seed).toBe(true);
      expect(hasItem(g, 'pim.notebook'), seed).toBe(true);
      expect(g.state.notebook.some((n) => n.id === 'night:clock.face' && n.summary.includes(v.pimCapsule))).toBe(true);
      // The notebook's number is the drawer's.
      expect(careful(run, 'clerks', 3, () => lit(run, () => run.tryLock('clerks.pim-drawer', v.pimCapsule.split(''))))).toBe(true);
      expect(g.state.flags['night:open:clerks.pim-drawer']).toBe(true);
      expect(run.caught).toBeNull();
    }
  });

  it('the boiler banked right opens the coal chute: a way out that is not the Hall', () => {
    for (const seed of ['R15A', 'R15B']) {
      const { g, run } = nightAt(seed, 14);
      expect(careful(run, 'boiler', 5, () => lit(run, () => (run.use('boiler.chart'), run.use('boiler.plate'), run.use('boiler.card'), run.use('boiler.note'), run.tryLock('boiler.valves', ['3', '6', '9'])))), seed).toBe(true);
      expect(g.state.flags['night:open:boiler.valves']).toBe(true);
      expect(run.canLeaveHere()).toBe(true);
      const ev = run.leave();
      expect(run.over).toBe(true);
      expect(ev.some((e) => e.kind === 'end' && /chute/i.test(e.text))).toBe(true);
    }
  });

  it('a wrong setting is loud', () => {
    const { run } = nightAt('R15LOUD', 14);
    let ev: { kind: string }[] = [];
    let before = 0;
    const tryIt = () => {
      before = run.minute;
      ev = run.tryLock('boiler.valves', ['1', '1', '1']);
    };
    expect(careful(run, 'boiler', 2, () => lit(run, tryIt), 2)).toBe(true);
    expect(ev.some((e) => e.kind === 'locked')).toBe(true);
    expect(run.minute).toBeGreaterThan(before);
    expect(content.night?.hotspots.find((h) => h.id === 'boiler.valves')?.noise).toBe(2);
  });

  it('every lock in the building has its answer somewhere in the building', () => {
    const night = content.night!;
    const texts = night.hotspots.map((h) => `${h.text} ${h.lock?.label ?? ''} ${h.note?.text ?? ''}`).join(' ') + night.items.map((i) => i.text).join(' ');
    // Per-save answers are templates; the fixed ones are spelt out or implied by the room's own clues.
    expect(texts).toContain('{@pimCapsule}');
    expect(texts).toContain('{@oskeRoom}');
    expect(texts).toMatch(/Liesl/);
    // The routing chart runs D/I to D/VIII, with a ninth line scraped off: D/IX is worked out on the spot.
    expect(texts).toMatch(/DEPOT 8 — D\/VIII.*a ninth/);
    expect(texts).toMatch(/Four at the bread hour\. Nine for the gate\. One for the heron/);
    expect(texts).toMatch(/two o'clock/);
    expect(texts).toMatch(/HEATS THREE FLOORS/);
    expect(texts).toMatch(/6th of every month/);
    expect(texts).toMatch(/at 9 sharp/);
  });

  it('TONIGHT leads point at the new rooms until they are done', () => {
    const { g, run } = nightAt('R15LEAD', 13);
    expect(run.leads().map((l) => l.id)).toEqual(expect.arrayContaining(['clock.face', 'boiler.valves']));
    g.setFlag('night:open:clock.face', true);
    expect(run.leads().map((l) => l.id)).not.toContain('clock.face');
  });
});

describe('the Archive', () => {
  it('has something to say every act, and a drawer with no number whose word is on its tabs', () => {
    for (const a of [2, 3, 4, 5]) expect(content.dialogues.has(`brannock.a${a}`), `act ${a}`).toBe(true);
    expect(content.dialogues.has('brannock.drawer0')).toBe(true);
    expect(content.entities.has('clue.first-ledger')).toBe(true);
    for (const a of [1, 2, 3, 4, 5]) expect(content.strings[`archive.caption.a${a}`]).toBeTruthy();
    expect(content.strings['archive.firstCopy.text']).toMatch(/Kept\. Not lost/);
  });
});
