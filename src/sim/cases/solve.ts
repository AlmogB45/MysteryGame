/**
 * The perfect clerk: the action a case needs and, for a contest, a correct slip built only from what a
 * player could reach (printing a Ledger record if the truth is there). Used by the headless play-through,
 * the monkey test, the debug overlay (F3) and Gentle mode's hints. Never used to grade.
 */
import type { Shift } from '../shift/shift';
import { actionFor, type Action } from './verdict';
import { contestable, scoreSlip, type CorrectionSlip } from './slip';
import { pullThread, refFromKey } from './thread';
import { refValue, type XRef } from './crossref';
import { docType } from './analyze';
import type { Case, Issue } from './types';

export interface Solution {
  action: Action;
  slip: CorrectionSlip | null;
  issue: Issue | null;
}

/** Pick a reachable source for an issue, printing a Ledger extract if that is the only way. */
export function reachableSource(shift: Shift, issue: Issue, print = true): string | null {
  const desk = shift.deskDocs();
  // (When only the Ledger holds the true value — a borrowed number, Round 18 — print it first, so the slip can say it.)
  const truth = issue.truth;
  const onlyLedger = !!truth && (issue.sources ?? []).some((s) => s.startsWith('ledger:')) && !desk.some((d) => Object.values(d.values).includes(truth));
  for (const s of onlyLedger ? [] : (issue.sources ?? [])) {
    if (desk.some((d) => d.id === s)) return s;
    if (s === 'calendar' || s === 'face' || s === 'notice' || s.startsWith('rule:') || s.startsWith('note:'))
      return s;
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
  // Round 18 (D-093): what the day's notices ask of every such bearer first: the paper asked for; the name looked up.
  if (shift.current === c) {
    if (c.demand && !c.demand.asked) shift.askForPaper();
    if (shift.noticeSkipped(c)) shift.query({ name: c.docs.find((d) => d.type === 'id_booklet')?.values.name ?? '' });
  }
  const action = actionFor(c.expected[0] ?? 'APPROVE');
  if (action !== 'CONTEST') return { action, slip: null, issue: null };
  const issue = contestable(c)[0] ?? null;
  if (!issue?.wrong) {
    // Authored contest with no machine-readable fault: circle the request.
    const req = c.docs.find((d) => d.type.startsWith('form_')) ?? c.docs[0];
    return { action, slip: { field: `${req?.id}._form`, value: null, source: req?.id ?? null }, issue: null };
  }
  return {
    action,
    slip: { field: issue.wrong, value: issue.truth ?? null, source: reachableSource(shift, issue, print) },
    issue,
  };
}

/** Play the current case perfectly. */
export function actPerfectly(shift: Shift): ReturnType<Shift['act']> {
  const c = shift.current;
  if (!c) return null;
  const s = solveCase(shift, c);
  if (s.slip) shift.setSlip(s.slip);
  return shift.act(s.action);
}

/**
 * The one-thread route to a contest (docs/DESK_REDESIGN.md §11): the two things a clerk could click so
 * that choosing the first as the wrong end makes an exact slip. Prints the Ledger when the truth is
 * there, as a player would. Null when no single thread can show the fault (the pen's cases). Used by the
 * last of Oske's hints and by tests; never to grade.
 */
export function threadRoute(
  shift: Shift,
  c: Case,
  print = true,
): { wrong: XRef; other: XRef; slip: CorrectionSlip } | null {
  const issue = contestable(c)[0];
  if (!issue?.wrong) return null;
  if (print) reachableSource(shift, issue, true);
  const content = shift.content;
  const desk = shift.deskDocs();
  const others: XRef[] = [{ kind: 'calendar' }, { kind: 'face' }];
  for (const r of shift.rulesInForce())
    if (r.cite || r.check || r.bar || r.demand || Object.keys(r.requires).length || /seal/i.test(r.text))
      others.push({ kind: 'rule', ruleId: r.id });
  for (const d of desk) {
    for (const f of docType(content, d)?.fields ?? [])
      others.push({ kind: 'field', docId: d.id, field: f.key });
    for (const k of ['_rev', '_seal', '_photo', '_sig', '_form'])
      others.push({ kind: 'field', docId: d.id, field: k });
  }
  for (const end of [issue.wrong, ...(issue.alsoWrong ?? [])]) {
    const wrong = refFromKey(end);
    for (const other of others) {
      if (
        other.kind === 'field' &&
        wrong.kind === 'field' &&
        other.docId === wrong.docId &&
        other.field === wrong.field
      )
        continue;
      const t = pullThread(content, c, desk, wrong, other, shift.plan.date);
      if (t.result !== 'mismatch' || t.explained) continue;
      const slip: CorrectionSlip = {
        field: end,
        value: refValue(content, c, desk, other, shift.plan.date, wrong),
        source: `thread:${t.id}`,
      };
      if (scoreSlip(c, slip, desk, [t]).result === 'full') return { wrong, other, slip };
    }
  }
  return null;
}
