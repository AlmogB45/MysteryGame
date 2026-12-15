/**
 * The Handbook's facts as functions (docs/DESK_REDESIGN.md §12), shared by the cross-reference (what a
 * thread from a Handbook page says) and the analyzer (what is really wrong), so the two always agree.
 *   map    — a place on a paper must be one of the districts on the public map of Anselbury.
 *   prefix — a Ledger number's two letters name the district that issued it.
 *   bar    — a sanction: a form closed to people born in certain years (of a certain district).
 */
import type { Content } from '../../content/loader';
import type { Rule } from '../../content/schemas';
import type { GameDate } from '../calendar/calendar';

/** Entries that name a place the map can answer for. */
export const PLACE_ATTRS = new Set(['district', 'birthDistrict', 'newDistrict', 'permitDistrict']);

/** The districts on the public map (Upper Ostrel is on none). */
export function mapPlaces(content: Content): string[] {
  return content.districts.filter((d) => d.listed).map((d) => d.name);
}

export function onMap(content: Content, place: string): boolean {
  const p = place.trim().toLowerCase();
  return mapPlaces(content).some((n) => n.toLowerCase() === p);
}

/** The two letters at the front of a Ledger number ("OS 1056-8203" → "OS"). */
export function prefixOf(ledgerNo: string): string | null {
  return /^\s*([A-Z]{2})\s/.exec(ledgerNo)?.[1] ?? null;
}

/** The district on the public map that issues numbers with this prefix. */
export function districtOfPrefix(content: Content, prefix: string): string | null {
  return content.districts.find((d) => d.listed && d.prefix === prefix)?.name ?? null;
}

/** The prefix the map gives a district ("Kessmoor" → "KM"). */
export function prefixOfDistrict(content: Content, district: string): string | null {
  const n = district.trim().toLowerCase();
  return content.districts.find((d) => d.listed && d.name.toLowerCase() === n)?.prefix ?? null;
}

/** The same number under another district's letters. */
export function withPrefix(ledgerNo: string, prefix: string): string {
  return ledgerNo.replace(/^\s*[A-Z]{2}(?=\s)/, prefix);
}

/**
 * The redraw of 380 moved Sallow Street and the Towpath from Ostrel into Hallow Junction; numbers issued
 * before it keep OS. Not a discrepancy (the Handbook says so under Exceptions).
 */
export function prefixExplained(prefix: string, district: string): boolean {
  return prefix === 'OS' && district.trim().toLowerCase() === 'hallow junction';
}

/** Does a sanction bar this person from this form? */
export function barApplies(
  content: Content,
  rule: Rule,
  form: string,
  birth: GameDate | null,
  district: string | null,
): boolean {
  const b = rule.bar;
  if (!b || b.form !== form || !birth) return false;
  if (birth.y < b.born[0] || birth.y > b.born[1]) return false;
  if (!b.district) return true;
  const name = content.districtById.get(b.district)?.name ?? b.district;
  return !!district && district.trim().toLowerCase() === name.toLowerCase();
}

/** "born 350–369, of Kessmoor" — how a sanction is described in a thread's report. */
export function barWho(content: Content, rule: Rule): string {
  const b = rule.bar;
  if (!b) return '';
  const years =
    b.born[0] === b.born[1]
      ? `born in ${b.born[0]}`
      : b.born[0] <= 0
        ? `born before ${b.born[1] + 1}`
        : `born ${b.born[0]}–${b.born[1]}`;
  return b.district ? `${years}, of ${content.districtById.get(b.district)?.name ?? b.district}` : years;
}

/**
 * Round 7: the Handbook shows a page about a request form only on a day that form comes to the window
 * (everyday business is a booklet and a permit; L-12, R-3, P-4, Q-9 are the story's papers, and their
 * pages on every other day were clutter). Pages about no form in particular are always shown.
 */
export function handbookShows(rule: Rule, formsToday: ReadonlySet<string>): boolean {
  const forms = new Set<string>([
    ...rule.forms,
    ...Object.keys(rule.requires),
    ...Object.keys(rule.revision),
    ...rule.allow.map((a) => a.form ?? '').filter(Boolean),
  ]);
  if (rule.cite?.form) forms.add(rule.cite.form);
  if (rule.bar) forms.add(rule.bar.form);
  if (rule.permit) forms.add(rule.permit);
  if (!forms.size) return true;
  return [...forms].some((f) => formsToday.has(f) || f === 'RP' || f === 'WP' || f === 'VP' || f === 'PP');
}
