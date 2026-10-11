/**
 * Progression audit (docs/PROGRESSION.md): for every case that needs a contest, how many independent
 * routes lead to the proof? A route is a reachable source: a paper on the desk, the Ledger (printable at
 * the terminal), the wall calendar, a rulebook clause in force, the face at the window, the forms notice,
 * or something learned elsewhere (archive, Murmur) and in the notebook.
 */
import type { Game } from '../game';
import type { Case, Issue } from '../cases/types';
import { acceptedActions } from '../cases/verdict';
import { contestable } from '../cases/slip';

export interface AuditRow {
  day: number;
  caseId: string;
  authored: boolean;
  form: string;
  kind: string;
  wrong: string;
  truth: string;
  routes: string[];
}

export function routesFor(g: Game, c: Case, issue: Issue, deskDocs: { id: string; type: string }[] = []): string[] {
  const all = [...c.docs, ...deskDocs];
  const docs = new Set(all.map((d) => d.id));
  const rules = new Set(g.rules(c.day).map((r) => `rule:${r.id}`));
  const out = new Set<string>();
  for (const s of issue.sources ?? []) {
    if (docs.has(s)) out.add(`paper:${all.find((d) => d.id === s)?.type}`);
    else if (s.startsWith('ledger:')) out.add('ledger');
    else if (s === 'calendar' || s === 'face' || s === 'notice') out.add(s);
    else if (s.startsWith('rule:') && rules.has(s)) out.add('rulebook');
    else if (s.startsWith('note:') && g.content.entities.has(s.slice(5))) out.add(`notebook:${s.slice(5)}`);
  }
  return [...out];
}

/** Every contest-needing case from day `from` to `to` for this game's seed. */
export function auditCases(g: Game, from = 1, to = 37): AuditRow[] {
  const rows: AuditRow[] = [];
  const keepDay = g.state.day;
  for (let d = from; d <= to; d++) {
    g.state.day = d;
    const plan = g.planFor(d);
    for (const c of plan.cases) {
      if (!acceptedActions(c).includes('CONTEST') || acceptedActions(c).includes('RECORD')) continue;
      const issue = contestable(c)[0];
      rows.push({
        day: d,
        caseId: c.id,
        authored: !!c.authored,
        form: c.form,
        kind: issue?.kind ?? '(none)',
        wrong: issue?.wrong ?? '(none)',
        truth: issue?.truth ?? '—',
        routes: issue ? routesFor(g, c, issue, plan.deskDocs) : [],
      });
    }
  }
  g.state.day = keepDay;
  return rows;
}
