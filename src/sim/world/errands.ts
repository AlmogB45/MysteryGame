/**
 * Round 11 (docs/ROUND11.md): the flat and the street as places to do things, and his thoughts as he goes.
 *  - Asides: what he thinks on coming into a place (content/story/asides.yaml), once each, one a place a day.
 *  - The flat: breakfast at the stove (fatigue), the things in it (lines that change as he learns), the
 *    notebook of what he knows (the journal's notes, gathered), the rent tin.
 *  - The kiosk: tea from the urn (fatigue), and Vida Prest's line of the morning, which may go on the board.
 * Everything is once a day, kept in flags (no save migration).
 */
import type { Game } from '../game';
import type { Aside, KioskLine } from '../../content/schemas';
import { TUNING } from '../tuning';

export type AsidePlace = Aside['where'];

/** The thought he has on coming into a place today, if one is waiting (not yet marked seen). */
export function asideFor(g: Game, where: AsidePlace): Aside | null {
  const day = g.state.day;
  if (g.state.flags[`aside:${where}:${day}`]) return null;
  return g.content.asides.find((a) => a.where === where && day >= a.minDay && day <= a.maxDay && !g.state.flags[`aside:${a.id}`] && (!a.if || g.test(a.if))) ?? null;
}

/** He has had that thought: never again, and no other in that place today. */
export function markAside(g: Game, a: Aside): void {
  g.setFlag(`aside:${a.id}`);
  g.setFlag(`aside:${a.where}:${g.state.day}`);
}

// ------------------------------------------------------------------ the flat

export type Breakfast = 'bread' | 'tea';

export function hadBreakfast(g: Game): boolean {
  return !!g.state.flags[`breakfast:${g.state.day}`];
}

/** Bread and dripping (a crown: less tired, a little better) or tea (free: a little less tired). */
export function breakfast(g: Game, kind: Breakfast): { ok: boolean; why?: 'done' | 'money' } {
  if (hadBreakfast(g)) return { ok: false, why: 'done' };
  const t = TUNING.round11;
  if (kind === 'bread') {
    if (g.state.meters.money < t.breakfast.cost) return { ok: false, why: 'money' };
    g.adjust('money', -t.breakfast.cost, 'breakfast');
    g.adjust('fatigue', t.breakfast.fatigue, 'breakfast');
    g.adjust('health', t.breakfast.health, 'breakfast');
  } else g.adjust('fatigue', t.teaAtHome.fatigue, 'tea');
  g.setFlag(`breakfast:${g.state.day}`, kind);
  return { ok: true };
}

/** What an object in the flat says to him today: its last line whose day and condition hold. */
export function homeObjectText(g: Game, id: string): string | null {
  const o = g.content.homeObjects.get(id);
  if (!o) return null;
  const day = g.state.day;
  const fit = o.lines.filter((l) => day >= l.minDay && day <= l.maxDay && (!l.if || g.test(l.if)));
  const l = fit[fit.length - 1];
  return l ? g.text(l.text) : null;
}

/** The notebook on the table: what he knows so far, in his own words (the journal's notes that hold). */
export function whatIKnow(g: Game): string[] {
  return g.content.journalNotes
    .filter((n) => !n.if || g.test(n.if))
    .map((n) => g.text(n.text).replace(/^\(\s*(?:What I know:\s*)?/i, '').replace(/\)\s*$/, ''))
    .map((t) => t.charAt(0).toUpperCase() + t.slice(1));
}

/** The rent tin: money, and what tonight will cost at the least (rent and rations). */
export function purse(g: Game): { money: number; rent: number; rations: number; owed: number } {
  return { money: g.state.meters.money, rent: TUNING.costs.rent, rations: TUNING.costs.rations, owed: g.state.daysInDebt };
}

// ------------------------------------------------------------------ the kiosk

export const KIOSK_KEEPER = 'Vida Prest';

/** Today's line from the kiosk keeper (null on a day she has nothing). */
export function kioskLineToday(g: Game): KioskLine | null {
  const day = g.state.day;
  const fit = g.content.kiosk.filter((k) => k.day === day && (!k.if || g.test(k.if)));
  return fit[fit.length - 1] ?? null;
}

/**
 * Ask Vida what's being said. Her line of the day; the first time, a line worth keeping goes on the board
 * (and teaches what it teaches). Null if she has nothing today.
 */
export function askKiosk(g: Game): { text: string; pinned: boolean } | null {
  const k = kioskLineToday(g);
  if (!k) return null;
  const text = g.text(k.text);
  let pinned = false;
  if (!g.state.flags[`kiosk:${g.state.day}`]) {
    g.setFlag(`kiosk:${g.state.day}`);
    if (k.learn.length) g.learn(k.learn);
    if (k.note) pinned = g.addNote({ id: `kiosk:${g.state.day}`, kind: 'note', title: `${KIOSK_KEEPER}, at the kiosk`, summary: text, day: g.state.day, entities: [...k.learn] });
  }
  return { text, pinned };
}

/** Tea from the urn: a crown, a little less tired. Once a morning. */
export function kioskTea(g: Game): { ok: boolean; why?: 'done' | 'money' } {
  if (g.state.flags[`kioskTea:${g.state.day}`]) return { ok: false, why: 'done' };
  const t = TUNING.round11.kioskTea;
  // Sunday the 28th, she gives it him (asides.yaml): no charge that morning.
  const free = g.state.day === 28;
  if (!free && g.state.meters.money < t.cost) return { ok: false, why: 'money' };
  if (!free) g.adjust('money', -t.cost, 'tea at the kiosk');
  g.adjust('fatigue', t.fatigue, 'tea at the kiosk');
  g.setFlag(`kioskTea:${g.state.day}`);
  return { ok: true };
}
