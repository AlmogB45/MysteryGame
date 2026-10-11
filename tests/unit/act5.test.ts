/**
 * The full play-through: Acts I–V and the epilogue, on every Act V route (and their combinations),
 * plus the fallback that guarantees the reunion. Proves the game is completable.
 */
import { actPerfectly } from '../../src/sim/cases/solve';
import { describe, expect, it } from 'vitest';
import { buildContent } from '../../src/content/loader';
import { contentFiles } from '../../src/content/sources';
import { Game } from '../../src/sim/game';
import { defaultFamily, type FamilyConfig } from '../../src/sim/state';
import { allyStatus, bookCart, evidence, leak, recruit, resolveRoutes, submitForgery, takeHeronStamp, ASSEMBLY_DAY, type AllyId, type Route } from '../../src/sim/act5/act5';
import { resolveDialogue } from '../../src/sim/story/dialogue';
import { playDay, tryKnownCodes } from './playthrough';

const content = buildContent(contentFiles());

function toActV(seed: string, fam: FamilyConfig = defaultFamily(), careful = true): Game {
  const g = Game.newGame(content, seed, fam);
  while (g.day <= 31) {
    playDay(g, { archive: careful, deduce: careful, pick: (id) => (id === 'oske.d12.pim' ? 1 : id === 'oske.d31' ? 0 : 0) });
    tryKnownCodes(g);
    // A careful clerk copies the posts that matter before they vanish.
    if (careful) for (const e of g.murmur.feed(g.day, 1439)) if (e.post.weight >= 2 && !e.deleted) g.pinPost(e.post.id);
    if (careful && g.hasTool('archive')) {
      for (const id of ['c.order', 'c.staging', 'c.roster', 'g.lantern-register', 'a.findex-lantern', 'h.register-others']) {
        const card = content.cardById.get(id)!;
        const sec = g.archive.sectionOfCard(card);
        if (sec && g.archive.isOpen(sec)) {
          g.archive.viewCard(card);
          g.addNote(g.archive.noteFor(card));
        }
      }
    }
    expect(g.sleep().gameOver).toBeNull();
  }
  return g;
}

function actV(g: Game, routes: Route[], allies: AllyId[]): ReturnType<typeof resolveRoutes> {
  while (g.day <= 35) {
    playDay(g, { archive: true, deduce: true });
    for (const a of allies) recruit(g, a);
    if (routes.includes('paper') && g.day === 33) {
      if (!g.state.act5.heronStamp) takeHeronStamp(g, g.state.allies.includes('fisk') ? 'fisk' : 'drawer');
      submitForgery(g, { revision: 4, paper: 'heronmark', typeface: 'vale', ink: 'verdigris', date: 'g16', trace: 0.85, stamped: true });
    }
    if (routes.includes('cart') && g.day === 34) bookCart(g);
    if (routes.includes('exposure') && g.day === ASSEMBLY_DAY) {
      const best = evidence(g).sort((a, b) => b.weight - a.weight).slice(0, 6).map((e) => e.item.id);
      leak(g, best);
    }
    g.state.meters.money = Math.max(g.state.meters.money, 50);
    expect(g.sleep().gameOver, `day ${g.day}`).toBeNull();
  }
  // Day 36, four bells.
  const plan = g.beginDay();
  expect(plan.rest).toBe(true);
  const res = resolveRoutes(g);
  for (const id of [`end.way.${res.how}`, 'end.reunion', res.exposure !== 'none' ? 'end.public.exposed' : 'end.public.quiet']) resolveDialogue(g, id);
  // The epilogue: a year later, the Reunion Registry.
  g.beginEpilogue();
  const epi = g.beginDay();
  expect(epi.cases[0]?.id).toBe('epi.family');
  const s = g.startShift();
  for (let i = 0; i < 5; i++) {
    const c = s.next()!;
    expect(c.form).toBe('RR-1');
    const r = actPerfectly(s)!;
    expect(r.verdict.correct).toBe(true);
  }
  g.finishShift();
  expect(g.state.flags.familyReturned).toBe(true);
  resolveDialogue(g, 'epi.wall');
  return res;
}

describe('Act V and the endings', () => {
  it('lists allies and what they need', () => {
    const g = toActV('ALLIES');
    const st = allyStatus(g);
    expect(st.map((a) => a.id).sort()).toEqual(['fisk', 'oske', 'pim', 'quill', 'tale', 'wynn']);
    expect(st.find((a) => a.id === 'fisk')?.ready).toBe(true);
    expect(st.find((a) => a.id === 'pim')?.ready).toBe(true);
  });

  it('the paper route: a forgery that passes every check', () => {
    const res = actV(toActV('PAPER'), ['paper'], ['pim']);
    expect(res.how).toBe('paper');
    expect(res.results.paper).toBe('success');
  });

  it('a forgery dated G.15 is caught at the gate (and the fallback still brings him up)', () => {
    const g = toActV('BADPAPER');
    while (g.day <= 35) {
      playDay(g, {});
      if (g.day === 33) {
        takeHeronStamp(g, 'drawer');
        submitForgery(g, { revision: 4, paper: 'heronmark', typeface: 'vale', ink: 'verdigris', date: 'g15', trace: 0.9, stamped: true });
      }
      g.sleep();
    }
    g.beginDay();
    const res = resolveRoutes(g);
    expect(res.results.paper).toBe('failure');
    expect(res.how).toBe('fallback');
    expect(res.oskeFate).toBe('helped');
  });

  it('the cart route: Fisk and the long crate', () => {
    const res = actV(toActV('CART'), ['cart'], ['fisk', 'wynn']);
    expect(res.how).toBe('cart');
  });

  it('the exposure route: the leak on Address night opens the gates', () => {
    const res = actV(toActV('EXPOSE'), ['exposure'], ['tale', 'quill']);
    expect(res.results.exposure).toBe('success');
    expect(res.how).toBe('exposure');
    expect(res.exposure).not.toBe('none');
  });

  it('all three routes combined, with every ally', () => {
    const res = actV(toActV('ALL'), ['paper', 'cart', 'exposure'], ['fisk', 'wynn', 'tale', 'quill', 'pim', 'oske']);
    expect(res.how).toBe('paper');
    expect(res.exposure).not.toBe('none');
    expect(res.oskeFate).toBe('helped');
    expect(res.allies.length).toBeGreaterThanOrEqual(5);
  });

  it('a clerk who looked at nothing still reaches the reunion and the epilogue (fallback, told)', () => {
    const fam: FamilyConfig = { ...defaultFamily(), children: [{ given: 'Bo', sex: 'f' }] };
    const res = actV(toActV('LOOKNOTHING', fam, false), [], []);
    expect(res.how).toBe('fallback');
    expect(res.certainty).toBe('told');
    expect(res.exposure).toBe('none');
  });
});
