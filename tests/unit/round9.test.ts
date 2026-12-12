/**
 * Round 9 (docs/ROUND9.md): the window in the office's own lore (the Closing Act), why papers come wrong,
 * a mechanic for every working day, and the Customs House after hours.
 */
import { describe, expect, it } from 'vitest';
import { buildContent } from '../../src/content/loader';
import { contentFiles } from '../../src/content/sources';
import { Game } from '../../src/sim/game';
import { defaultFamily } from '../../src/sim/state';
import { Rng } from '../../src/sim/rng/rng';
import { acceptedActions } from '../../src/sim/cases/verdict';
import { analyzeCase, closedHolder, requestDoc } from '../../src/sim/cases/analyze';
import type { Case, Doc } from '../../src/sim/cases/types';
import type { Shift } from '../../src/sim/shift/shift';
import { TUNING } from '../../src/sim/tuning';

const content = buildContent(contentFiles());

function serve(s: Shift, c: Case): void {
  s.queue = [c];
  s.index = -1;
  s.next();
}

function closedCase(seed: string, day: number) {
  const g = Game.newGame(content, seed, defaultFamily());
  g.debugJumpToDay(day, 'Desk');
  const s = g.startShift();
  const c = g.generator.generate(new Rng(`${seed}:closed`), day, 2, { form: 'RP', outcome: 'REFER', error: 'closed-number' });
  serve(s, c);
  return { g, s, c };
}

describe('the Closing Act: why permits come to Closed Records', () => {
  it('the Handbook says why, what a stamp does, and why papers come wrong — pages to read, not to cross-reference', () => {
    for (const id of ['duty.closing', 'duty.stamps', 'duty.why']) {
      const r = content.rules.find((x) => x.id === id)!;
      expect(r, id).toBeDefined();
      expect(r.lore).toBe(true);
      expect(r.short).toBeTruthy();
    }
  });

  it('a closed number is a dead person’s number in a living booklet: Oske’s tray, from day 5', () => {
    for (const seed of ['R9CA', 'R9CB', 'R9CC']) {
      const { g, c } = closedCase(seed, 6);
      const booklet = c.docs.find((d) => d.type === 'id_booklet')!;
      const dead = closedHolder(g.analysisContext(), booklet.values.ledgerNo!, c.subjectId);
      expect(dead, seed).not.toBeNull();
      expect(dead!.status).toBe('dead');
      expect(dead!.qclass).toBe(true);
      // The names are the bearer's own: only the Ledger shows it.
      expect(booklet.values.name).toBe(requestDoc(c)!.values.name);
      expect(booklet.values.ledgerNo).toBe(requestDoc(c)!.values.ledgerNo);
      expect(c.expected).toEqual(['REFER']);
      expect(c.issues.map((i) => i.kind)).toEqual(['closed-number']);
      expect(acceptedActions(c)).toEqual(['TRAY']);
    }
  });

  it('the check itself is allowed: looking up the bearer’s number costs no Scrutiny, even under the Q memo', () => {
    const { g, s, c } = closedCase('R9CQ', 10);
    g.setFlag('qQueriesForbidden', true);
    const before = g.state.meters.scrutiny;
    const no = c.docs.find((d) => d.type === 'id_booklet')!.values.ledgerNo!;
    const res = s.query({ ledgerNo: no });
    expect(res.records.some((r) => r.status === 'dead' && r.qclass)).toBe(true);
    expect(g.state.meters.scrutiny).toBe(before);
    // …but looking into a closed name by itself is still the memo's business.
    const name = `${res.records[0]!.given} ${res.records[0]!.surname}`;
    s.query({ name });
    expect(g.state.meters.scrutiny).toBe(before + TUNING.scrutiny.qclassQuery);
  });

  it('day 5 brings one, with the memo that explains it', () => {
    const g = Game.newGame(content, 'R9D5', defaultFamily());
    g.debugJumpToDay(5, 'Desk');
    const plan = g.planFor();
    const c = plan.cases.find((x) => x.authored === 'd5.closed' || x.id.startsWith('d5.closed'));
    expect(c).toBeDefined();
    expect(c!.expected).toEqual(['REFER']);
    expect(plan.script?.shiftIntro).toBe('oske.d5.intro');
    expect(analyzeCase(c!, g.analysisContext(), { handbook: true }).issues[0]?.kind).toBe('closed-number');
  });

  it('asked about it, a bearer says why the papers are wrong, in words that fit the fault', () => {
    // A closed number shows no mismatch: ASK is where its story is told.
    const { c } = closedCase('R9WHY', 8);
    expect(content.petitionerLines.motive['closed-number']).toContain(c.petitioner!.ask[0]);
    // A slip of the pen: QUESTION the mismatch, and hear about the tired clerk who made it.
    const g = Game.newGame(content, 'R9WHY2', defaultFamily());
    g.debugJumpToDay(8, 'Desk');
    const s = g.startShift();
    const p = g.generator.generate(new Rng('R9WHY2:name'), 8, 2, { form: 'WP', outcome: 'AMEND', error: 'permit-name' });
    serve(s, p);
    const booklet = p.docs.find((d) => d.type === 'id_booklet')!;
    s.thread({ kind: 'field', docId: requestDoc(p)!.id, field: 'name' }, { kind: 'field', docId: booklet.id, field: 'name' });
    const th = s.unasked().pop()!;
    expect(content.petitionerLines.motive['permit-name']).toContain(s.question(th.id));
  });

  it('nobody under sixty speaks as the elderly do', () => {
    const g = Game.newGame(content, 'R9AGE', defaultFamily());
    for (let day = 2; day <= 12; day++) {
      g.state.day = day;
      for (const c of g.planFor().cases) {
        if (c.petitioner?.personality !== 'elderly') continue;
        const born = c.docs.find((d) => d.type === 'id_booklet')?.values.birth;
        if (!born) continue;
        expect(388 - Number(born.split('.').pop())).toBeGreaterThanOrEqual(59);
      }
    }
  });
});

// ---------------------------------------------------------------------------- after hours

import { NightRun, hasItem, nightAvailable } from '../../src/sim/night/night';
import { worldVars } from '../../src/sim/world/worldvars';

function nightAt(seed: string, day: number, flags: Record<string, boolean> = {}): { g: Game; run: NightRun } {
  const g = Game.newGame(content, seed, defaultFamily());
  g.debugJumpToDay(day, 'Evening');
  for (const [k, v] of Object.entries(flags)) g.setFlag(k, v);
  const run = new NightRun(g);
  g.night = run;
  return { g, run };
}

/**
 * A careful clerk: goes to a room and does a thing only when the porter's round (projected) keeps him at
 * least `margin` rooms away from every room on the way for the whole time it takes; otherwise hides (or
 * keeps still where he is safe) a minute at a time.
 */
function careful(run: NightRun, room: string, minutes: number, act: () => void, margin = 1): boolean {
  for (let guard = 0; guard < 400 && !run.over; guard++) {
    const path = run.pathTo(run.room, room) ?? [];
    // Where he will be, minute by minute: walking the path, then at the thing, then a minute after.
    const plan: string[] = [];
    for (const r of path) for (let k = 0; k < (run.roomDef(r)?.walk ?? 1); k++) plan.push(r);
    for (let k = 0; k <= minutes; k++) plan.push(room);
    const ahead = run.project(plan.length);
    // A noise carries further than a lamp: the wider margin only while he is at the thing.
    const walk = plan.length - minutes - 1;
    // (and never through a door he is coming through the other way)
    const before = (i: number) => (i === 0 ? run.porter.room : (ahead[i - 1] as string));
    const from = (i: number) => (i === 0 ? run.room : (plan[i - 1] as string));
    const clear = plan.every((x, i) => run.distance(ahead[i] as string, x) > (i >= walk - 1 ? margin : 0) && !(before(i) === x && ahead[i] === from(i)));
    if (clear) {
      run.walkTo(room);
      if (run.over) return false;
      if (run.room !== room) continue;
      act();
      return !run.over;
    }
    const danger = run.project(3).some((p) => run.distance(p, run.room) <= 1);
    if (danger && !run.hidden) {
      if (run.here().hide) run.hide();
      else {
        // Step somewhere he won't be.
        const away = run.neighbours(run.room).find((n) => !run.lockedText(n) && run.project(4).every((p) => run.distance(p, n) > 1));
        if (away) run.walkTo(away);
      }
    }
    run.waitMinutes(1);
  }
  return false;
}

function lit(run: NightRun, f: () => void): void {
  run.toggleLamp();
  f();
  run.toggleLamp();
}

describe('the Customs House after hours', () => {
  it('opens from the night Pim is tubed, once an evening', () => {
    const g = Game.newGame(content, 'R9N0', defaultFamily());
    g.debugJumpToDay(11, 'Evening');
    expect(nightAvailable(g)).toBe(false);
    g.debugJumpToDay(12, 'Evening');
    expect(nightAvailable(g)).toBe(true);
    const fatigue = g.state.meters.fatigue;
    new NightRun(g);
    expect(nightAvailable(g)).toBe(false);
    expect(g.state.meters.fatigue).toBeGreaterThan(fatigue);
  });

  it('every room can be reached from the quay door, and the porter starts somewhere else', () => {
    for (const seed of ['R9NA', 'R9NB', 'R9NC', 'R9ND']) {
      const { run } = nightAt(seed, 33);
      for (const r of run.allRooms()) expect(run.pathTo(run.def.arrive, r.id, true), r.id).not.toBeNull();
      expect(run.porter.room).not.toBe(run.def.arrive);
    }
  });

  it('caught in the same room; hidden in the dark he passes by; a lit lamp next door brings him', () => {
    const { g, run } = nightAt('R9NCATCH', 14);
    // Wait in the hall, in the open, until he comes through: caught, Scrutiny, the night over.
    const before = g.state.meters.scrutiny;
    for (let i = 0; i < 60 && !run.over; i++) run.waitMinutes(1);
    expect(run.caught).toBe('arno');
    expect(g.state.meters.scrutiny).toBeGreaterThan(before);
    expect(run.over).toBe(true);

    const b = nightAt('R9NHIDE', 15);
    b.run.hide();
    const events = [];
    for (let i = 0; i < 50 && !b.run.over; i++) events.push(...b.run.waitMinutes(1));
    expect(b.run.caught).toBeNull();
    expect(events.some((e) => e.kind === 'pass')).toBe(true);

    // Lamp lit, hidden, when he comes in: a lamp under a bench is not hiding.
    const c = nightAt('R9NLAMP', 15);
    c.run.hide();
    c.run.toggleLamp();
    for (let i = 0; i < 50 && !c.run.over; i++) c.run.waitMinutes(1);
    expect(c.run.caught).toBe('arno');
  });

  it('a dark room reads only by the lamp; locks open to the right setting and no other', () => {
    const { g, run } = nightAt('R9NLOCK', 13);
    const code = worldVars(g.state.seed).pimCapsule;
    run.porter.room = 'maps'; // out of the way for this test
    run.porter.left = 999;
    run.walkTo('clerks');
    expect(run.use('clerks.pim-blotter')[0]!.kind).toBe('dark');
    run.toggleLamp();
    expect(run.use('clerks.pim-blotter')[0]!.text).toContain('my last capsule');
    const wrong = String((Number(code) + 1) % 1000).padStart(3, '0');
    run.tryLock('clerks.pim-drawer', wrong.split(''));
    expect(g.state.flags.nightPimDrawer).toBeFalsy();
    run.tryLock('clerks.pim-drawer', code.split(''));
    expect(g.state.flags.nightPimDrawer).toBe(true);
    expect(g.state.notebook.some((n) => n.id === 'night:clerks.pim-drawer')).toBe(true);
    // Per-save codes differ between saves.
    const codes = new Set(['A', 'B', 'C', 'D', 'E', 'F'].map((s) => worldVars(`CODE${s}`).pimCapsule));
    expect(codes.size).toBeGreaterThan(3);
  });

  it('a careful clerk solves every puzzle unseen, within one night each, on any save', () => {
    for (const seed of ['R9BOT1', 'R9BOT2', 'R9BOT3']) {
      // Pim's drawer (day 12).
      let { g, run } = nightAt(seed, 12);
      const v = worldVars(g.state.seed);
      expect(careful(run, 'tube', 3, () => lit(run, () => run.use('tube.book')))).toBe(true);
      expect(careful(run, 'clerks', 4, () => lit(run, () => (run.use('clerks.pim-blotter'), run.tryLock('clerks.pim-drawer', v.pimCapsule.split('')))))).toBe(true);
      expect(g.state.flags.nightPimDrawer, seed).toBe(true);
      expect(run.caught).toBeNull();

      // Oske's office (day 16): the key from the Lodge while Arno is out, then the drawer.
      ({ g, run } = nightAt(seed, 16));
      expect(careful(run, 'lodge', 2, () => run.tryLock('lodge.board', v.oskeRoom.split('')))).toBe(true);
      expect(hasItem(g, 'key.oske')).toBe(true);
      expect(careful(run, 'oske', 4, () => lit(run, () => (run.use('oske.photo'), run.tryLock('oske.drawer', 'LIESL'.split('')))))).toBe(true);
      expect(hasItem(g, 'key.s'), seed).toBe(true);
      expect(run.caught).toBeNull();

      // The Map Room (day 17): the rule from his own desk, then drawer 7.
      ({ g, run } = nightAt(seed, 17));
      expect(careful(run, 'clerks', 2, () => lit(run, () => run.use('clerks.rule')))).toBe(true);
      expect(careful(run, 'maps', 3, () => lit(run, () => run.use('maps.drawer7')), 2)).toBe(true);
      expect(g.state.flags.nightRev7, seed).toBe(true);
      expect(run.caught).toBeNull();

      // The diverter (after the misrouted capsule): D / IX, and a capsule goes up; one comes down tomorrow.
      ({ g, run } = nightAt(seed, 20, { seedReqArrived: true }));
      expect(careful(run, 'tube', 3, () => (run.tryLock('tube.diverter', ['D', 'IX']), run.use('tube.send')), 2)).toBe(true);
      expect(g.state.archive.tube.some((t) => t.itemId === 'tube.night-blossom' && t.arrivesAt > (g.day + 1) * 1440)).toBe(true);
      expect(run.caught).toBeNull();

      // The strongroom (Act V): the four bells, then the case with the S key.
      ({ g, run } = nightAt(seed, 33, { 'item:key.s': true }));
      const scrutiny = g.state.meters.scrutiny;
      expect(careful(run, 'cellar', 2, () => lit(run, () => run.tryLock('cellar.bells', ['4', '9', '1', '0'])), 1)).toBe(true);
      expect(careful(run, 'strong', 3, () => run.use('strong.case'), 2)).toBe(true);
      expect(g.state.act5.heronStamp, seed).toBe(true);
      expect(g.state.flags.heronStampFrom).toBe('strongroom');
      expect(g.state.meters.scrutiny - scrutiny).toBeLessThan(12); // lifting it from Oske's drawer by day costs 12
      expect(run.caught).toBeNull();
    }
  });

  it('no puzzle needs an item nothing in the building gives, and every lock’s answer is reachable', () => {
    const n = content.night!;
    const gives = new Set(n.hotspots.map((h) => h.take).filter(Boolean));
    for (const h of n.hotspots) for (const i of h.needs) expect(gives.has(i), `${h.id} needs ${i}`).toBe(true);
    for (const r of n.rooms) if (r.locked?.item) expect(gives.has(r.locked.item), r.id).toBe(true);
  });
});

// ---------------------------------------------------------------------------- a mechanic every day

import { forgeryAvailable } from '../../src/sim/act5/act5';
import { scoreSlip } from '../../src/sim/cases/slip';

function shiftOn(seed: string, day: number) {
  const g = Game.newGame(content, seed, defaultFamily());
  g.debugJumpToDay(day, 'Desk');
  g.beginDay();
  return { g, s: g.startShift() };
}

describe('a mechanic for every working day', () => {
  it('every working day names its mechanic in the design (docs/ROUND9.md §2), and the new ones are in content', () => {
    const want: Record<number, string> = { 11: 'power-cut', 15: 'watched', 22: 'census', 27: 'stopwatch', 33: 'pocket' };
    for (const [d, m] of Object.entries(want)) expect(content.days.get(Number(d))?.mechanics, `day ${d}`).toContain(m);
  });

  it('the power cut: dark and no terminal till noon; the printed Closed List carries the day’s closed number', () => {
    const { g, s } = shiftOn('R9PC', 11);
    expect(s.dark()).toBe(true);
    expect(g.state.flags.powerCut).toBe(11);
    const list = s.plan.deskDocs.find((d) => d.id === 'closed-list');
    expect(list).toBeDefined();
    const closed = s.plan.cases.find((c) => c.intent.error === 'closed-number');
    expect(closed).toBeDefined();
    expect(closed!.expected).toEqual(['REFER']);
    expect(list!.body).toContain(closed!.docs.find((d) => d.type === 'id_booklet')!.values.ledgerNo);
    s.tick(TUNING.round9.noon - s.clock);
    expect(s.dark()).toBe(false);
  });

  it('under Oske’s eye: a wrong stamp costs more, and no envelope is taken', () => {
    const wrongOn = (day: number) => {
      const { g, s } = shiftOn('R9W', day);
      const c = g.generator.generate(new Rng('R9W:c'), day, 2, { form: 'RP', outcome: 'REJECT', error: 'res-from' });
      serve(s, c);
      const before = g.state.meters.standing;
      s.act('RECORD');
      return before - g.state.meters.standing;
    };
    expect(wrongOn(15)).toBeGreaterThan(wrongOn(16));
    const { s } = shiftOn('R9W2', 15);
    expect(s.watched()).toBe(true);
    s.queue = [{ ...s.queue[0]!, petitioner: { ...s.queue[0]!.petitioner!, bribe: 5 } }];
    s.index = -1;
    s.next();
    expect(s.pocketBribe()).toBe(0);
  });

  it('the census drive: a Provision Permit for more than the census counted is contested with the return’s figure', () => {
    const { g, s } = shiftOn('R9CEN', 23);
    const c = g.generator.generate(new Rng('R9CEN:c'), 23, 3, { form: 'PP', outcome: 'REJECT', error: 'census-count' });
    serve(s, c);
    const census = c.docs.find((d) => d.type === 'census_return')!;
    const permit = requestDoc(c)!;
    expect(census).toBeDefined();
    expect(permit.values.household).not.toBe(census.values.persons);
    expect(c.issues.map((i) => i.kind)).toContain('census');
    const t = s.thread({ kind: 'field', docId: permit.id, field: 'household' }, { kind: 'field', docId: census.id, field: 'persons' })!;
    expect(t.result).toBe('mismatch');
    const opt = s.contestOptions().find((o) => o.slip.field === `${permit.id}.household`)!;
    expect(opt).toBeDefined();
    expect(scoreSlip(c, opt.slip, s.deskDocs(), s.currentThreads()).result).toBe('full');
    // …and outside the census weeks there is no return, and no such fault.
    const later = g.generator.generate(new Rng('R9CEN:l'), 30, 4, { form: 'PP' });
    expect(later.docs.some((d) => d.type === 'census_return')).toBe(false);
  });

  it('Mr Fell’s stopwatch: each case timed against its par; a slow day goes in a note to Corrow', () => {
    const { g, s } = shiftOn('R9FELL', 27);
    const before = g.state.meters.scrutiny;
    for (let i = 0; i < 3; i++) {
      const c = g.generator.generate(new Rng(`R9FELL:${i}`), 27, 4, { form: 'RP', outcome: 'APPROVE' });
      serve(s, c);
      s.tick(s.par(c) + 5);
      const r = s.act('RECORD')!;
      expect(r.fell?.tick).toBe(false);
    }
    const report = s.finish();
    expect(report.notes.some((n) => n.includes('Mr Fell'))).toBe(true);
    expect(g.state.meters.scrutiny).toBeGreaterThan(before);
  });

  it('two ledgers: a misrouted blank pocketed while the hatch is shut feeds the forgery; caught when it is open', () => {
    const { g, s } = shiftOn('R9POCK', 33);
    const blank: Doc = { id: 'h2', type: 'heron_form', roles: {}, values: {}, stamps: [], pocket: 'h2', reference: true };
    s.receive({ ...blank });
    // Find a minute the hatch is shut, and one it is open.
    while (s.fellAtHatch() !== 'shut') s.tick(1);
    expect(s.pocket('h2')).toBe('pocketed');
    expect(forgeryAvailable(g).blankH2).toBe(true);
    s.receive({ ...blank, id: 'bond', pocket: 'bond' });
    while (s.fellAtHatch() !== 'open') s.tick(1);
    const sc = g.state.meters.scrutiny;
    expect(s.pocket('bond')).toBe('caught');
    expect(g.state.meters.scrutiny).toBeGreaterThan(sc);
    expect(g.state.flags['pocketed:bond']).toBeFalsy();
    // The day's capsules bring both.
    expect(content.days.get(33)!.tube.map((t) => t.item)).toEqual(['tube.d33-h2', 'tube.d33-bond']);
  });
});
