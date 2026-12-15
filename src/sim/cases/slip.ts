/**
 * Correction slips (docs/DESK_REDESIGN.md §4): what is wrong (a circled field), what is true (a value
 * the player has seen), and how they know (a source: a paper, a printed Ledger record, the calendar, a
 * rulebook clause, the face at the window, a thread, or a note from the archive or the Murmur).
 */
import { difference } from './compare';
import type { Case, Doc, Issue } from './types';
import type { Thread } from './thread';

export interface CorrectionSlip {
  /** The circled field: `${docId}.${fieldKey}` (fields may be `_seal`, `_photo`, `_rev`, `_form`) or `face`. */
  field: string;
  /** The true value, chosen from seen values; null for faults that have none. */
  value: string | null;
  /** Source token: a doc id, `calendar`, `rule:<id>`, `face`, `notice`, `thread:<id>`, `note:<entityId>`. */
  source: string | null;
}

/**
 * A contest the clerk can make from one of his own threads: one end of a mismatch is the wrong entry,
 * and the other end is both the truth and the proof (docs/DESK_REDESIGN.md §4, Round 5).
 */
export interface ContestOption {
  threadId: string;
  /** The other end of the thread: what says otherwise. */
  other: string;
  slip: CorrectionSlip;
}

/** Can this end of a thread be the wrong entry? An entry on a paper, or the face; never the calendar, a clause, a permit's printed condition or a hand. */
export function contestableEnd(ref: string): boolean {
  return (
    ref === 'face' ||
    (ref.includes('.') && !ref.startsWith('rule:') && !ref.startsWith('hand:') && !ref.endsWith('._cond'))
  );
}

export type SlipResult = 'full' | 'partial' | 'wrong-reason' | 'none';

export interface SlipScore {
  result: SlipResult;
  /** The issue the slip was matched against. */
  issue: Issue | null;
  valueOk: boolean;
  sourceOk: boolean;
  /** Oske's note for a partial contest. */
  note: string;
}

/** Issues a contest could be about (not red herrings, not restricted matters). */
export function contestable(c: Pick<Case, 'issues'>): Issue[] {
  return c.issues.filter((i) => !!i.wrong && i.severity !== 'restricted');
}

/** Does a source token prove an issue? Extracts count for the Ledger record they print. */
export function sourceProves(issue: Issue, source: string | null, desk: Doc[], threads: Thread[]): boolean {
  if (!source || !issue.sources?.length) return false;
  const ok = new Set(issue.sources);
  const tokenOk = (tok: string): boolean => {
    if (ok.has(tok)) return true;
    const d = desk.find((x) => x.id === tok);
    if (d?.type === 'ledger_extract') {
      const who = d.roles.subject;
      if (who && ok.has(`ledger:${who}`)) return true;
    }
    return false;
  };
  if (source.startsWith('thread:')) {
    const t = threads.find((x) => `thread:${x.id}` === source);
    if (!t) return false;
    // A thread proves it if either end is a proving paper, and the other end isn't just the wrong field itself.
    return [t.a, t.b].some((end) => tokenOk(end.split('.')[0] as string) || tokenOk(end));
  }
  return tokenOk(source) || tokenOk(source.split('.')[0] as string);
}

/** Is the chosen value the truth? */
export function valueIsTrue(issue: Issue, value: string | null): boolean {
  if (issue.truth === undefined || issue.truth === null) return true;
  if (value === null) return !!issue.orNone;
  if (issue.truthAttr === 'revision')
    return (/\d+/.exec(value)?.[0] ?? '') === (/\d+/.exec(issue.truth)?.[0] ?? '-');
  // An expiry fault is answered with today's date.
  const attr = issue.truthAttr === 'expiry' ? 'formDate' : (issue.truthAttr ?? 'text');
  return difference(attr, value, issue.truth) === 'same';
}

/** Score a slip on a case that needed contesting. */
export function scoreSlip(
  c: Pick<Case, 'issues'>,
  slip: CorrectionSlip | null,
  desk: Doc[],
  threads: Thread[],
): SlipScore {
  const issues = contestable(c);
  if (!slip) return { result: 'none', issue: null, valueOk: false, sourceOk: false, note: '' };
  // Authored cases with no machine-readable fault: any careful slip counts.
  if (!issues.length) return { result: 'full', issue: null, valueOk: true, sourceOk: true, note: '' };
  const onField = issues.filter((i) => i.wrong === slip.field || (i.alsoWrong ?? []).includes(slip.field));
  if (!onField.length)
    return {
      result: 'wrong-reason',
      issue: issues[0] ?? null,
      valueOk: false,
      sourceOk: false,
      note: 'You were right to stop it. Not for that reason.',
    };
  let best: SlipScore | null = null;
  for (const i of onField) {
    const valueOk = valueIsTrue(i, slip.value);
    const sourceOk = sourceProves(i, slip.source, desk, threads);
    const s: SlipScore = {
      result: valueOk && sourceOk ? 'full' : 'partial',
      issue: i,
      valueOk,
      sourceOk,
      note:
        valueOk && sourceOk
          ? ''
          : !valueOk
            ? 'Right entry. Wrong correction — look again at what the papers actually say.'
            : 'Right entry, right correction. But that paper doesn’t prove it.',
    };
    if (!best || (s.result === 'full' && best.result !== 'full')) best = s;
  }
  return best as SlipScore;
}
