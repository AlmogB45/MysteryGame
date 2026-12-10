import { worldVars } from '../../src/sim/world/worldvars';
import { describe, expect, it } from 'vitest';
import { buildContent } from '../../src/content/loader';
import { contentFiles } from '../../src/content/sources';
import { Game } from '../../src/sim/game';
import { defaultFamily } from '../../src/sim/state';

const content = buildContent(contentFiles());
const game = () => {
  const g = Game.newGame(content, 'DEDUCE', defaultFamily());
  g.unlock(['pinboard']);
  return g;
};

describe('deduction', () => {
  it('offers only known entities of the slot type', () => {
    const g = game();
    expect(g.deduction.options('person').map((e) => e.id)).not.toContain('person.penhallow');
    g.learn(['person.penhallow']);
    expect(g.deduction.options('person').map((e) => e.id)).toContain('person.penhallow');
    // Children beyond the family size never appear.
    expect(g.deduction.options('person').map((e) => e.id)).not.toContain('person.child3');
  });

  it('confirms only in batches of three correct', () => {
    const g = game();
    const d = g.deduction;
    // Each of the first week's blanks opens once its person has been met (Round 8).
    g.learn(['person.penhallow', 'person.coyle', 'person.rook']);
    expect(d.fill('ch1.penhallow', 0, 'person.penhallow').confirmed).toEqual([]);
    d.fill('ch1.penhallow', 1, 'cause.transposed-number');
    d.fill('ch1.coyle', 0, 'person.coyle');
    d.fill('ch1.coyle', 1, 'cause.sanatorium-mixup');
    let r = d.fill('ch1.coyle', 2, 'place.varrow-sanatorium');
    expect(r.confirmed).toEqual([]);
    expect(r.correctPending).toBe(2);
    d.fill('ch1.rook', 0, 'person.rook');
    d.fill('ch1.rook', 1, 'cause.backdated');
    // A wrong third answer reveals nothing.
    r = d.fill('ch1.rook', 2, 'cause.fever');
    expect(r.confirmed).toEqual([]);
    r = d.fill('ch1.rook', 2, 'cause.pension-fraud');
    expect(r.confirmed.sort()).toEqual(['ch1.coyle', 'ch1.penhallow', 'ch1.rook']);
    expect(g.state.flags.rookSolved).toBe(true);
    // The chapter isn't done while one of its open questions (the routing slip) is still blank.
    expect(g.state.flags['chapter:ch1']).toBeUndefined();
    // Confirmed assertions are locked.
    d.fill('ch1.rook', 2, 'cause.fever');
    expect(d.isConfirmed('ch1.rook')).toBe(true);
    expect(d.fills('ch1.rook')['2']).toBe('cause.pension-fraud');
  });

  it('assists an unmet act gate and records the run as told', () => {
    const g = game();
    expect(g.deduction.certainty()).toBe('certain');
    const ids = g.deduction.assist(2);
    expect(ids.length).toBeGreaterThan(0);
    expect(g.deduction.certainty()).toBe('told');
    for (const id of ids) expect(g.state.assertions[id]?.assisted).toBe(true);
  });
});

describe('archive & tube', () => {
  it('opens sections with the right code only, and logs unauthorized access', () => {
    const g = game();
    expect(g.archive.isOpen('grey')).toBe(true);
    expect(g.archive.isOpen('amber')).toBe(false);
    expect(g.archive.tryCode('amber', '1234')).toBe(false);
    expect(g.archive.tryCode('amber', worldVars(g.state.seed).amberRule.code)).toBe(true);
    expect(g.archive.isOpen('amber')).toBe(true);
    const s0 = g.state.meters.scrutiny;
    g.archive.openDrawer('amber', 'a1');
    expect(g.state.archive.accessLog.length).toBe(1);
    expect(g.state.meters.scrutiny).toBeGreaterThan(s0);
    g.state.archive.canFalsifyLog = true;
    expect(g.archive.falsifyLog()).toBe(1);
    expect(g.state.archive.accessLog[0]?.falsified).toBe(true);
  });

  it('cards teach and can be noted', () => {
    const g = game();
    const card = content.cardById.get('g.lantern-register')!;
    g.archive.viewCard(card);
    expect(g.state.knowledge).toContain('clue.withdrawn-order');
    expect(g.addNote(g.archive.noteFor(card))).toBe(true);
    expect(g.addNote(g.archive.noteFor(card))).toBe(false);
  });

  it('tube requests arrive later, or next morning after five', () => {
    const g = game();
    g.state.day = 4;
    const early = g.archive.request('G-2/0114', 4, 9 * 60);
    expect(early).not.toBeNull();
    expect(g.archive.due(4, 9 * 60 + 30)).toEqual([]);
    expect(g.archive.due(4, 16 * 60 + 59).length + g.archive.due(5, 9 * 60).length).toBeGreaterThan(0);
    const late = g.archive.request('SM-FL/385', 4, 15 * 60);
    expect(Math.floor(late!.arrivesAt / 1440)).toBe(5);
    expect(g.archive.request('NO/SUCH', 4, 600)).toBeNull();
    // Locked sections can't be requested until their code is known.
    expect(g.archive.request('A-2/0118', 4, 600)).toBeNull();
  });

  it('handwriting: the same hand is recognized', () => {
    const g = game();
    expect(g.compareHands('spouse', 'spouse').same).toBe(true);
    expect(g.compareHands('pim', 'spouse').same).toBe(false);
    expect(g.compareHands('pim', 'spouse').shared).toContain('crossed sevens');
  });
});
