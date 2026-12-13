/**
 * Round 14 (docs/ROUND14.md): the Help button. When the story has not moved for a while (nothing new learned,
 * no assertion made on the board, for two days or more), a small "?" offers a vague hint: the first thing on
 * the board, in story order, that is open and not yet made, in a line written to point without telling
 * (content/story/help.yaml), and a little more if asked.
 */
import type { Game } from '../game';

/** Days the story may stand still before Help is offered. */
export const HELP_AFTER_DAYS = 2;

export interface Hint {
  id: string;
  hint: string;
  more?: string;
}

/** The day the story last moved (something learned, an assertion made). */
export function lastProgressDay(g: Game): number {
  const d = g.state.flags['progress:day'];
  if (typeof d === 'number') return d;
  // A save from before Round 14 (or a jump): the clock starts now, not on day 1.
  g.state.flags['progress:day'] = g.state.day;
  return g.state.day;
}

/** Has the story stood still long enough to offer help? (Sundays count: the evening is long.) */
export function stuck(g: Game): boolean {
  return g.state.day - lastProgressDay(g) >= HELP_AFTER_DAYS;
}

/** The next thing to find, as a vague hint: the first open assertion on the board not yet made. */
export function nextHint(g: Game): Hint | null {
  const help = g.content.help;
  const d = g.deduction;
  for (const ch of d.openChapters())
    for (const a of d.assertions(ch)) {
      if (g.state.assertions[a.id]?.confirmed) continue;
      const h = help.get(a.id);
      if (h) return { id: a.id, hint: g.text(h.hint), more: h.more ? g.text(h.more) : undefined };
    }
  const start = help.get('start');
  return !g.hasTool('pinboard') && start ? { id: 'start', hint: g.text(start.hint), more: start.more ? g.text(start.more) : undefined } : null;
}

/** Help is offered: the story stands still and there is something to point at. */
export function helpOffered(g: Game): Hint | null {
  return stuck(g) ? nextHint(g) : null;
}
