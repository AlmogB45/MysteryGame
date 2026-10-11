/**
 * Rulebook: which clauses are active on a day, and the merged parameters the analyzer uses.
 */
import type { Content } from '../../content/loader';
import type { Rule } from '../../content/schemas';

export interface RuleParams {
  refer: Set<string>;
  seal: Set<string>;
  revision: Record<string, number>;
  requires: Record<string, string[]>;
  permitDistricts: Set<string>;
  allow: { form?: string; when?: string; verdict: string; tag: string; ruleId: string }[];
  /** Booklets from these districts may be this many days out of date (the Saltmere flood). */
  grace: { district: string; days: number; ruleId: string }[];
}

export function activeRules(content: Content, day: number, extra: string[] = [], suppressed: string[] = []): Rule[] {
  return content.rules
    .filter((r) => (r.from <= day && (r.until === undefined || day <= r.until)) || extra.includes(r.id))
    .filter((r) => !suppressed.includes(r.id))
    .sort((a, b) => a.from - b.from || a.id.localeCompare(b.id));
}

export function mergeParams(rules: Rule[]): RuleParams {
  const p: RuleParams = { refer: new Set(), seal: new Set(), revision: {}, requires: {}, permitDistricts: new Set(), allow: [], grace: [] };
  for (const r of rules) {
    for (const c of r.refer) p.refer.add(c);
    for (const c of r.seal) p.seal.add(c);
    Object.assign(p.revision, r.revision);
    Object.assign(p.requires, r.requires);
    for (const d of r.permitDistricts) p.permitDistricts.add(d);
    for (const a of r.allow) p.allow.push({ ...a, ruleId: r.id });
    if (r.graceExpiry) p.grace.push({ ...r.graceExpiry, ruleId: r.id });
  }
  return p;
}

/** Rules introduced today (shown as "new" in the binder). */
export function newRulesOn(content: Content, day: number): Rule[] {
  return content.rules.filter((r) => r.from === day && day > 1);
}
