/**
 * Round 8 (docs/DESK_REDESIGN.md §14): petitioners with a story of their own (comic, tragic, mundane, and
 * the story's), a request said in one line, the evening as the place where the day's notes are pieced
 * together, and a household that pays its own way.
 */
import { describe, expect, it } from 'vitest';
import { buildContent } from '../../src/content/loader';
import { contentFiles } from '../../src/content/sources';
import { Game } from '../../src/sim/game';
import { defaultFamily } from '../../src/sim/state';
import { Rng } from '../../src/sim/rng/rng';
import { requestDoc, analyzeCase } from '../../src/sim/cases/analyze';
import { requestLine } from '../../src/sim/cases/permits';
import { extraOnOffer, householdBudget } from '../../src/sim/economy/night';
import { resolveDialogue } from '../../src/sim/story/dialogue';
import { TUNING } from '../../src/sim/tuning';
import { playDay } from './playthrough';

const content = buildContent(contentFiles());

describe('petitioners with a story of their own', () => {
  it('come most working days, each with their own words, over papers the analyzer agrees with', () => {
    const g = Game.newGame(content, 'R8VIG', defaultFamily());
    let storied = 0,
      days = 0;
    while (g.day <= 12) {
      const plan = g.planFor();
      if (plan.cases.length) days++;
      for (const c of plan.cases.filter((x) => x.vignette)) {
        storied++;
        const v = content.vignettes.find((x) => x.id === c.vignette)!;
        expect(c.form).toBe(v.form);
        if (v.outcome) expect(c.intent.outcome).toBe(v.outcome);
        if (v.error) expect(c.intent.error).toBe(v.error);
        // The papers are judged as anyone's: what the analyzer says is what is right.
        expect(analyzeCase(c, g.analysisContext(), { handbook: true }).expected).toEqual(c.expected);
        expect(c.petitioner?.purpose).not.toMatch(/\{@?\w+\}/);
        for (const [k, val] of Object.entries(v.values)) expect(requestDoc(c)!.values[k]).toBe(val);
      }
      playDay(g);
      if (g.sleep().gameOver) break;
    }
    expect(storied / days).toBeGreaterThanOrEqual(1.5);
  });

  it('a series brings the same person back, after the last part was decided; the ruling is remembered', () => {
    // (A drawn series may be crowded out on some saves by the anomalies that always come: Round 16. Find a save it comes in.)
    let g = Game.newGame(content, 'R8SER', defaultFamily());
    let seen: { day: number; id: string; who: string }[] = [];
    for (const seed of ['R8SER', 'R8SER2', 'R8SER3', 'R8SER4', 'R8SER5', 'R8SER6']) {
      g = Game.newGame(content, seed, defaultFamily());
      seen = [];
      while (g.day <= 20) {
        for (const c of g.planFor().cases) if (c.vignette?.startsWith('v.lark.')) seen.push({ day: g.day, id: c.vignette, who: c.subjectId });
        playDay(g);
        if (g.sleep().gameOver) break;
      }
      if (seen.some((x) => x.id === 'v.lark.2')) break;
    }
    const ids = [...new Set(seen.map((s) => s.id))];
    expect(ids.slice(0, 2)).toEqual(['v.lark.1', 'v.lark.2']);
    const first = seen.find((s) => s.id === 'v.lark.1')!;
    const second = seen.find((s) => s.id === 'v.lark.2')!;
    expect(second.who).toBe(first.who);
    expect(second.day).toBeGreaterThan(first.day);
    expect(g.state.flags['vig:v.lark.1']).toMatch(/^(APPROVE|AMEND|REJECT|REFER)$/);
  });

  it('the same seed brings the same people on the same days', () => {
    const a = Game.newGame(content, 'R8DET', defaultFamily());
    const b = Game.newGame(content, 'R8DET', defaultFamily());
    for (const g of [a, b]) g.debugJumpToDay(9, 'Desk');
    const ids = (g: Game) => g.planFor().cases.map((c) => `${c.vignette ?? '-'}:${c.subjectId}`);
    expect(ids(a)).toEqual(ids(b));
  });

  it('most leave the outcome open, so a story never makes the desk easier', () => {
    const open = content.vignettes.filter((v) => !v.outcome).length;
    expect(open / content.vignettes.length).toBeGreaterThan(0.5);
    for (const v of content.vignettes) expect(v.days[0]).toBeGreaterThanOrEqual({ RP: 1, WP: 2, VP: 3, PP: 4 }[v.form]);
  });

  it('a lore petitioner leaves a note on the evening board, and teaches what it says', () => {
    const g = Game.newGame(content, 'R8NOTE', defaultFamily());
    g.debugJumpToDay(20, 'Desk');
    const s = g.startShift();
    const v = content.vignettes.find((x) => x.id === 'v.upper-daughter')!;
    const c = g.generator.generate(new Rng('R8NOTE:v'), 20, 3, { form: v.form, outcome: v.outcome, error: v.error, values: v.values, age: v.age, sex: v.sex });
    g.generator.applyVignette(c, v, new Rng('R8NOTE:a'));
    expect(requestDoc(c)!.values.visiting).toBe('Upper Ostrel');
    expect(c.expected).toEqual(['REJECT']);
    s.queue = [c];
    s.index = -1;
    s.next();
    s.act('TRAY');
    expect(g.state.notebook.some((n) => n.id === 'vig:v.upper-daughter' && n.title === 'A mother with no map')).toBe(true);
    expect(g.state.knowledge).toContain('district.upper');
    expect(g.state.flags['vig:v.upper-daughter']).toBe('REFER');
  });
});

describe('the request in one line', () => {
  it('every petitioner says what they want (B-114: two in five only said good morning)', () => {
    const g = Game.newGame(content, 'R8PUR', defaultFamily());
    for (const day of [1, 3, 6, 9, 14]) {
      g.debugJumpToDay(day, 'Desk');
      for (let i = 0; i < 12; i++) {
        const c = g.generator.generate(new Rng(`pur${day}:${i}`), day, 1);
        if (c.petitioner) expect(c.petitioner.purpose.length).toBeGreaterThan(10);
      }
    }
  });

  it('says what each permit is for, from its own entries', () => {
    expect(requestLine('RP', { from: 'Ostrel', to: 'Varrow', newAddress: '3 Weaver’s Row' })).toBe('To move from Ostrel to 3 Weaver’s Row, Varrow.');
    expect(requestLine('WP', { trade: 'Accordionist', employer: 'The Long Hall' })).toBe('To work as an accordionist for The Long Hall.');
    expect(requestLine('VP', { visiting: 'Fennick', host: 'Mrs Pell', from: '6.III.388', expiry: '14.III.388' })).toBe('To visit Mrs Pell in Fennick, 6.III.388 to 14.III.388.');
    expect(requestLine('PP', { district: 'Kessmoor', household: '3' })).toBe('To draw rations in Kessmoor for a household of 3.');
  });

  it('a booklet prints its Class only when it is not General', () => {
    const g = Game.newGame(content, 'R8CLS', defaultFamily());
    g.debugJumpToDay(6, 'Desk');
    const plain = g.generator.generate(new Rng('a'), 6, 1, { form: 'RP', outcome: 'APPROVE' });
    const q = g.generator.generate(new Rng('b'), 6, 1, { form: 'RP', outcome: 'REFER', error: 'qclass-id' });
    expect(plain.docs.find((d) => d.type === 'id_booklet')!.values.class).toBeUndefined();
    expect(q.docs.find((d) => d.type === 'id_booklet')!.values.class).toBe('Q');
  });
});

describe('the evening', () => {
  it('the household pays its own way: bread, then coal, while the purse allows; the linctus when unwell', () => {
    const g = Game.newGame(content, 'R8HH', defaultFamily());
    g.state.meters.money = 100;
    g.state.meters.health = 80;
    expect(householdBudget(g.state, [])).toEqual({ coal: true, rations: true, medicine: false, extras: [] });
    g.state.meters.health = 40;
    expect(householdBudget(g.state, []).medicine).toBe(true);
    g.state.meters.money = TUNING.costs.rent + TUNING.costs.rations + 1;
    expect(householdBudget(g.state, [])).toMatchObject({ rations: true, coal: false, medicine: false });
    // Sleep needs no budget screen.
    g.state.meters.money = 100;
    g.state.phase = 'evening';
    const night = g.sleep();
    expect(night.warm && night.fed).toBe(true);
  });

  it('what money still decides is asked once, when the story asks it', () => {
    const g = Game.newGame(content, 'R8EX', defaultFamily());
    expect(extraOnOffer(g.state, (c) => g.test(c))).toBeNull();
    g.setFlag('wynnAskedLinctus');
    const x = extraOnOffer(g.state, (c) => g.test(c))!;
    expect(x.id).toBe('linctus.teo');
    expect(x.ask).toBeTruthy();
    g.setFlag(`offered:${x.id}`);
    expect(extraOnOffer(g.state, (c) => g.test(c))?.id).not.toBe('linctus.teo');
  });

  it('what he heard in the day goes up on the board as a note; the board is his from the first evening', () => {
    const g = Game.newGame(content, 'R8HEARD', defaultFamily());
    resolveDialogue(g, 'oske.d1.intro');
    const n = g.state.notebook.find((x) => x.id === 'heard:oske.d1.intro')!;
    expect(n.title).toBe('The routing slip');
    expect(n.entities).toEqual(expect.arrayContaining(['office.provision', 'office.closed-records']));
    resolveDialogue(g, 'ledger.start');
    expect(g.hasTool('pinboard')).toBe(true);
    expect(g.state.notebook.some((x) => x.id === 'heard:ledger.start')).toBe(false);
    // The first question is open on the first evening; the others as their people are met.
    const open = g.deduction.assertions(g.deduction.openChapters()[0]!).map((a) => a.id);
    expect(open).toEqual(['ch1.slip']);
    g.learn(['person.penhallow']);
    expect(g.deduction.assertions(g.deduction.openChapters()[0]!).map((a) => a.id)).toContain('ch1.penhallow');
    // The Remembrance chapter waits for the first Remembrance file.
    expect(g.deduction.openChapters().map((c) => c.id)).not.toContain('ch2');
  });

  it('the story turns are said aloud when they are proved', () => {
    const turns = content.chapters.flatMap((c) => c.assertions).filter((a) => a.reveal?.length).map((a) => a.id);
    expect(turns).toEqual(expect.arrayContaining(['ch2.child', 'ch3.spouse', 'ch4f.spouse', 'ch4f.signed']));
  });
});
