/**
 * Round 13 (docs/ROUND13.md): what the person at the window says to the clerk's decision — matched to what
 * the decision was and whether it was right, in one of four tones (funny, angry, sad, neutral) that their
 * personality leans toward.
 *
 * Outcomes:
 *   recorded         a good permit recorded              ("Ta. That's a weight off.")
 *   waved-through    a bad permit recorded anyway        (the bearer knows, or doesn't)
 *   caught           a fault contested                   (by the fault, in their own words, when written)
 *   contested-clean  a good permit contested             (indignation, disbelief)
 *   trayed           sent upstairs, rightly              (fear of upstairs)
 *   trayed-needless  sent upstairs for nothing           (bewilderment)
 * A person with a story of their own (a story case, a vignette) keeps the lines written for them.
 */
import { Rng } from '../rng/rng';
import type { Game } from '../game';
import type { Case, Stamp } from '../cases/types';
import type { ReactionOutcome, Tone } from '../../content/schemas';
import type { Action } from '../cases/verdict';

export type { ReactionOutcome, Tone };

/** What the decision amounts to, from the bearer's side of the glass. */
export function outcomeOf(c: Case, action: Action, correct: boolean): ReactionOutcome {
  const clean = c.expected.includes('APPROVE');
  switch (action) {
    case 'TRAY':
      return c.expected.includes('REFER') ? 'trayed' : 'trayed-needless';
    case 'CONTEST':
      return !correct && clean ? 'contested-clean' : 'caught';
    default:
      return correct || clean ? 'recorded' : 'waved-through';
  }
}

const DEFAULT_TONES: Record<Tone, number> = { funny: 2, angry: 2, sad: 2, neutral: 3 };

/** The tone this person takes it in: their personality's leaning, the day's roll. */
export function toneFor(g: Game, c: Case, outcome: ReactionOutcome): Tone {
  const pers = c.petitioner?.personality ? g.content.personalities.find((p) => p.id === c.petitioner?.personality) : undefined;
  const w = { ...DEFAULT_TONES, ...(pers?.tones ?? {}) };
  // Some outcomes pull every temper one way: nobody laughs at being sent upstairs for nothing quite so often.
  if (outcome === 'contested-clean') w.angry += 2;
  if (outcome === 'trayed') w.sad += 1;
  if (outcome === 'recorded') w.funny += 1;
  const rng = new Rng(`${g.state.seed}:tone:${c.id}:${outcome}`);
  return rng.weighted(['funny', 'angry', 'sad', 'neutral'] as Tone[], (t) => w[t]);
}

/**
 * The reaction line, and its tone. Story people keep their own lines; everyone else answers from the pools,
 * by fault first when a fault was caught and there are words for it.
 */
export function reactionFor(g: Game, c: Case, action: Action, ruling: Stamp, correct: boolean): { text: string; tone: Tone } {
  const p = c.petitioner;
  if (!p) return { text: '', tone: 'neutral' };
  const outcome = outcomeOf(c, action, correct);
  const tone = toneFor(g, c, outcome);
  // Written for this person (a story case, a vignette, a fault's own aftermath).
  const own = p.own?.[ruling];
  if (own) return { text: own, tone };
  if ((c.authored || c.vignette) && p.after[ruling]) return { text: p.after[ruling] as string, tone };
  const rng = new Rng(`${g.state.seed}:react:${c.id}:${outcome}`);
  const R = g.content.reactions;
  const byFault = outcome === 'caught' && c.intent.error ? R.byFault[c.intent.error]?.[tone] : undefined;
  const general = R.byOutcome[outcome]?.[tone] ?? [];
  // A personality's own word on the outcome, now and then (the elderly lady's "I like the bus").
  const persLines = c.petitioner?.personality ? g.content.personalities.find((x) => x.id === c.petitioner?.personality)?.after[ruling] : undefined;
  let pool: string[] = general;
  if (byFault?.length && rng.chance(0.65)) pool = byFault;
  else if (persLines?.length && outcome !== 'contested-clean' && outcome !== 'trayed-needless' && outcome !== 'waved-through' && rng.chance(0.25)) pool = persLines;
  if (!pool.length) return { text: p.after[ruling] ?? '', tone };
  return { text: g.text(rng.pick(pool), { name: p.name }), tone };
}
