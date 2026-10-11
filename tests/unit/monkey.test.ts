/**
 * The monkey: a clerk who does random things — pulls threads between random fields, circles random
 * entries, writes random slips, stamps whatever, drops things in the tray, pockets envelopes, asks
 * questions, fills the Private Ledger with guesses, writes letters, skips coal — for whole games on
 * random seeds. Nothing may throw, meters stay in range, and a save made at any evening loads back
 * identically.
 */
import { describe, expect, it } from 'vitest';
import { buildContent } from '../../src/content/loader';
import { contentFiles } from '../../src/content/sources';
import { Game } from '../../src/sim/game';
import { defaultFamily, type GameState } from '../../src/sim/state';
import { Rng } from '../../src/sim/rng/rng';
import { resolveDialogue } from '../../src/sim/story/dialogue';
import { pickSources, pickValues } from '../../src/ui/slipChoices';
import { letterChoices, writeJournal, writeLetter, thoughtFor, pendingMemory, dreamTonight, broadcastTonight, streetToday, officeToday } from '../../src/sim/story/innerLife';
import { migrate } from '../../src/sim/save/save';
import { resolveRoutes } from '../../src/sim/act5/act5';
import type { Action } from '../../src/sim/cases/verdict';
import type { XRef } from '../../src/sim/cases/crossref';
import type { Shift } from '../../src/sim/shift/shift';

const content = buildContent(contentFiles());
const ACTIONS: Action[] = ['RECORD', 'RECORD', 'CONTEST', 'CONTEST', 'TRAY', 'HERON'];

function randomRef(rng: Rng, s: Shift): XRef {
  const docs = s.deskDocs();
  const roll = rng.int(0, 9);
  if (roll === 0) return { kind: 'calendar' };
  if (roll === 1) return { kind: 'face' };
  if (roll === 2 && content.rules.length) return { kind: 'rule', ruleId: rng.pick(content.rules).id };
  const d = docs.length ? rng.pick(docs) : null;
  if (!d) return { kind: 'calendar' };
  const keys = Object.keys(d.values);
  return { kind: 'field', docId: d.id, field: keys.length && rng.chance(0.9) ? rng.pick(keys) : rng.pick(['_sig', '_form', '_photo', 'nonsense']) };
}

function monkeyShift(g: Game, rng: Rng): void {
  const plan = g.planFor();
  const s = g.startShift();
  let n = 0;
  for (;;) {
    const c = s.next();
    if (!c || n > plan.quota + 3) break;
    thoughtFor(g, c);
    for (let i = rng.int(0, 5); i > 0; i--) s.thread(randomRef(rng, s), randomRef(rng, s));
    if (rng.chance(0.3)) s.clearThreads();
    for (const t of s.unasked().slice(0, 1)) if (rng.chance(0.5)) s.question(t.id);
    if (c.petitioner?.bribe && rng.chance(0.4)) s.pocketBribe();
    if (rng.chance(0.6)) {
      const docs = s.deskDocs();
      const d = docs.length ? rng.pick(docs) : null;
      const keys = d ? Object.keys(d.values) : [];
      const field = d && keys.length ? `${d.id}.${rng.pick(keys)}` : 'calendar';
      const vals = pickValues(g, s, field);
      const srcs = pickSources(g, s);
      s.setSlip({ field, value: vals.length ? rng.pick(vals).value : null, source: srcs.length ? rng.pick(srcs).value : null });
    } else if (rng.chance(0.2)) s.setSlip(null);
    const r = s.act(rng.pick(ACTIONS));
    // A bounced contest leaves the case open: the monkey eventually gives up and records it.
    if (r?.bounced || !r) s.act(rng.chance(0.5) ? 'TRAY' : 'RECORD');
    for (const call of s.takeCalls()) resolveDialogue(g, call, (cs) => rng.int(0, cs.length - 1));
    for (const h of s.takeHatch()) resolveDialogue(g, h, (cs) => rng.int(0, cs.length - 1));
    s.tick(rng.int(5, 60));
    n++;
  }
  s.tick(1000);
  for (const call of s.takeCalls()) resolveDialogue(g, call, (cs) => rng.int(0, cs.length - 1));
  g.finishShift();
}

function monkeyEvening(g: Game, rng: Rng): void {
  writeJournal(g);
  pendingMemory(g, 'evening');
  broadcastTonight(g);
  if (rng.chance(0.3)) {
    const l = letterChoices(g);
    writeLetter(g, [l.openings, l.middles, l.closings].map((xs) => (xs.length ? rng.pick(xs) : '')));
  }
  if (g.hasTool('pinboard')) {
    const notes = g.state.notebook;
    if (notes.length > 1 && rng.chance(0.5)) g.state.pinboard.strings.push([rng.pick(notes).id, rng.pick(notes).id]);
    for (const ch of g.deduction.openChapters())
      for (const a of g.deduction.assertions(ch)) {
        if (g.deduction.isConfirmed(a.id) || !rng.chance(0.3)) continue;
        a.slots.forEach((slot, i) => {
          const opts = g.deduction.options(slot.type);
          if (opts.length) g.deduction.fill(a.id, i, rng.chance(0.4) ? slot.answer : rng.pick(opts).id);
        });
      }
  }
  g.state.budget = { coal: rng.chance(0.8), rations: rng.chance(0.85), medicine: rng.chance(0.3), extras: [] };
}

function checkInvariants(g: Game, label: string): void {
  const m = g.state.meters;
  for (const k of ['standing', 'scrutiny', 'fatigue', 'health'] as const) {
    expect(m[k], `${label} ${k}`).toBeGreaterThanOrEqual(0);
    expect(m[k], `${label} ${k}`).toBeLessThanOrEqual(100);
  }
  expect(Number.isFinite(m.money), `${label} money`).toBe(true);
  // A save at this point loads back to the same state.
  const json = JSON.stringify(g.state);
  const back = migrate({ version: g.state.version, state: JSON.parse(json) as GameState });
  expect(JSON.stringify(back), `${label} save round-trip`).toBe(json);
}

const reached: number[] = [];

describe('the monkey', () => {
  const seeds = ['monkey-a', 'monkey-b', 'monkey-c', `monkey-${Date.now() % 997}`];
  // "kept" monkeys have a generous aunt: rent paid, and someone keeps the grey coats off. They must
  // reach day 36. Wild ones may be evicted or reassigned, which is a legitimate ending.
  for (const [seed, kept] of seeds.map((s, i) => [s, i % 2 === 0] as const))
    it(`plays a whole game at random without breaking (${seed}${kept ? ', kept' : ''})`, () => {
      const rng = new Rng(`${seed}:hands`);
      const g = Game.newGame(content, seed, defaultFamily());
      let lastDay = 0;
      while (g.day <= 35) {
        expect(g.day).toBeGreaterThan(lastDay);
        lastDay = g.day;
        const plan = g.beginDay();
        pendingMemory(g, 'morning');
        streetToday(g);
        officeToday(g);
        for (const b of plan.script?.morning ?? []) resolveDialogue(g, b, (cs) => rng.int(0, cs.length - 1));
        if (!plan.rest) monkeyShift(g, rng);
        else g.state.phase = 'evening';
        monkeyEvening(g, rng);
        checkInvariants(g, `${seed} day ${g.day}`);
        dreamTonight(g);
        if (kept) {
          g.state.meters.money = Math.max(g.state.meters.money, 40);
          g.state.meters.scrutiny = Math.min(g.state.meters.scrutiny, 60);
          g.state.meters.health = Math.max(g.state.meters.health, 40);
        }
        const r = g.sleep();
        if (r.gameOver) {
          expect(kept, `kept monkey ended on day ${g.day}: ${r.gameOver}`).toBe(false);
          expect(typeof r.gameOver).toBe('string');
          reached.push(g.day);
          return; // a monkey may well be evicted; that's a legitimate ending
        }
      }
      // Day 36: whatever it managed, the finale resolves (the fallback guarantees a reunion).
      reached.push(36);
      const res = resolveRoutes(g);
      expect(res.how).toBeTruthy();
    });
  it('and the monkeys get a fair way into the story', () => {
    expect(reached.length).toBe(seeds.length);
    expect(reached.filter((d) => d === 36).length, reached.join(',')).toBeGreaterThanOrEqual(2);
  });
});
