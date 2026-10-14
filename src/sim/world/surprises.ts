/**
 * Small random happenings: a coin on the stairs, a cracked pane, a wallet on the kerb. At most one
 * per place per day, drawn from the save seed, idempotent (re-entering a scene doesn't redraw).
 */
import { Rng } from '../rng/rng';
import type { Surprise } from '../../content/schemas';
import type { Game } from '../game';

export type SurpriseWhere = Surprise['where'];

const CHANCE: Record<SurpriseWhere, number> = { morning: 0.25, commute: 0.3, evening: 0.35 };

/** A happening doesn't come round again for this many days (the kettle boiled dry five times in a month). */
export const SURPRISE_COOLDOWN_DAYS = 12;

/** Draw today's surprise for a place (or null). Effects without choices are applied at once. */
export function drawSurprise(g: Game, where: SurpriseWhere): Surprise | null {
  const s = g.state;
  const key = `surprise:${s.day}:${where}`;
  if (s.flags[key] !== undefined) return null;
  s.flags[key] = '';
  const rng = new Rng(s.seed).fork(key);
  if (!rng.chance(CHANCE[where])) return null;
  const recent = (id: string) => {
    const last = s.flags[`surprisedDay:${id}`];
    return typeof last === 'number' && s.day - last < SURPRISE_COOLDOWN_DAYS;
  };
  const pool = g.content.surprises.filter((x) => x.where === where && s.day >= x.minDay && s.day <= x.maxDay && !(x.once && s.flags[`surprised:${x.id}`]) && !recent(x.id) && (!x.if || g.test(x.if)));
  if (!pool.length) return null;
  const pick = rng.weighted(pool, (x) => x.weight);
  s.flags[key] = pick.id;
  s.flags[`surprised:${pick.id}`] = true;
  s.flags[`surprisedDay:${pick.id}`] = s.day;
  if (!pick.choices.length) g.applyEffects(pick.effects);
  return pick;
}

/** Resolve a choice; returns the result line. */
export function chooseSurprise(g: Game, sp: Surprise, index: number): string {
  const c = sp.choices[index];
  if (!c) return '';
  g.applyEffects(c.effects);
  return c.result ? g.text(c.result) : '';
}

/** "+2 cr · health +3" — what an effect did, for the card. */
export function describeEffects(e: Surprise['effects']): string {
  if (!e) return '';
  const out: string[] = [];
  if (e.money) out.push(`${e.money > 0 ? '+' : '−'}${Math.abs(e.money)} cr`);
  if (e.health) out.push(`health ${e.health > 0 ? '+' : '−'}${Math.abs(e.health)}`);
  if (e.fatigue) out.push(e.fatigue < 0 ? 'a little rested' : 'a little more tired');
  return out.join(' · ');
}
