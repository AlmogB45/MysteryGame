/**
 * Round 14 (docs/ROUND14.md): the Help button. When the story has not moved for a while (nothing new learned,
 * no assertion made on the board, for two days or more), a small "?" offers a vague hint: the first thing on
 * the board, in story order, that is open and not yet made, in a line written to point without telling
 * (content/story/help.yaml), and a little more if asked.
 */
import type { Game } from '../game';
import type { Shift } from '../shift/shift';
import { reaches } from '../rules/rules';
import { isPermitForm } from '../cases/permits';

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

/**
 * Round 18 (D-094): Help at the desk, any time — what today's notices ask (who → what to do), and whether one of them
 * is about the person at the window now. The rules of the day, said plainly; never the verdict.
 */
export function deskHelp(g: Game, shift: Shift): Hint {
  const notices = g.rules().filter((r) => r.pin && r.who && r.do);
  const lines = notices.map((r) => `• ${r.who} — ${r.do}`);
  const hint = lines.length ? `Today's notices:\n${lines.join('\n')}` : "No notice is in force today: the Laws and the permits' own conditions are all there is.";
  const c = shift.current;
  let more: string;
  if (!c || !c.petitioner) more = 'Nobody at the window. Ring the bell for the next.';
  else if (!isPermitForm(c.form)) more = 'This one is not an everyday permit: read what they brought, and what they say, before anything else.';
  else {
    const book = shift.deskDocs().find((d) => d.type === 'id_booklet');
    const name = (book?.values.district ?? '').trim();
    const id = g.content.districts.find((d) => d.name.toLowerCase() === name.toLowerCase())?.id;
    const P = g.analysisContext().params;
    const about = [...P.demands, ...P.trays, ...P.lookups].filter((m) => reaches(m, id, c.form)).map((m) => g.content.ruleById.get(m.ruleId)).filter((r): r is NonNullable<typeof r> => !!r);
    const head = about.length ? `${name ? `Their booklet says ${name}. ` : ''}${about.map((r) => `${r.title} is about them: ${r.do}`).join(' ')}` : `${name ? `Their booklet says ${name}. ` : ''}None of today's notices that ask, send to the tray or want a look-up is about them.`;
    more = `${head}\nThen: tie every entry the permit shares with the booklet, the photograph to the face, each date to the calendar, the permit's conditions to what they govern.`;
  }
  return { id: 'desk', hint, more };
}
