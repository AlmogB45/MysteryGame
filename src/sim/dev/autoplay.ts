/**
 * A scripted clerk that plays the simulation headlessly: used by the act tests and the full
 * play-through. It stamps what the rules require, answers calls, reads what the story puts in front
 * of it, visits the archive, fills the Private Ledger with the true answers, budgets sensibly and sleeps.
 */
import { worldVars } from '../world/worldvars';
import type { Game } from '../game';
import type { Shift } from '../shift/shift';
import { actPerfectly } from '../cases/solve';
import { acceptedActions } from '../cases/verdict';
import { resolveDialogue, type ChoicePicker } from '../story/dialogue';
import { resolveRoutes } from '../act5/act5';

export interface ClerkOptions {
  pick?: ChoicePicker;
  /** Get this case wrong on purpose (default: never). */
  mistake?: (caseId: string) => boolean;
  /** Read archive cards on evenings when the archive is open. */
  archive?: boolean;
  /** Fill assertions with the right answers whenever they're answerable. */
  deduce?: boolean;
  log?: string[];
}

export function playShift(g: Game, o: ClerkOptions = {}): void {
  const plan = g.planFor();
  const s = g.startShift();
  // Story papers on the desk are read.
  for (const d of plan.deskDocs) g.learn(d.entities ?? []);
  let n = 0;
  for (;;) {
    const c = s.next();
    if (!c || n > plan.quota + 2) break;
    for (const d of c.docs) g.learn(d.entities ?? []);
    if (o.mistake?.(c.id)) actWrongly(s);
    else actPerfectly(s);
    for (const call of s.takeCalls()) resolveDialogue(g, call, o.pick);
    for (const h of s.takeHatch()) resolveDialogue(g, h, o.pick);
    s.tick(40);
    for (const call of s.takeCalls()) resolveDialogue(g, call, o.pick);
    for (const h of s.takeHatch()) resolveDialogue(g, h, o.pick);
    // Tube deliveries are collected.
    for (const d of g.archive.due(g.day, s.clock)) {
      g.archive.markDelivered(d.itemId);
      if (d.card) g.archive.viewCard(d.card);
      if (d.item) {
        g.learn(d.item.learn);
        g.learn(d.item.doc.entities ?? []);
        g.applyEffects(d.item.effects);
        if (d.item.doc.beat) resolveDialogue(g, d.item.doc.beat, o.pick);
      }
    }
    n++;
  }
  s.tick(1000);
  for (const call of s.takeCalls()) resolveDialogue(g, call, o.pick);
  for (const h of s.takeHatch()) resolveDialogue(g, h, o.pick);
  if (plan.script?.shiftOutro) resolveDialogue(g, plan.script.shiftOutro, o.pick);
  g.finishShift();
}

export function playDay(g: Game, o: ClerkOptions = {}): void {
  const plan = g.beginDay();
  for (const m of plan.script?.morning ?? []) resolveDialogue(g, m, o.pick);
  for (const id of plan.mail) {
    const l = g.content.letters.get(id);
    if (l) g.learn(l.learn);
  }
  if (plan.script?.shiftIntro && !plan.rest) resolveDialogue(g, plan.script.shiftIntro, o.pick);
  // Morning tube deliveries.
  for (const d of g.archive.due(g.day, 8 * 60 + 30)) {
    g.archive.markDelivered(d.itemId);
    if (d.item) {
      g.learn(d.item.learn);
      g.learn(d.item.doc.entities ?? []);
      g.applyEffects(d.item.effects);
      if (d.item.doc.beat) resolveDialogue(g, d.item.doc.beat, o.pick);
    }
    if (d.card) g.archive.viewCard(d.card);
  }
  if (!plan.rest) playShift(g, o);
  else g.state.phase = 'evening';
  // Evening.
  if (plan.script?.eveningScene === 'Wall') visitWall(g);
  for (const e of plan.script?.evening ?? []) resolveDialogue(g, e, o.pick);
  if (o.archive && g.hasTool('archive')) {
    for (const sec of g.archive.sections()) {
      if (!g.archive.isOpen(sec.id)) continue;
      for (const dr of sec.drawers) for (const card of g.archive.cards(sec.id, dr.id)) g.archive.viewCard(card);
    }
  }
  if (o.deduce && g.hasTool('pinboard')) deduceAll(g);
  const gate = g.actGateCheck();
  if (gate?.assisted.length) resolveDialogue(g, `assist.act${gate.act}`, o.pick);
  // Read her letters once.
  for (const l of g.content.letters.values()) if (l.from === 'spouse' && !g.state.lettersRead.includes(l.id)) {
    g.state.lettersRead.push(l.id);
    g.learn(l.learn);
  }
  g.state.budget = { coal: true, rations: true, medicine: g.state.meters.health < 60, extras: [] };
}

/** Fill every open assertion whose answers are all known. */
export function deduceAll(g: Game): string[] {
  const done: string[] = [];
  for (const ch of g.deduction.openChapters()) {
    for (const a of g.deduction.assertions(ch)) {
      if (g.deduction.isConfirmed(a.id)) continue;
      if (!a.slots.every((s) => g.deduction.isKnown(s.answer))) continue;
      a.slots.forEach((s, i) => {
        const r = g.deduction.fill(a.id, i, s.answer);
        done.push(...r.confirmed);
      });
    }
  }
  return done;
}

/** Try the archive codes the story teaches (by their clue entities). */
export function tryKnownCodes(g: Game): void {
  const k = (x: string) => g.state.knowledge.includes(x);
  const wv = worldVars(g.state.seed);
  if (k('clue.pim-blotter') && k(wv.amberRule.dateEntity)) g.archive.tryCode('amber', wv.amberRule.code);
  if (k('clue.oske-liesl')) g.archive.tryCode('crimson', wv.crimsonCode);
  if (k('clue.four-bells')) g.archive.tryCode('heron', '4910');
}

/** The Remembrance-night walk along the Wall (the Wall scene's discoveries). */
export function visitWall(g: Game): void {
  g.learn(['clue.family-on-wall', 'person.liesl', 'person.nell', 'person.bel', 'clue.oske-liesl', 'place.memorial-wall']);
  g.applyEffects({ collect: ['song:lantern-carol'] });
  resolveDialogue(g, 'wall.oske');
}

/** Do the wrong thing with the current case: record a bad paper, or contest a good one (with a slip). */
export function actWrongly(s: Shift): ReturnType<Shift['act']> {
  const c = s.current;
  if (!c) return null;
  const ok = acceptedActions(c);
  if (ok.includes('RECORD')) {
    const req = c.docs.find((d) => d.type.startsWith('form_')) ?? c.docs[0];
    s.setSlip({ field: `${req?.id}.name`, value: 'Nobody', source: req?.id ?? null });
    return s.act('CONTEST');
  }
  return s.act('RECORD');
}

// ------------------------------------------------------------------ developer mode (docs/DEVMODE.md)

/** Where a fast-forward stops on its day: before anything happens, or after the day's shift. */
export type ForwardStage = 'morning' | 'evening';

export interface ForwardOptions {
  /** Fill the Private Ledger's sentences as soon as they can be (a careful player). Default true. */
  deduce?: boolean;
  /** Read the archive and copy the posts that matter (a careful player). Default true. */
  careful?: boolean;
  /** Called after each day is played, for a progress bar. */
  onDay?: (day: number) => void;
}

/** The archive cards a careful player is sure to have read by Act V (the act tests read the same). */
const KEY_CARDS = ['c.order', 'c.staging', 'c.roster', 'g.lantern-register', 'a.findex-lantern', 'h.register-others'];

/** One whole day, played and slept by a careful clerk. False if the night ended the game. */
export function forwardDay(g: Game, o: ForwardOptions = {}): boolean {
  const careful = o.careful !== false;
  playDay(g, { archive: careful, deduce: o.deduce !== false });
  tryKnownCodes(g);
  if (careful) {
    for (const e of g.murmur.feed(g.day, 1439)) if (e.post.weight >= 2 && !e.deleted) g.pinPost(e.post.id);
    if (g.hasTool('archive')) {
      for (const id of KEY_CARDS) {
        const card = g.content.cardById.get(id);
        const sec = card ? g.archive.sectionOfCard(card) : null;
        if (card && sec && g.archive.isOpen(sec)) {
          g.archive.viewCard(card);
          g.addNote(g.archive.noteFor(card));
        }
      }
    }
  }
  // A dev save never starves: the point is to get somewhere.
  g.state.meters.money = Math.max(g.state.meters.money, 30);
  o.onDay?.(g.day);
  return !g.sleep().gameOver;
}

/**
 * Having reached the target day's morning (`forwardDay` until then), stop there or play its shift and stop
 * at its evening. Day 37 resolves Act V (by whatever routes were readied; the fallback always holds) and
 * begins the epilogue.
 */
export function forwardFinish(g: Game, target: number, stage: ForwardStage = 'morning', o: ForwardOptions = {}): void {
  if (target >= 37) {
    g.beginDay();
    const res = resolveRoutes(g);
    for (const id of [`end.way.${res.how}`, 'end.reunion', res.exposure !== 'none' ? 'end.public.exposed' : 'end.public.quiet']) resolveDialogue(g, id);
    g.beginEpilogue();
    return;
  }
  if (stage === 'evening' && g.day <= 35) {
    const plan = g.beginDay();
    for (const m of plan.script?.morning ?? []) resolveDialogue(g, m);
    if (plan.script?.shiftIntro && !plan.rest) resolveDialogue(g, plan.script.shiftIntro);
    if (!plan.rest) playShift(g, { archive: o.careful !== false, deduce: o.deduce !== false });
    g.state.phase = 'evening';
  } else g.state.phase = 'morning';
}

/**
 * Play a game forward to `day` the way a careful clerk would: every case right, every call answered, the
 * archive read, the board filled. Stops at that day's morning (nothing of it begun) or its evening (its
 * shift played). Day 36 stops at four bells; day 37 is the epilogue.
 */
export function fastForward(g: Game, day: number, stage: ForwardStage = 'morning', o: ForwardOptions = {}): void {
  const target = Math.max(1, Math.min(37, day));
  while (g.day < Math.min(target, 36)) if (!forwardDay(g, o)) return;
  forwardFinish(g, target, stage, o);
}
