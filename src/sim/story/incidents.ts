/**
 * Round 17 (docs/ROUND17.md, D-089): trouble at the window. Most people take a refusal with words (reactions.ts);
 * some do something. Who does what is drawn from their temper and what was decided, by a seeded roll per case, so
 * a save replays the same day the same way:
 *
 *   gun      refused, angry, from day 12: rare; once for certain by day 15 (the first in a save), then never within
 *            six days of the last. Pull the shutter, then ring for the guard.
 *   ink      refused, angry, from day 4: an inkpot at the glass (wipe it, or let it dry there).
 *   fist     refused, angry, from day 2: a fist on the glass; a crack for the rest of the day.
 *   tear     refused, sad or angry, from day 3: the permit torn up in front of the clerk.
 *   snatch   a fault they knew of, caught (a forgery, someone else's papers), from day 5: the papers grabbed back.
 *   faint    anyone of sixty-four or more, whatever was decided, from day 3: ring for the porter.
 *   sitdown  refused, sad, from day 6: they will not leave (ring for the guard, or wait it out).
 *
 * What the clerk does about it decides how it ends and what it costs (TUNING.round17.incident).
 */
import { Rng } from '../rng/rng';
import type { Game } from '../game';
import type { Case } from '../cases/types';
import type { IncidentKind, ReactionOutcome, Tone } from '../../content/schemas';
import { ageOn } from '../cases/permits';
import { TUNING } from '../tuning';

export type { IncidentKind };

/** Lines marked [m] or [f] are said only of a man or a woman; the mark is taken off. */
export function linesFor(lines: string[], sex: 'm' | 'f' | undefined): string[] {
  return lines.filter((l) => !/^\[[mf]\] /.test(l) || !sex || l.startsWith(`[${sex}] `)).map((l) => l.replace(/^\[[mf]\] /, ''));
}

export interface Incident {
  kind: IncidentKind;
  /** What they say or do (their bubble). */
  line: string;
}

const REFUSED: ReactionOutcome[] = ['caught', 'contested-clean', 'trayed', 'trayed-needless'];
/** Faults whose bearers knew the paper was bad (they run with it). */
const KNEW = ['forged-crude', 'forged-careful', 'forged-invisible', 'forged-seal', 'photo-other', 'permit-other-person', 'altered', 'void'];

/** Does this person do something, and what? Null for nearly everybody. `already`: incidents so far this shift. */
export function incidentFor(g: Game, c: Case, outcome: ReactionOutcome, tone: Tone, already: number): Incident | null {
  const p = c.petitioner;
  // Story people keep their own scenes; the generated public is who makes trouble.
  if (!p || c.authored || c.vignette || already >= TUNING.round17.incidentsPerShift) return null;
  const day = g.state.day;
  const rng = new Rng(`${g.state.seed}:incident:${c.id}`);
  const refused = REFUSED.includes(outcome);
  const T = TUNING.round17.chance;
  const sex = c.subjectId ? g.population.byId.get(c.subjectId)?.sex : undefined;
  const pick = (kind: IncidentKind): Incident | null => {
    const lines = linesFor(g.content.incidents[kind]?.start ?? [], sex);
    return lines.length ? { kind, line: g.text(rng.pick(lines)) } : null;
  };
  // The gun: once for certain by day 15, angry or not; otherwise only the angry, rarely, and not twice in a week.
  const lastGun = g.state.flags['incident:gun'];
  if (refused && day >= 12 && (lastGun === undefined || day - Number(lastGun) >= 6)) {
    const due = lastGun === undefined && (day >= 15 || tone === 'angry');
    if (due || (tone === 'angry' && rng.chance(T.gun))) return pick('gun');
  }
  const subject = c.subjectId ? g.population.byId.get(c.subjectId) : undefined;
  const age = subject ? ageOn(subject.birth, g.today) : 0;
  if (day >= 3 && age >= 64 && rng.chance(T.faint)) return pick('faint');
  if (outcome === 'caught' && day >= 5 && KNEW.includes(c.intent?.error ?? '') && rng.chance(T.snatch)) return pick('snatch');
  if (!refused) return null;
  if (tone === 'angry' && day >= 4 && rng.chance(T.ink)) return pick('ink');
  if (tone === 'angry' && day >= 2 && rng.chance(T.fist)) return pick('fist');
  if ((tone === 'sad' || tone === 'angry') && day >= 3 && rng.chance(T.tear)) return pick('tear');
  if (tone === 'sad' && day >= 6 && rng.chance(T.sitdown)) return pick('sitdown');
  return null;
}

/** How it ends: the cost of the clerk's response, and the words for it. */
export function resolveIncident(g: Game, kind: IncidentKind, response: string, seedKey: string, sex?: 'm' | 'f'): string {
  const fx = TUNING.round17.incident[kind]?.[response] ?? {};
  if (fx.fatigue) g.adjust('fatigue', fx.fatigue, `incident: ${kind}`);
  if (fx.standing) g.adjust('standing', fx.standing, `incident: ${kind}`);
  if (fx.scrutiny) g.adjust('scrutiny', fx.scrutiny, `incident: ${kind}`);
  if (fx.minutes) g.shift?.tick(fx.minutes);
  if (kind === 'gun') g.setFlag('incident:gun', g.state.day);
  g.setFlag(`incident:${kind}:count`, Number(g.state.flags[`incident:${kind}:count`] ?? 0) + 1);
  const lines = linesFor(g.content.incidents[kind]?.after[response] ?? [], sex);
  return lines.length ? g.text(new Rng(`${g.state.seed}:incident-after:${seedKey}`).pick(lines)) : '';
}
