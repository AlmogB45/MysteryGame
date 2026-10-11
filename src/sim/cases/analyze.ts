/**
 * Case analysis: what is actually wrong with a case, and which verdicts are therefore correct.
 * Used to grade the player and to validate generated cases (they must analyze to their intent).
 */
import type { Content } from '../../content/loader';
import type { DocType, Rule } from '../../content/schemas';
import { compareDates, formatOfficial, parseOfficial, type GameDate } from '../calendar/calendar';
import type { LedgerRecord, Population } from '../population/types';
import type { RuleParams } from '../rules/rules';
import { difference } from './compare';
import type { Case, Doc, FormCode, Issue, Stamp } from './types';

export interface AnalysisContext {
  content: Content;
  pop: Population;
  day: number;
  today: GameDate;
  rules: Rule[];
  params: RuleParams;
  /** Civic record lookup with the player's amendments applied. */
  civic: (citizenId: string) => LedgerRecord | undefined;
}

export interface Analysis {
  issues: Issue[];
  expected: Stamp[];
  tags: Partial<Record<Stamp, string>>;
}

export const FORM_DOC: Record<string, string> = {
  'L-12': 'form_l12',
  'R-3': 'form_r3',
  'D-1': 'form_d1',
  'P-4': 'form_p4',
  'Q-9': 'form_q9',
  'M-7': 'form_m7',
  'RR-1': 'form_rr1',
};

/** Ledger-record value for an attribute, formatted like a document field. */
export function recordValue(r: LedgerRecord, attr: string): string | null {
  switch (attr) {
    case 'name':
      return `${r.given} ${r.surname}`;
    case 'ledgerNo':
      return r.ledgerNo;
    case 'birth':
      return formatOfficial(r.birth);
    case 'district':
      return districtName(r.district);
    case 'address':
      return r.address;
    case 'status':
      return r.status === 'alive' ? 'Living' : 'Deceased';
    case 'deathDate':
      return r.deathDate ? formatOfficial(r.deathDate) : null;
    case 'deathCause':
      return r.deathCause;
    case 'deathPlace':
      return r.deathPlace;
    case 'recordClass':
      return r.qclass ? 'Q' : 'General';
    default:
      return null;
  }
}

const DISTRICT_NAMES: Record<string, string> = {
  corrow: 'Corrow',
  saltmere: 'Saltmere',
  kessmoor: 'Kessmoor',
  fennick: 'Fennick',
  hallow: 'Hallow Junction',
  varrow: 'Varrow',
  ostrel: 'Ostrel',
  upper: 'Upper Ostrel',
};
export function districtName(id: string): string {
  return DISTRICT_NAMES[id] ?? id;
}
export function districtIdByName(name: string): string | undefined {
  return Object.entries(DISTRICT_NAMES).find(([, n]) => n.toLowerCase() === name.trim().toLowerCase())?.[0];
}

/** Attributes checked against the Ledger for every person in a case. */
const IDENTITY_ATTRS = ['name', 'ledgerNo', 'birth'];

export function docType(content: Content, d: Doc): DocType | undefined {
  return content.docTypes.find((t) => t.id === d.type);
}

function fieldsOf(content: Content, d: Doc) {
  return docType(content, d)?.fields ?? [];
}

/** The request form doc in a case. */
export function requestDoc(c: Pick<Case, 'form' | 'docs'>): Doc | undefined {
  const t = FORM_DOC[c.form];
  return c.docs.find((d) => d.type === t && !d.reference);
}

/** Who is standing at the window (or signing) for the case. */
function applicantRole(form: FormCode): string[] {
  switch (form) {
    case 'D-1':
      return ['informant'];
    case 'Q-9':
      return ['inquirer'];
    case 'M-7':
      return ['partyA', 'partyB'];
    default:
      return ['subject'];
  }
}

export function analyzeCase(c: Pick<Case, 'form' | 'docs' | 'people' | 'petitioner'>, ctx: AnalysisContext): Analysis {
  const issues: Issue[] = [];
  const { content, params, today } = ctx;
  const docs = c.docs.filter((d) => !d.reference);
  const req = requestDoc(c);
  const form = c.form;
  const ruleFor = (pred: (r: Rule) => boolean) => ctx.rules.filter(pred).map((r) => `rule:${r.id}`);

  if (form === 'STORY') return { issues, expected: [], tags: {} };
  if (form === 'RR-1') return analyzeReunion(c, issues);

  // --- required documents
  const needed = params.requires[form] ?? [];
  for (const t of needed) {
    if (!docs.some((d) => d.type === t)) {
      const title = content.docTypeById.get(t)?.title ?? t;
      issues.push({ kind: 'missing-doc', severity: 'substantive', refs: ruleFor((r) => !!r.requires[form]), text: `No ${title} was submitted.` });
    }
  }

  // --- form revision
  const wantRev = params.revision[form];
  if (req && wantRev !== undefined && req.revision !== wantRev) {
    issues.push({ kind: 'revision', severity: 'substantive', refs: [`${req.id}._rev`, ...ruleFor((r) => r.revision[form] === wantRev)], text: `Form ${form} is revision ${req.revision}; revision ${wantRev} is required.` });
  }

  // --- expiry & seals & backdating on every paper
  for (const d of docs) {
    const t = docType(content, d);
    for (const f of t?.fields ?? []) {
      if (f.attr !== 'expiry') continue;
      const v = d.values[f.key];
      const dv = v ? parseOfficial(v) : null;
      if (dv && compareDates(dv, today) < 0) {
        issues.push({ kind: 'expired', severity: 'substantive', refs: [`${d.id}.${f.key}`, 'calendar'], text: `${t?.title ?? d.type} expired on ${v}.` });
      }
    }
    if (t?.seal && d.sealed === false) {
      issues.push({ kind: 'unsealed', severity: 'substantive', refs: [`${d.id}._seal`], text: `${t.title} carries no seal.` });
    }
    if (t?.seal && d.sealed !== false && d.sealForged) {
      issues.push({ kind: 'forged-seal', severity: 'substantive', refs: [`${d.id}._seal`, 'rule:core.seals'], text: `The seal on the ${t.title} is not the Registry's.` });
    }
    if (d.photoOf && c.petitioner && d.photoOf !== c.petitioner.citizenId) {
      issues.push({ kind: 'photo', severity: 'substantive', refs: [`${d.id}._photo`, 'face'], text: `The photograph in the ${t?.title ?? 'booklet'} is of somebody else.` });
    }
    if (d.overwritten && Object.keys(d.overwritten).length) {
      for (const [k, under] of Object.entries(d.overwritten)) {
        const refer = ctx.params.refer.has('backdated');
        issues.push({ kind: 'backdated', severity: refer ? 'restricted' : 'substantive', category: 'backdated', refs: [`${d.id}.${k}`], text: `A figure in "${k}" has been written over (${under} beneath).` });
      }
    }
  }

  // --- identity against the Ledger, per person
  const correctionAttr = form === 'L-12' && req ? correctionAttrOf(req.values.field ?? '') : null;
  for (const [role, cid] of Object.entries(c.people)) {
    const rec = ctx.civic(cid);
    if (!rec) continue;
    for (const d of docs) {
      for (const f of fieldsOf(content, d)) {
        if (f.role !== role || !IDENTITY_ATTRS.includes(f.attr)) continue;
        if (correctionAttr && f.attr === correctionAttr && role === 'subject') continue; // handled below
        const shown = d.values[f.key];
        const truth = recordValue(rec, f.attr);
        if (shown === undefined || truth === null) continue;
        const diff = difference(f.attr, shown, truth);
        if (diff === 'same') continue;
        const label = f.label.toLowerCase();
        issues.push(
          diff === 'clerical'
            ? { kind: 'clerical', severity: 'clerical', refs: [`${d.id}.${f.key}`, `ledger:${rec.key}.${f.attr}`], text: `${docType(content, d)?.title}: ${label} "${shown}" — the Ledger has "${truth}".` }
            : { kind: 'identity', severity: 'substantive', refs: [`${d.id}.${f.key}`, `ledger:${rec.key}.${f.attr}`], text: `${docType(content, d)?.title}: ${label} "${shown}" does not match the Ledger ("${truth}").` },
        );
      }
    }
  }

  // --- restricted categories
  const applicants = applicantRole(form);
  for (const role of applicants) {
    const cid = c.people[role];
    const rec = cid ? ctx.civic(cid) : undefined;
    if (rec?.status === 'dead') {
      issues.push({ kind: 'ledger-dead', severity: 'restricted', category: 'ledgerDead', refs: [`ledger:${rec.key}.status`], text: `The Ledger records ${rec.given} ${rec.surname} as deceased (${rec.deathDate ? formatOfficial(rec.deathDate) : 'undated'}), yet the applicant is here in person.` });
    }
  }
  for (const [role, cid] of Object.entries(c.people)) {
    const rec = ctx.civic(cid);
    if (rec?.qclass && (form === 'Q-9' || role === 'subject' || role === 'lost')) {
      issues.push({ kind: 'qclass', severity: 'restricted', category: 'qclass', refs: [`ledger:${rec.key}.recordClass`], text: `${rec.given} ${rec.surname} is a Closed Records (Q) file.` });
      break;
    }
  }

  // --- form-specific checks
  if (req) formChecks(form, req, c, ctx, issues);

  return decide(form, issues, params);
}

export function correctionAttrOf(fieldLabel: string): string | null {
  const v = fieldLabel.toLowerCase();
  if (v.includes('name')) return 'name';
  if (v.includes('birth') || v.includes('born')) return 'birth';
  return null;
}

function formChecks(form: FormCode, req: Doc, c: Pick<Case, 'docs' | 'people'>, ctx: AnalysisContext, issues: Issue[]): void {
  const docs = c.docs.filter((d) => !d.reference);
  const subject = c.people.subject ? ctx.civic(c.people.subject) : undefined;
  switch (form) {
    case 'L-12': {
      const attr = correctionAttrOf(req.values.field ?? '');
      if (!subject || !attr) break;
      const ledgerVal = recordValue(subject, attr) ?? '';
      const recordedAs = req.values.recordedAs ?? '';
      const diffRec = difference(attr, recordedAs, ledgerVal);
      if (diffRec === 'clerical') issues.push({ kind: 'clerical', severity: 'clerical', refs: [`${req.id}.recordedAs`, `ledger:${subject.key}.${attr}`], text: `"Recorded as" is miscopied from the Ledger ("${ledgerVal}").` });
      else if (diffRec === 'substantive') issues.push({ kind: 'unsupported', severity: 'substantive', refs: [`${req.id}.recordedAs`, `ledger:${subject.key}.${attr}`], text: `The Ledger does not record "${recordedAs}"; it has "${ledgerVal}".` });
      const cert = docs.find((d) => d.type === 'birth_cert');
      if (cert) {
        const certVal = cert.values[attr === 'name' ? 'name' : 'birth'] ?? '';
        const want = req.values.correctValue ?? '';
        const dc = difference(attr, certVal, want);
        if (dc !== 'same') issues.push({ kind: 'unsupported', severity: 'substantive', refs: [`${cert.id}.${attr === 'name' ? 'name' : 'birth'}`, `${req.id}.correctValue`], text: `The Certificate of Birth shows "${certVal}", not the requested "${want}".` });
        // The certificate's other identity entries must agree with the Ledger.
        const other = attr === 'name' ? 'birth' : 'name';
        const cv = cert.values[other];
        const lv = recordValue(subject, other);
        if (cv && lv && difference(other, cv, lv) === 'substantive')
          issues.push({ kind: 'identity', severity: 'substantive', refs: [`${cert.id}.${other}`, `ledger:${subject.key}.${other}`], text: `The Certificate of Birth describes someone else (${other} "${cv}").` });
      }
      // The applicant's ID booklet may carry either spelling of the corrected entry; anything else is wrong.
      const id = docs.find((d) => d.type === 'id_booklet');
      if (id) {
        const idVal = id.values[attr] ?? '';
        if (difference(attr, idVal, ledgerVal) === 'substantive' && difference(attr, idVal, req.values.correctValue ?? '') === 'substantive')
          issues.push({ kind: 'identity', severity: 'substantive', refs: [`${id.id}.${attr}`, `ledger:${subject.key}.${attr}`], text: `The Identity Booklet's ${attr} "${idVal}" matches neither the Ledger nor the requested correction.` });
      }
      // The requested correction itself must differ from the Ledger only by a slip.
      if (difference(attr, req.values.correctValue ?? '', ledgerVal) === 'substantive' && !issues.some((i) => i.kind === 'unsupported'))
        issues.push({ kind: 'unsupported', severity: 'substantive', refs: [`${req.id}.correctValue`, `ledger:${subject.key}.${attr}`], text: `L-12 corrects slips, not identities: "${req.values.correctValue}" is a different ${attr}.` });
      break;
    }
    case 'R-3': {
      if (!subject) break;
      const present = req.values.address ?? '';
      const da = difference('address', present, subject.address);
      if (da === 'clerical') issues.push({ kind: 'clerical', severity: 'clerical', refs: [`${req.id}.address`, `ledger:${subject.key}.address`], text: `Present address "${present}" is miscopied (Ledger: "${subject.address}").` });
      else if (da === 'substantive') issues.push({ kind: 'address', severity: 'substantive', refs: [`${req.id}.address`, `ledger:${subject.key}.address`], text: `The applicant does not live at "${present}" according to the Ledger ("${subject.address}").` });
      const dest = districtIdByName(req.values.newDistrict ?? '');
      if (dest && ctx.params.permitDistricts.has(dest)) {
        const permit = docs.find((d) => d.type === 'permit');
        const rule = ctx.rules.filter((r) => r.permitDistricts.includes(dest)).map((r) => `rule:${r.id}`);
        if (!permit) issues.push({ kind: 'permit', severity: 'substantive', refs: [`${req.id}.newDistrict`, ...rule], text: `Removal into ${districtName(dest)} requires a Residence Permit; none was submitted.` });
        else if (districtIdByName(permit.values.district ?? '') !== dest)
          issues.push({ kind: 'permit', severity: 'substantive', refs: [`${permit.id}.district`, `${req.id}.newDistrict`], text: `The permit is for ${permit.values.district}, not ${districtName(dest)}.` });
      }
      break;
    }
    case 'D-1': {
      const dec = c.people.deceased ? ctx.civic(c.people.deceased) : undefined;
      if (dec?.status === 'dead') issues.push({ kind: 'double-death', severity: 'substantive', refs: [`ledger:${dec.key}.status`], text: `${dec.given} ${dec.surname} is already recorded as deceased.` });
      const dd = parseOfficial(req.values.deathDate ?? '');
      const bd = parseOfficial(req.values.birth ?? '');
      if (dd && bd && compareDates(dd, bd) < 0) issues.push({ kind: 'death-before-birth', severity: 'substantive', refs: [`${req.id}.deathDate`, `${req.id}.birth`], text: 'The date of death is before the date of birth.' });
      if (dd && compareDates(dd, ctx.today) > 0) issues.push({ kind: 'death-before-birth', severity: 'substantive', refs: [`${req.id}.deathDate`, 'calendar'], text: 'The date of death is in the future.' });
      const cert = docs.find((d) => d.type === 'death_cert');
      if (cert && req.values.deathDate && cert.values.deathDate && difference('deathDate', cert.values.deathDate, req.values.deathDate) === 'substantive')
        issues.push({ kind: 'identity', severity: 'substantive', refs: [`${cert.id}.deathDate`, `${req.id}.deathDate`], text: `The physician certifies death on ${cert.values.deathDate}, the form says ${req.values.deathDate}.` });
      break;
    }
    case 'Q-9': {
      const inq = c.people.inquirer ? ctx.pop.byId.get(c.people.inquirer) : undefined;
      const lost = c.people.lost;
      if (inq && lost) {
        const kin = inq.childIds.includes(lost) || inq.parentIds.includes(lost) || inq.spouseId === lost || siblings(ctx.pop, inq.id).includes(lost);
        if (!kin) issues.push({ kind: 'not-kin', severity: 'substantive', refs: [`${req.id}.relation`], text: `The inquirer is not next of kin to the lost.` });
      }
      break;
    }
    case 'M-7': {
      for (const role of ['partyA', 'partyB']) {
        const cid = c.people[role];
        const p = cid ? ctx.pop.byId.get(cid) : undefined;
        const rec = cid ? ctx.civic(cid) : undefined;
        if (!p || !rec) continue;
        if (p.spouseId && ctx.civic(p.spouseId)?.status === 'alive' && p.spouseId !== c.people[role === 'partyA' ? 'partyB' : 'partyA'])
          issues.push({ kind: 'already-married', severity: 'substantive', refs: [`ledger:${rec.key}.name`], text: `${rec.given} ${rec.surname} is already married in the Ledger.` });
        const cer = parseOfficial(req.values.ceremony ?? '') ?? ctx.today;
        let age = cer.y - rec.birth.y;
        if (cer.m < rec.birth.m || (cer.m === rec.birth.m && cer.d < rec.birth.d)) age--;
        if (age < 18) issues.push({ kind: 'underage', severity: 'substantive', refs: [`${req.id}.${role === 'partyA' ? 'birthA' : 'birthB'}`, ...ctx.rules.filter((r) => r.cite?.value.startsWith('age:')).map((r) => `rule:${r.id}`)], text: `${rec.given} ${rec.surname} is under eighteen.` });
      }
      const banns = docs.find((d) => d.type === 'banns');
      if (banns && req.values.ceremony && banns.values.ceremony && difference('ceremonyDate', banns.values.ceremony, req.values.ceremony) !== 'same')
        issues.push({ kind: 'identity', severity: 'substantive', refs: [`${banns.id}.ceremony`, `${req.id}.ceremony`], text: 'The banns were read for a different day.' });
      break;
    }
    case 'P-4':
      break;
  }
}

/** Reunion Registry: is the person above the person recorded dead below? Same given name, same birth. */
function analyzeReunion(c: Pick<Case, 'docs'>, issues: Issue[]): Analysis {
  const below = c.docs.find((d) => d.type === 'form_rr1');
  const above = c.docs.find((d) => d.type === 'heron_extract');
  if (!below || !above) return { issues, expected: ['REJECT'], tags: {} };
  for (const attr of ['given', 'birth'] as const) {
    const a = below.values[attr] ?? '',
      b = above.values[attr] ?? '';
    if (difference(attr === 'given' ? 'name' : 'birth', a, b) !== 'same')
      issues.push({ kind: 'identity', severity: 'substantive', refs: [`${below.id}.${attr}`, `${above.id}.${attr}`], text: `The ${attr === 'given' ? 'given names' : 'dates of birth'} do not match ("${a}" / "${b}").` });
  }
  return { issues, expected: [issues.length ? 'REJECT' : 'APPROVE'], tags: {} };
}

function siblings(pop: Population, id: string): string[] {
  const c = pop.byId.get(id);
  if (!c) return [];
  const out = new Set<string>();
  for (const p of c.parentIds) for (const k of pop.byId.get(p)?.childIds ?? []) if (k !== id) out.add(k);
  return [...out];
}

function decide(form: FormCode, issues: Issue[], params: RuleParams): Analysis {
  const restricted = issues.filter((i) => i.severity === 'restricted' && i.category && (params.refer.has(i.category) || params.seal.has(i.category)));
  // Restrictions that no active rule refers become ordinary (they are simply not the clerk's concern).
  let base: Stamp;
  const sealOnly = restricted.length > 0 && restricted.every((i) => params.seal.has(i.category as string));
  if (sealOnly) base = 'SEAL';
  else if (restricted.length) base = 'REFER';
  else if (issues.some((i) => i.severity === 'substantive')) base = 'REJECT';
  else if (issues.some((i) => i.severity === 'clerical')) base = 'AMEND';
  else base = 'APPROVE';
  const expected: Stamp[] = [base];
  const tags: Partial<Record<Stamp, string>> = {};
  const substantive = issues.some((i) => i.severity === 'substantive');
  for (const a of params.allow) {
    if (substantive) break; // an alternative verdict only applies to an otherwise clean case
    if (a.form && a.form !== form) continue;
    if (a.when && !issues.some((i) => i.category === a.when || i.kind === a.when)) continue;
    const v = a.verdict as Stamp;
    if (!expected.includes(v)) expected.push(v);
    tags[v] = a.tag;
  }
  if (expected.length > 1 && !tags[base]) tags[base] = 'obeyed-standing-rule';
  return { issues, expected, tags };
}
