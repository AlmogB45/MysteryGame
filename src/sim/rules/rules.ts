/**
 * Rulebook: which clauses are active on a day, and the merged parameters the analyzer uses.
 */
import type { Content } from '../../content/loader';
import type { Rule } from '../../content/schemas';
import { VISIT_MAX_DAYS, WORK_MIN_AGE } from '../cases/permits';

export interface RuleParams {
  refer: Set<string>;
  seal: Set<string>;
  revision: Record<string, number>;
  requires: Record<string, string[]>;
  permitDistricts: Set<string>;
  allow: { form?: string; when?: string; verdict: string; tag: string; ruleId: string }[];
  /** Booklets from these districts may be this many days out of date (the Saltmere flood). */
  grace: { district: string; days: number; ruleId: string }[];
  /** Round 16: the longest visit and the youngest worker today (a notice may change them). */
  visitMax: number;
  workMin: number;
  /** Round 18 (D-093): papers demanded, permits for the tray, bearers to look up — by district and form. */
  demands: { ruleId: string; paper: string; district?: string; forms?: string[] }[];
  trays: { ruleId: string; district: string; forms?: string[] }[];
  lookups: { ruleId: string; district: string; forms?: string[] }[];
}

/** Does a notice's district/forms reach a bearer of `district` (an id) on `form`? */
export function reaches(m: { district?: string; forms?: string[] }, district: string | undefined, form: string): boolean {
  return (!m.district || m.district === district) && (!m.forms || m.forms.includes(form));
}

export function activeRules(content: Content, day: number, extra: string[] = [], suppressed: string[] = []): Rule[] {
  return content.rules
    .filter((r) => (r.from <= day && (r.until === undefined || day <= r.until)) || extra.includes(r.id))
    .filter((r) => !suppressed.includes(r.id))
    .sort((a, b) => a.from - b.from || a.id.localeCompare(b.id));
}

export function mergeParams(rules: Rule[]): RuleParams {
  const p: RuleParams = { refer: new Set(), seal: new Set(), revision: {}, requires: {}, permitDistricts: new Set(), allow: [], grace: [], visitMax: VISIT_MAX_DAYS, workMin: WORK_MIN_AGE, demands: [], trays: [], lookups: [] };
  for (const r of rules) {
    for (const c of r.refer) p.refer.add(c);
    for (const c of r.seal) p.seal.add(c);
    Object.assign(p.revision, r.revision);
    Object.assign(p.requires, r.requires);
    for (const d of r.permitDistricts) p.permitDistricts.add(d);
    for (const a of r.allow) p.allow.push({ ...a, ruleId: r.id });
    if (r.graceExpiry) p.grace.push({ ...r.graceExpiry, ruleId: r.id });
    if (r.visitMax) p.visitMax = r.visitMax;
    if (r.workMin) p.workMin = r.workMin;
    if (r.demand) p.demands.push({ ruleId: r.id, paper: r.demand.paper, district: r.demand.district, forms: r.demand.forms });
    if (r.tray) {
      p.trays.push({ ruleId: r.id, ...r.tray });
      p.refer.add('notice-tray');
    }
    if (r.lookup) p.lookups.push({ ruleId: r.id, ...r.lookup });
  }
  return p;
}

/** Rules introduced today (shown as "new" in the binder). */
export function newRulesOn(content: Content, day: number): Rule[] {
  return content.rules.filter((r) => r.from === day && day > 1);
}
