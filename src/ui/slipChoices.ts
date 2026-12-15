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
  if (['name', 'fatherName', 'motherName', 'given', 'belowName', 'seller', 'witness'].includes(attr)) return 'name';
  if (attr === 'office') return 'office';
  if (['birth', 'deathDate', 'expiry', 'issued', 'formDate', 'ceremonyDate'].includes(attr)) return 'date';
  if (attr === 'ledgerNo' || attr === 'cardNo') return 'ledgerNo';
  if (attr === 'address' || attr === 'newAddress' || attr === 'propertyAddress') return 'address';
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
  const checks = (r: (typeof rules)[number]) => !!(r.check || r.bar || r.demand || r.permit || r.cite || Object.keys(r.requires).length || r.refer.length || /seal|photograph/i.test(r.title));
  const rules = sim.rules();
  for (const r of rules.filter(checks)) out.push({ label: `Handbook: ${r.title}`, value: `rule:${r.id}` });
  for (const r of rules.filter((r) => !checks(r))) out.push({ label: `Handbook (explains): ${r.title}`, value: `rule:${r.id}` });
  return out;
}

// ------------------------------------------------------------------ Round 17: what bears on this entry (D-085)

/** The raw attribute of a circled entry (`docId.key`), or a marker for the paper's own parts. */
function attrOf(sim: Game, shift: Shift, ref: string): { attr: string; doc: Doc | undefined; key: string } {
  const i = ref.indexOf('.');
  const doc = shift.deskDocs().find((d) => d.id === ref.slice(0, i));
  const key = ref.slice(i + 1);
  if (!doc) return { attr: ref === 'face' ? '_photo' : '', doc, key };
  if (key.startsWith('_')) return { attr: key, doc, key };
  const f = sim.content.docTypeById.get(doc.type)?.fields.find((x) => x.key === key);
  return { attr: f?.attr ?? '', doc, key };
}

/** Does a Handbook page bear on an entry of this kind (the page that would check it)? */
function pageBears(r: ReturnType<Game['rules']>[number], attr: string, form: string, doc: Doc | undefined, key: string): boolean {
  const district = ['district', 'newDistrict', 'permitDistrict', 'birthDistrict'].includes(attr);
  if (doc?.overwritten?.[key] && r.check === 'altered') return true;
  if (district && (r.check === 'map' || r.check === 'closed')) return true;
  if (attr === 'ledgerNo' && (r.check === 'prefix' || !!r.lookup)) return true;
  if (attr === 'expiry' && (r.cite?.attr === 'expiry' || r.check === 'outlast' || (form === 'VP' && r.permit === 'VP') || r.visitMax !== undefined || r.graceExpiry)) return true;
  if (attr === 'visitFrom' && (r.permit === 'VP' || r.visitMax !== undefined)) return true;
  if (attr === 'birth' && (!!r.bar || (form === 'WP' && r.permit === 'WP') || r.workMin !== undefined || r.cite?.attr === 'birth')) return true;
  if (['seller', 'witness', 'deedDate', 'propertyAddress'].includes(attr) && r.check === 'deed') return true;
  if (attr === 'household' && r.id.startsWith('census')) return true;
  if (attr === '_seal' && /seal/i.test(r.title)) return true;
  if (attr === '_form' && (r.check === 'void' || r.check === 'forgery' || r.permit === form || (!!r.demand && (!r.demand.forms || r.demand.forms.includes(form))) || Object.keys(r.requires).length > 0)) return true;
  if (attr === '_rev' && r.cite?.attr === 'revision') return true;
  // A permit's own condition governs its FROM / DISTRICT (and the page shows its specimen).
  if (r.permit === form && ((form === 'RP' && attr === 'district') || (form === 'PP' && attr === 'permitDistrict'))) return true;
  return false;
}

/**
 * The proofs worth offering for a circled entry, best first: the clerk's own threads from it (a mismatch first),
 * the other papers that carry the same kind of entry, the page that checks it, the calendar for a date, the face
 * for a photograph. What bears on nothing is left for "more…" (`pickSources`).
 */
export function relevantSources(sim: Game, shift: Shift, field: string, limit = 5): Choice[] {
  const { attr, doc, key } = attrOf(sim, shift, field);
  const fam = familyOf(attr);
  const form = shift.current?.form ?? '';
  const scored: { c: Choice; s: number }[] = [];
  for (const t of shift.currentThreads()) {
    if (t.result === 'cannot' || (t.a !== field && t.b !== field)) continue;
    const other = t.a === field ? t.b : t.a;
    const said = t.result === 'mismatch' && !t.explained ? 'they disagree' : t.explained ? 'explained' : 'they agree';
    scored.push({ c: { label: `Your thread to ${labelOfRef(sim, shift, other)} — ${said}`, value: `thread:${t.id}` }, s: t.result === 'mismatch' && !t.explained ? 100 : 70 });
  }
  for (const d of shift.deskDocs()) {
    if (d === doc || d.type === 'tray_letter' || d.type === 'circular') continue;
    const t = sim.content.docTypeById.get(d.type);
    const same = fam !== 'other' && fam !== 'none' && (t?.fields ?? []).some((f) => familyOf(f.attr) === fam && !!d.values[f.key]);
    if (same) scored.push({ c: { label: docTitle(sim, d), value: d.id }, s: d.type === 'ledger_extract' ? 65 : d.type === 'id_booklet' ? 62 : 60 });
  }
  if (attr === '_photo' && shift.current?.petitioner) scored.push({ c: { label: 'The person at the window', value: 'face' }, s: 90 });
  // (Round 17: asked, a forger's customer says where the paper came from.)
  if (attr === '_form' && shift.current?.petitioner) scored.push({ c: { label: 'The person at the window (asked)', value: 'face' }, s: 40 });
  if (attr === 'expiry') scored.push({ c: { label: 'The wall calendar', value: 'calendar' }, s: 55 });
  for (const r of sim.rules()) if (pageBears(r, attr, form, doc, key)) scored.push({ c: { label: `Handbook: ${r.title}`, value: `rule:${r.id}` }, s: r.check || r.bar || r.permit ? 52 : 45 });
  const seen = new Set<string | null>();
  return scored
    .sort((a, b) => b.s - a.s)
    .map((x) => x.c)
    .filter((c) => (seen.has(c.value) ? false : (seen.add(c.value), true)))
    .slice(0, limit);
}

/**
 * The true values worth offering: what the other papers say for an entry of this kind (not the circled entry's own
 * words), and today's date for a date. Null when the fault has no value (a seal, a face, the paper itself).
 */
export function relevantValues(sim: Game, shift: Shift, field: string, limit = 5): Choice[] | null {
  const { attr, doc, key } = attrOf(sim, shift, field);
  const fam = familyOf(attr);
  if (fam === 'none' || attr.startsWith('_') && attr !== '_rev') return null;
  const own = doc?.values[key]?.trim();
  const all = pickValues(sim, shift, field).filter((c) => c.value !== null && c.value.trim() !== own);
  if (fam === 'other') return all.length ? all.slice(0, limit) : null;
  return all.slice(0, limit);
}
