/**
 * What the correction slip can offer (docs/DESK_REDESIGN.md §4): true values the clerk has actually
 * seen (on the papers on the desk, Ledger extracts he printed, the calendar, the rulebook), and the
 * things that can prove them (papers, threads, the calendar, the face, the forms notice, clauses, notes).
 */
import type { Game } from '../sim/game';
import type { Shift } from '../sim/shift/shift';
import type { Doc } from '../sim/cases/types';
import { formatOfficial } from '../sim/calendar/calendar';

export interface Choice {
  label: string;
  value: string | null;
}

type Family = 'name' | 'date' | 'ledgerNo' | 'address' | 'district' | 'revision' | 'office' | 'record' | 'count' | 'none' | 'other';

function familyOf(attr: string): Family {
  // "Recorded as" / "Correct entry" hold whatever is being corrected: a name, a date, a number.
  if (attr === 'recordedAs' || attr === 'correctValue') return 'record';
  if (['name', 'fatherName', 'motherName', 'given', 'belowName'].includes(attr)) return 'name';
  if (attr === 'office') return 'office';
  if (['birth', 'deathDate', 'expiry', 'issued', 'formDate', 'ceremonyDate'].includes(attr)) return 'date';
  if (attr === 'ledgerNo' || attr === 'cardNo') return 'ledgerNo';
  if (attr === 'address' || attr === 'newAddress') return 'address';
  if (['district', 'newDistrict', 'permitDistrict', 'birthDistrict'].includes(attr)) return 'district';
  if (attr === 'revision') return 'revision';
  // A household's size (the census drive): one count against another.
  if (attr === 'household') return 'count';
  return 'other';
}

export function docTitle(sim: Game, d: Doc): string {
  const t = sim.content.docTypeById.get(d.type);
  const base = sim.text(d.title ?? t?.title ?? d.type);
  const who = d.values.name ?? d.values.nameA;
  return who && !base.includes(who) ? `${base} (${who})` : base;
}

function fieldAttr(sim: Game, shift: Shift, ref: string): { family: Family; label: string } {
  if (ref === 'face') return { family: 'none', label: 'the photograph' };
  const i = ref.indexOf('.');
  const doc = shift.deskDocs().find((d) => d.id === ref.slice(0, i));
  const key = ref.slice(i + 1);
  if (!doc) return { family: 'other', label: ref };
  if (key === '_rev') return { family: 'revision', label: 'revision' };
  if (key.startsWith('_')) return { family: 'none', label: { _seal: 'seal', _photo: 'photograph', _form: 'the paper', _sig: 'signature', _cond: 'conditions' }[key] ?? key };
  const f = sim.content.docTypeById.get(doc.type)?.fields.find((x) => x.key === key);
  return { family: familyOf(f?.attr ?? ''), label: f?.label ?? key };
}

/** A human label for any ref or source token. */
export function labelOfRef(sim: Game, shift: Shift, token: string): string {
  if (token === 'calendar') return 'the wall calendar';
  if (token === 'face') return 'the person at the window';
  if (token === 'notice') return 'the forms notice';
  if (token.startsWith('rule:')) return `the rulebook: ${sim.content.ruleById.get(token.slice(5))?.title ?? token.slice(5)}`;
  if (token.startsWith('thread:')) {
    const t = shift.currentThreads().find((x) => `thread:${x.id}` === token);
    return t ? `your thread: ${t.text}` : 'a thread';
  }
  if (token.startsWith('note:')) return `your notebook: ${sim.text(sim.content.entities.get(token.slice(5))?.label ?? token.slice(5))}`;
  if (token.startsWith('ledger:')) return 'the Ledger';
  if (token.startsWith('hand:')) return sim.text(sim.content.hands.get(token.slice(5))?.name ?? 'a known hand');
  const desk = shift.deskDocs();
  const whole = desk.find((d) => d.id === token);
  if (whole) return docTitle(sim, whole);
  const i = token.indexOf('.');
  const doc = desk.find((d) => d.id === token.slice(0, i));
  if (doc) return `${docTitle(sim, doc)}: ${fieldAttr(sim, shift, token).label}`;
  return token;
}

/** True values on offer for the circled field: everything of the same kind that has been seen. */
export function pickValues(sim: Game, shift: Shift, field: string): Choice[] {
  const fam = fieldAttr(sim, shift, field).family;
  const out: Choice[] = [{ label: '— none: the fault has no value (a seal, a face, a paper)', value: null }];
  if (fam === 'none' || fam === 'other') return out;
  const seen = new Map<string, string>();
  const add = (v: string, where: string) => {
    const k = v.trim();
    // A blank printed as a dash ("Died: —") is not a value anyone can be wrong about.
    if (k && !/^[-—–\s]+$/.test(k) && !seen.has(k)) seen.set(k, where);
  };
  for (const d of shift.deskDocs()) {
    const t = sim.content.docTypeById.get(d.type);
    const fits = (a: string) => familyOf(a) === fam || (fam === 'record' && ['name', 'date', 'ledgerNo', 'record'].includes(familyOf(a)));
    for (const f of t?.fields ?? []) if (fits(f.attr) && d.values[f.key]) add(d.values[f.key] as string, docTitle(sim, d));
    if (fam === 'revision' && t?.code) add(`Rev. ${d.revision ?? 1}`, docTitle(sim, d));
  }
  if (fam === 'date' || fam === 'record') add(formatOfficial(shift.plan.date), 'the wall calendar');
  if (fam === 'revision') {
    for (const r of sim.rules()) if (r.cite?.attr === 'revision') add(`Rev. ${r.cite.value}`, `rulebook: ${r.title}`);
  }
  for (const [v, where] of [...seen].sort((a, b) => a[0].localeCompare(b[0]))) out.push({ label: `${v}  — ${where}`, value: v });
  return out;
}

/** What can be cited as proof. */
export function pickSources(sim: Game, shift: Shift): Choice[] {
  const out: Choice[] = [];
  // A thread that compared nothing proves nothing.
  for (const t of shift.currentThreads()) if (t.result !== 'cannot') out.push({ label: `Thread: ${t.text}`, value: `thread:${t.id}` });
  for (const d of shift.deskDocs()) out.push({ label: docTitle(sim, d), value: d.id });
  out.push({ label: 'The wall calendar', value: 'calendar' });
  if (shift.current?.petitioner) out.push({ label: 'The person at the window', value: 'face' });
  out.push({ label: 'The forms notice on the board', value: 'notice' });
  for (const n of sim.state.notebook.slice(-8)) if (n.entities[0]) out.push({ label: `Notebook: ${sim.text(n.title)}`, value: `note:${n.entities[0]}` });
  // Pages that check something first (the map, a permit's own page, void if altered, a notice…), then the
  // pages that only explain (Round 14: fifty pages in Handbook order buried the one that proves it).
  const checks = (r: (typeof rules)[number]) => !!(r.check || r.bar || r.permit || r.cite || Object.keys(r.requires).length || r.refer.length || /seal|photograph/i.test(r.title));
  const rules = sim.rules();
  for (const r of rules.filter(checks)) out.push({ label: `Handbook: ${r.title}`, value: `rule:${r.id}` });
  for (const r of rules.filter((r) => !checks(r))) out.push({ label: `Handbook (explains): ${r.title}`, value: `rule:${r.id}` });
  return out;
}
