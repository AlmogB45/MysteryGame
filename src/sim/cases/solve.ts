/**
 * The perfect clerk: the action a case needs and, for a contest, a correct slip built only from what a
 * player could reach (printing a Ledger record if the truth is there). Used by the headless play-through,
 * the monkey test, the debug overlay (F3) and Gentle mode's hints. Never used to grade.
 */
import type { Shift } from '../shift/shift';
import { actionFor, type Action } from './verdict';
import { contestable, type CorrectionSlip } from './slip';
import type { Case, Issue } from './types';

export interface Solution {
  action: Action;
  slip: CorrectionSlip | null;
  issue: Issue | null;
}

/** Pick a reachable source for an issue, printing a Ledger extract if that is the only way. */
export function reachableSource(shift: Shift, issue: Issue, print = true): string | null {
  const desk = shift.deskDocs();
  for (const s of issue.sources ?? []) {
    if (desk.some((d) => d.id === s)) return s;
    if (s === 'calendar' || s === 'face' || s === 'notice' || s.startsWith('rule:') || s.startsWith('note:')) return s;
  }
  for (const s of issue.sources ?? []) {
    if (!s.startsWith('ledger:')) continue;
    const who = s.slice(7);
    const have = desk.find((d) => d.type === 'ledger_extract' && d.roles.subject === who);
    if (have) return have.id;
    if (print) {
      const doc = shift.print(`civic:${who}`);
      if (doc) return doc.id;
    }
  }
  return null;
}

export function solveCase(shift: Shift, c: Case, print = true): Solution {
  const action = actionFor(c.expected[0] ?? 'APPROVE');
  if (action !== 'CONTEST') return { action, slip: null, issue: null };
  const issue = contestable(c)[0] ?? null;
  if (!issue?.wrong) {
    // Authored contest with no machine-readable fault: circle the request.
    const req = c.docs.find((d) => d.type.startsWith('form_')) ?? c.docs[0];
    return { action, slip: { field: `${req?.id}._form`, value: null, source: req?.id ?? null }, issue: null };
  }
  return { action, slip: { field: issue.wrong, value: issue.truth ?? null, source: reachableSource(shift, issue, print) }, issue };
}

/** Play the current case perfectly. */
export function actPerfectly(shift: Shift): ReturnType<Shift['act']> {
  const c = shift.current;
  if (!c) return null;
  const s = solveCase(shift, c);
  if (s.slip) shift.setSlip(s.slip);
  return shift.act(s.action);
}
