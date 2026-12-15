/**
 * Case analysis: what is actually wrong with a case, which ruling that gives, and — for a correction
 * slip — which field is at fault, what the truth is, and every paper or record that proves it.
 * Used to grade the player and to validate generated cases (they must analyze to their intent).
 * Innocent mismatches with a lore reason (married names, Fennick year-only births, P-4 revisions) are
 * not faults; the rulebook explains them (docs/DESK_REDESIGN.md §7).
 */
import type { Content } from '../../content/loader';
import type { DocType, Rule } from '../../content/schemas';
import { addDays, compareDates, formatOfficial, parseOfficial, type GameDate } from '../calendar/calendar';
import type { LedgerRecord, Population } from '../population/types';
import { reaches, type RuleParams } from '../rules/rules';
import { difference } from './compare';
import type { Case, Doc, FormCode, ForgeryKind, Issue, Stamp } from './types';
import { barApplies, onMap, PLACE_ATTRS, prefixOf, prefixOfDistrict } from './handbook';
import { boundaryExplained, underAge, visitTooLong, bannedBreed } from './permits';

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
  RP: 'permit_residence',
  WP: 'permit_work',
  VP: 'permit_visit',
  PP: 'permit_provision',
  DR: 'permit_property',
  DL: 'permit_dog',
};

/** Streets moved from Ostrel to Hallow Junction in the boundary redraw of 380. */
export const BOUNDARY_380 = ['Sallow Street', 'Towpath'];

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
      // Since the redraw of 380 the Ledger files these streets under Hallow Junction.
      return BOUNDARY_380.some((s) => r.address.includes(s)) && r.district === 'ostrel'
        ? 'Hallow Junction'
        : districtName(r.district);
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

/** Case papers showing `value` for a person's attribute (they prove it). */
function docsShowing(
  content: Content,
  docs: Doc[],
  person: string | null,
  attr: string,
  value: string,
  except?: Doc,
): string[] {
  const out: string[] = [];
  for (const d of docs) {
    if (d === except) continue;
    for (const f of fieldsOf(content, d)) {
      if (f.attr !== attr || (person && d.roles[f.role] !== person)) continue;
      const v = d.values[f.key];
      if (v !== undefined && difference(attr, v, value) === 'same') {
        out.push(d.id);
        break;
      }
    }
  }
  return out;
}

/** Innocent mismatch: a certificate of birth keeps a married woman's maiden name. */
function isMarriedName(ctx: AnalysisContext, cid: string, d: Doc, attr: string, shown: string): boolean {
  if (d.type !== 'birth_cert' || attr !== 'name') return false;
  const cit = ctx.pop.byId.get(cid);
  const rec = ctx.civic(cid);
  return !!cit?.maiden && !!rec && difference('name', shown, `${rec.given} ${cit.maiden}`) === 'same';
}

/** Innocent mismatch: Fennick registers births by year only ("c. 351"). */
export function isYearOnly(shown: string, truth: string): boolean {
  const m = /^c\.\s*(\d{3})$/.exec(shown.trim());
  const t = parseOfficial(truth);
  return !!m && !!t && Number(m[1]) === t.y;
}

const rulesWhere = (ctx: AnalysisContext, pred: (r: Rule) => boolean) =>
  ctx.rules.filter(pred).map((r) => `rule:${r.id}`);

/**
 * `handbook`: also judge the Handbook's map and sanctions (generated cases; authored cases declare their
 * own faults, and a story paper from the plateau is not a forger's invented town).
 */
export function analyzeCase(
  c: Pick<Case, 'form' | 'docs' | 'people' | 'petitioner'>,
  ctx: AnalysisContext,
  opts: { handbook?: boolean } = {},
): Analysis {
  const issues: Issue[] = [];
  const { content, params, today } = ctx;
  const docs = c.docs.filter((d) => !d.reference);
  const req = requestDoc(c);
  const form = c.form;

  if (form === 'STORY') return { issues, expected: [], tags: {} };
  if (form === 'RR-1') return analyzeReunion(c, issues);

  // --- required documents
  const needed = params.requires[form] ?? [];
  for (const t of needed) {
    if (!docs.some((d) => d.type === t)) {
      const title = content.docTypeById.get(t)?.title ?? t;
      const refs = rulesWhere(ctx, (r) => !!r.requires[form]);
      issues.push({
        kind: 'missing-doc',
        severity: 'substantive',
        refs,
        text: `No ${title} was submitted.`,
        wrong: req ? `${req.id}._form` : undefined,
        truth: null,
        sources: [...refs, ...(req ? [req.id] : [])],
      });
    }
  }

  // --- form revision (the P-4 is accepted in any revision: old cards and forms are still about)
  const wantRev = params.revision[form];
  if (req && wantRev !== undefined && req.revision !== wantRev && form !== 'P-4') {
    const refs = rulesWhere(ctx, (r) => r.revision[form] === wantRev);
    issues.push({
      kind: 'revision',
      severity: 'substantive',
      refs: [`${req.id}._rev`, ...refs],
      text: `Form ${form} is revision ${req.revision}; revision ${wantRev} is required.`,
      wrong: `${req.id}._rev`,
      truth: String(wantRev),
      truthAttr: 'revision',
      sources: [...refs, 'notice'],
    });
  }

  // --- expiry & seals & photographs & backdating on every paper
  const genuineSeals = docs
    .filter((d) => docType(content, d)?.seal && d.sealed !== false && !d.sealForged)
    .map((d) => d.id);
  const sealRules = rulesWhere(
    ctx,
    (r) => /seal/i.test(r.text) && (r.section === 'Papers' || r.section === 'Verdicts'),
  );
  for (const d of docs) {
    const t = docType(content, d);
    for (const f of t?.fields ?? []) {
      if (f.attr !== 'expiry') continue;
      const v = d.values[f.key];
      const dv = v ? parseOfficial(v) : null;
      // A grace in force (the flood): a booklet from that district a little out of date is fine.
      const grace = params.grace.find(
        (g) => (d.values.district ?? '').toLowerCase() === districtName(g.district).toLowerCase(),
      );
      if (dv && grace && compareDates(addDays(dv, grace.days), today) >= 0) continue;
      if (dv && compareDates(dv, today) < 0) {
        issues.push({
          kind: 'expired',
          severity: 'substantive',
          refs: [`${d.id}.${f.key}`, 'calendar'],
          text: `${t?.title ?? d.type} expired on ${v}.`,
          wrong: `${d.id}.${f.key}`,
          truth: formatOfficial(today),
          truthAttr: 'expiry',
          sources: [
            'calendar',
            ...rulesWhere(ctx, (r) => r.cite?.attr === 'expiry'),
            ...(req && req !== d ? [req.id] : []),
          ],
        });
      }
    }
    if (t?.seal && d.sealed === false) {
      issues.push({
        kind: 'unsealed',
        severity: 'substantive',
        refs: [`${d.id}._seal`],
        text: `${t.title} carries no seal.`,
        wrong: `${d.id}._seal`,
        truth: null,
        sources: [...sealRules, ...genuineSeals],
      });
    }
    if (t?.seal && d.sealed !== false && d.sealForged) {
      issues.push({
        kind: 'forged-seal',
        severity: 'substantive',
        refs: [`${d.id}._seal`, 'rule:core.seals'],
        text: `The seal on the ${t.title} is not the Registry's.`,
        wrong: `${d.id}._seal`,
        truth: null,
        sources: [...sealRules, ...genuineSeals],
      });
    }
    // Round 18 (D-092): torn out, or taken out and put back (the dry stamp's ring broken at the photograph's edge).
    if (d.photoState && c.petitioner) {
      const text =
        d.photoState === 'missing'
          ? `The photograph has been torn out of the ${t?.title ?? 'booklet'}.`
          : `The photograph in the ${t?.title ?? 'booklet'} has been taken out and put back: the dry stamp does not meet.`;
      issues.push({
        kind: 'photo',
        severity: 'substantive',
        refs: [`${d.id}._photo`, 'face'],
        text,
        wrong: `${d.id}._photo`,
        alsoWrong: ['face'],
        truth: null,
        sources: ['face', ...rulesWhere(ctx, (r) => r.id === 'core.photo')],
      });
    }
    if (d.photoOf && c.petitioner && d.photoOf !== c.petitioner.citizenId) {
      issues.push({
        kind: 'photo',
        severity: 'substantive',
        refs: [`${d.id}._photo`, 'face'],
        text: `The photograph in the ${t?.title ?? 'booklet'} is of somebody else.`,
        wrong: `${d.id}._photo`,
        alsoWrong: ['face'],
        truth: null,
        sources: ['face', ...rulesWhere(ctx, (r) => r.id === 'core.photo')],
      });
    }
    // (A permit's written-over figure is its own fault while the Handbook says void if altered: permitChecks.)
    if (
      d.overwritten &&
      Object.keys(d.overwritten).length &&
      !(d.type.startsWith('permit_') && ctx.rules.some((r) => r.check === 'altered'))
    ) {
      for (const [k, under] of Object.entries(d.overwritten)) {
        const refer = ctx.params.refer.has('backdated');
        issues.push({
          kind: 'backdated',
          severity: refer ? 'restricted' : 'substantive',
          category: 'backdated',
          refs: [`${d.id}.${k}`],
          text: `A figure in "${k}" has been written over (${under} beneath).`,
          wrong: `${d.id}.${k}`,
          truth: null,
          sources: [d.id],
        });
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
        if (isMarriedName(ctx, cid, d, f.attr, shown) || (f.attr === 'birth' && isYearOnly(shown, truth)))
          continue;
        const label = f.label.toLowerCase();
        const sources = [`ledger:${cid}`, ...docsShowing(content, docs, cid, f.attr, truth, d)];
        // A number under the wrong district's letters: the Handbook's prefix table, against the district
        // the same paper gives, shows it too.
        if (f.attr === 'ledgerNo' && prefixOf(shown) !== prefixOf(truth)) {
          const own = fieldsOf(content, d).find((x) => x.attr === 'district' && d.roles[x.role] === cid);
          const want = own ? prefixOfDistrict(content, d.values[own.key] ?? '') : null;
          if (want && want === prefixOf(truth)) sources.push(...rulesWhere(ctx, (r) => r.check === 'prefix'));
        }
        issues.push(
          diff === 'clerical'
            ? {
                kind: 'clerical',
                severity: 'clerical',
                refs: [`${d.id}.${f.key}`, `ledger:${rec.key}.${f.attr}`],
                text: `${docType(content, d)?.title}: ${label} "${shown}" — the Ledger has "${truth}".`,
                wrong: `${d.id}.${f.key}`,
                truth,
                truthAttr: f.attr,
                sources,
              }
            : {
                kind: 'identity',
                severity: 'substantive',
                refs: [`${d.id}.${f.key}`, `ledger:${rec.key}.${f.attr}`],
                text: `${docType(content, d)?.title}: ${label} "${shown}" does not match the Ledger ("${truth}").`,
                wrong: `${d.id}.${f.key}`,
                truth,
                truthAttr: f.attr,
                sources,
              },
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
      issues.push({
        kind: 'ledger-dead',
        severity: 'restricted',
        category: 'ledgerDead',
        refs: [`ledger:${rec.key}.status`],
        text: `The Ledger records ${rec.given} ${rec.surname} as deceased (${rec.deathDate ? formatOfficial(rec.deathDate) : 'undated'}), yet the applicant is here in person.`,
      });
    }
  }
  for (const [role, cid] of Object.entries(c.people)) {
    const rec = ctx.civic(cid);
    if (rec?.qclass && (form === 'Q-9' || role === 'subject' || role === 'lost')) {
      issues.push({
        kind: 'qclass',
        severity: 'restricted',
        category: 'qclass',
        refs: [`ledger:${rec.key}.recordClass`],
        text: `${rec.given} ${rec.surname} is a Closed Records (Q) file.`,
      });
      break;
    }
  }

  // A booklet marked Q (the everyday window's booklets print their class): Closed Records' business.
  if (!issues.some((i) => i.kind === 'qclass'))
    for (const d of docs) {
      if (d.type !== 'id_booklet' || (d.values.class ?? '').trim().toUpperCase() !== 'Q') continue;
      issues.push({
        kind: 'qclass',
        severity: 'restricted',
        category: 'qclass',
        refs: [`${d.id}.class`],
        text: `${d.values.name ?? 'The bearer'}'s booklet is marked Q: a Closed Records file.`,
      });
      break;
    }

  if (opts.handbook) handbookIssues(c, ctx, docs, req, issues);
  if (opts.handbook && req) noticeIssues(c, ctx, docs, req, issues);

  // --- form-specific checks
  if (req) formChecks(form, req, c, ctx, issues);
  // Round 17: a forger's customer, asked, says where the paper came from (the nephew, the man with a briefcase);
  // a band a shade off its colour is also shown by the key to the permits' colours on the office board.
  for (const i of issues) {
    // (A dog on the Board's list: its owner, asked, says what it is.)
    if (i.kind === 'dog-banned' && c.petitioner) i.sources = [...(i.sources ?? []), 'face'];
    if (i.kind === 'forged') {
      if (c.petitioner) i.sources = [...(i.sources ?? []), 'face'];
      if (req?.forgery?.kind === 'band-shade') i.sources = [...(i.sources ?? []), 'notice'];
    }
  }

  return decide(form, issues, params);
}

/**
 * The record a Ledger number belongs to, when it is another person's and that person was closed in the
 * Quieting (dead, Class Q): the Closing Act's check (docs/ROUND9.md §1).
 */
/** The one person of this full name in the civic Ledger, if the Ledger has them DECEASED and CLASS Q. */
/** A deed's seller in the civic Ledger (Round 16): nobody of that name, the owner of the house, or someone living elsewhere. */
export function sellerStanding(
  ctx: Pick<AnalysisContext, 'pop' | 'civic'>,
  name: string,
  address: string,
): 'owner' | 'elsewhere' | 'unknown' {
  const found = ctx.pop.records
    .filter((r) => r.register === 'civic' && `${r.given} ${r.surname}` === name.trim())
    .map((r) => ctx.civic(r.citizenId) ?? r);
  if (!found.length) return 'unknown';
  return found.some((r) => r.address === address) ? 'owner' : 'elsewhere';
}

export function closedByName(ctx: Pick<AnalysisContext, 'pop' | 'civic'>, name: string): LedgerRecord | null {
  let found: LedgerRecord | null = null;
  for (const base of ctx.pop.records) {
    if (base.register !== 'civic' || `${base.given} ${base.surname}` !== name) continue;
    if (found) return null; // two of that name: not this rule's to decide
    found = ctx.civic(base.citizenId) ?? base;
  }
  return found && found.status === 'dead' && found.qclass ? found : null;
}

export function correctionAttrOf(fieldLabel: string): string | null {
  const v = fieldLabel.toLowerCase();
  if (v.includes('name')) return 'name';
  if (v.includes('birth') || v.includes('born')) return 'birth';
  return null;
}

function formChecks(
  form: FormCode,
  req: Doc,
  c: Pick<Case, 'docs' | 'people'>,
  ctx: AnalysisContext,
  issues: Issue[],
): void {
  const { content } = ctx;
  const docs = c.docs.filter((d) => !d.reference);
  const subject = c.people.subject ? ctx.civic(c.people.subject) : undefined;
  const sid = c.people.subject;
  switch (form) {
    case 'L-12': {
      const attr = correctionAttrOf(req.values.field ?? '');
      if (!subject || !attr || !sid) break;
      const ledgerVal = recordValue(subject, attr) ?? '';
      const recordedAs = req.values.recordedAs ?? '';
      const diffRec = difference(attr, recordedAs, ledgerVal);
      const ledgerSources = [`ledger:${sid}`, ...docsShowing(content, docs, sid, attr, ledgerVal, req)];
      if (diffRec === 'clerical')
        issues.push({
          kind: 'clerical',
          severity: 'clerical',
          refs: [`${req.id}.recordedAs`, `ledger:${subject.key}.${attr}`],
          text: `"Recorded as" is miscopied from the Ledger ("${ledgerVal}").`,
          wrong: `${req.id}.recordedAs`,
          truth: ledgerVal,
          truthAttr: attr,
          sources: ledgerSources,
        });
      else if (diffRec === 'substantive')
        issues.push({
          kind: 'unsupported',
          severity: 'substantive',
          refs: [`${req.id}.recordedAs`, `ledger:${subject.key}.${attr}`],
          text: `The Ledger does not record "${recordedAs}"; it has "${ledgerVal}".`,
          wrong: `${req.id}.recordedAs`,
          truth: ledgerVal,
          truthAttr: attr,
          sources: ledgerSources,
        });
      const cert = docs.find((d) => d.type === 'birth_cert');
      if (cert) {
        const key = attr === 'name' ? 'name' : 'birth';
        const certVal = cert.values[key] ?? '';
        const want = req.values.correctValue ?? '';
        const dc = difference(attr, certVal, want);
        if (dc !== 'same' && !(attr === 'birth' && isYearOnly(certVal, want)))
          // The certificate doesn't bear the correction out. Which is wrong can't be known from here: no value.
          issues.push({
            kind: 'unsupported',
            severity: 'substantive',
            refs: [`${cert.id}.${key}`, `${req.id}.correctValue`],
            text: `The Certificate of Birth shows "${certVal}", not the requested "${want}".`,
            wrong: `${req.id}.correctValue`,
            alsoWrong: [`${cert.id}.${key}`],
            truth: null,
            sources: [cert.id, ...rulesWhere(ctx, (r) => !!r.requires['L-12'])],
          });
        // The certificate's other identity entries must agree with the Ledger.
        const other = attr === 'name' ? 'birth' : 'name';
        const cv = cert.values[other];
        const lv = recordValue(subject, other);
        if (
          cv &&
          lv &&
          difference(other, cv, lv) === 'substantive' &&
          !isMarriedName(ctx, sid, cert, other, cv) &&
          !(other === 'birth' && isYearOnly(cv, lv))
        )
          issues.push({
            kind: 'identity',
            severity: 'substantive',
            refs: [`${cert.id}.${other}`, `ledger:${subject.key}.${other}`],
            text: `The Certificate of Birth describes someone else (${other} "${cv}").`,
            wrong: `${cert.id}.${other}`,
            truth: lv,
            truthAttr: other,
            sources: [`ledger:${sid}`, ...docsShowing(content, docs, sid, other, lv, cert)],
          });
      }
      // The applicant's ID booklet may carry either spelling of the corrected entry; anything else is wrong.
      const id = docs.find((d) => d.type === 'id_booklet');
      if (id) {
        const idVal = id.values[attr] ?? '';
        if (
          difference(attr, idVal, ledgerVal) === 'substantive' &&
          difference(attr, idVal, req.values.correctValue ?? '') === 'substantive'
        )
          issues.push({
            kind: 'identity',
            severity: 'substantive',
            refs: [`${id.id}.${attr}`, `ledger:${subject.key}.${attr}`],
            text: `The Identity Booklet's ${attr} "${idVal}" matches neither the Ledger nor the requested correction.`,
            wrong: `${id.id}.${attr}`,
            truth: ledgerVal,
            truthAttr: attr,
            sources: ledgerSources,
          });
      }
      // The requested correction itself must differ from the Ledger only by a slip.
      if (
        difference(attr, req.values.correctValue ?? '', ledgerVal) === 'substantive' &&
        !issues.some((i) => i.kind === 'unsupported')
      )
        issues.push({
          kind: 'unsupported',
          severity: 'substantive',
          refs: [`${req.id}.correctValue`, `ledger:${subject.key}.${attr}`],
          text: `L-12 corrects slips, not identities: "${req.values.correctValue}" is a different ${attr}.`,
          wrong: `${req.id}.correctValue`,
          truth: ledgerVal,
          truthAttr: attr,
          sources: ledgerSources,
        });
      break;
    }
    case 'R-3': {
      if (!subject || !sid) break;
      const present = req.values.address ?? '';
      const da = difference('address', present, subject.address);
      const sources = [`ledger:${sid}`, ...docsShowing(content, docs, sid, 'address', subject.address, req)];
      if (da === 'clerical')
        issues.push({
          kind: 'clerical',
          severity: 'clerical',
          refs: [`${req.id}.address`, `ledger:${subject.key}.address`],
          text: `Present address "${present}" is miscopied (Ledger: "${subject.address}").`,
          wrong: `${req.id}.address`,
          truth: subject.address,
          truthAttr: 'address',
          sources,
        });
      else if (da === 'substantive')
        issues.push({
          kind: 'address',
          severity: 'substantive',
          refs: [`${req.id}.address`, `ledger:${subject.key}.address`],
          text: `The applicant does not live at "${present}" according to the Ledger ("${subject.address}").`,
          wrong: `${req.id}.address`,
          truth: subject.address,
          truthAttr: 'address',
          sources,
        });
      const dest = districtIdByName(req.values.newDistrict ?? '');
      if (dest && ctx.params.permitDistricts.has(dest)) {
        const permit = docs.find((d) => d.type === 'permit');
        const rule = ctx.rules.filter((r) => r.permitDistricts.includes(dest)).map((r) => `rule:${r.id}`);
        if (!permit)
          issues.push({
            kind: 'permit',
            severity: 'substantive',
            refs: [`${req.id}.newDistrict`, ...rule],
            text: `Removal into ${districtName(dest)} requires a Residence Permit; none was submitted.`,
            wrong: `${req.id}.newDistrict`,
            alsoWrong: [`${req.id}._form`],
            truth: null,
            sources: [...rule, req.id],
          });
        else if (districtIdByName(permit.values.district ?? '') !== dest)
          issues.push({
            kind: 'permit',
            severity: 'substantive',
            refs: [`${permit.id}.district`, `${req.id}.newDistrict`],
            text: `The permit is for ${permit.values.district}, not ${districtName(dest)}.`,
            wrong: `${permit.id}.district`,
            alsoWrong: [`${req.id}.newDistrict`],
            truth: districtName(dest),
            truthAttr: 'district',
            sources: [req.id, ...rule],
          });
      }
      break;
    }
    case 'D-1': {
      const dec = c.people.deceased ? ctx.civic(c.people.deceased) : undefined;
      // The registration itself is the fault (nothing on it needs a new value): circle the date, the name or
      // the paper; the proof is the Ledger, or any paper already showing the death.
      if (dec?.status === 'dead')
        issues.push({
          kind: 'double-death',
          severity: 'substantive',
          refs: [`ledger:${dec.key}.status`],
          text: `${dec.given} ${dec.surname} is already recorded as deceased.`,
          wrong: `${req.id}.deathDate`,
          alsoWrong: [`${req.id}.name`, `${req.id}._form`],
          truth: null,
          sources: [
            `ledger:${c.people.deceased}`,
            ...(dec.deathDate
              ? docsShowing(
                  content,
                  docs,
                  c.people.deceased ?? null,
                  'deathDate',
                  formatOfficial(dec.deathDate),
                  req,
                )
              : []),
          ],
        });
      const dd = parseOfficial(req.values.deathDate ?? '');
      const bd = parseOfficial(req.values.birth ?? '');
      const cert = docs.find((d) => d.type === 'death_cert');
      if (dd && bd && compareDates(dd, bd) < 0)
        issues.push({
          kind: 'death-before-birth',
          severity: 'substantive',
          refs: [`${req.id}.deathDate`, `${req.id}.birth`],
          text: 'The date of death is before the date of birth.',
          wrong: `${req.id}.deathDate`,
          truth: cert?.values.deathDate ?? null,
          truthAttr: 'deathDate',
          sources: cert ? [cert.id] : [req.id],
        });
      if (dd && compareDates(dd, ctx.today) > 0)
        issues.push({
          kind: 'death-before-birth',
          severity: 'substantive',
          refs: [`${req.id}.deathDate`, 'calendar'],
          text: 'The date of death is in the future.',
          wrong: `${req.id}.deathDate`,
          truth: cert?.values.deathDate ?? null,
          truthAttr: 'deathDate',
          sources: ['calendar', ...(cert ? [cert.id] : [])],
        });
      if (
        cert &&
        req.values.deathDate &&
        cert.values.deathDate &&
        difference('deathDate', cert.values.deathDate, req.values.deathDate) === 'substantive'
      ) {
        // Which date is right? Whichever the other papers (the undertaker's slip) bear out; else the certificate.
        const others = docs.filter((d) => d !== cert && d !== req && d.values.deathDate);
        const formRight = others.some(
          (d) =>
            difference('deathDate', d.values.deathDate as string, req.values.deathDate as string) === 'same',
        );
        const [bad, good] = formRight ? [cert, req] : [req, cert];
        issues.push({
          kind: 'identity',
          severity: 'substantive',
          refs: [`${cert.id}.deathDate`, `${req.id}.deathDate`],
          text: `The physician certifies death on ${cert.values.deathDate}, the form says ${req.values.deathDate}.`,
          wrong: `${bad.id}.deathDate`,
          truth: good.values.deathDate as string,
          truthAttr: 'deathDate',
          sources: [
            good.id,
            ...others
              .filter(
                (d) =>
                  difference('deathDate', d.values.deathDate as string, good.values.deathDate as string) ===
                  'same',
              )
              .map((d) => d.id),
          ],
        });
      }
      break;
    }
    case 'Q-9': {
      const inq = c.people.inquirer ? ctx.pop.byId.get(c.people.inquirer) : undefined;
      const lost = c.people.lost;
      if (inq && lost) {
        const kin =
          inq.childIds.includes(lost) ||
          inq.parentIds.includes(lost) ||
          inq.spouseId === lost ||
          siblings(ctx.pop, inq.id).includes(lost);
        if (!kin)
          issues.push({
            kind: 'not-kin',
            severity: 'substantive',
            refs: [`${req.id}.relation`],
            text: `The inquirer is not next of kin to the lost.`,
            wrong: `${req.id}.relation`,
            truth: null,
            sources: [`ledger:${lost}`, `ledger:${inq.id}`],
          });
      }
      break;
    }
    case 'M-7': {
      for (const role of ['partyA', 'partyB']) {
        const cid = c.people[role];
        const p = cid ? ctx.pop.byId.get(cid) : undefined;
        const rec = cid ? ctx.civic(cid) : undefined;
        if (!p || !rec || !cid) continue;
        const nameKey = role === 'partyA' ? 'nameA' : 'nameB';
        const birthKey = role === 'partyA' ? 'birthA' : 'birthB';
        if (
          p.spouseId &&
          ctx.civic(p.spouseId)?.status === 'alive' &&
          p.spouseId !== c.people[role === 'partyA' ? 'partyB' : 'partyA']
        )
          issues.push({
            kind: 'already-married',
            severity: 'substantive',
            refs: [`ledger:${rec.key}.name`],
            text: `${rec.given} ${rec.surname} is already married in the Ledger.`,
            wrong: `${req.id}.${nameKey}`,
            truth: null,
            sources: [`ledger:${cid}`, `ledger:${p.spouseId}`],
          });
        const cer = parseOfficial(req.values.ceremony ?? '') ?? ctx.today;
        let age = cer.y - rec.birth.y;
        if (cer.m < rec.birth.m || (cer.m === rec.birth.m && cer.d < rec.birth.d)) age--;
        if (age < 18) {
          const ageRules = ctx.rules
            .filter((r) => r.cite?.value.startsWith('age:'))
            .map((r) => `rule:${r.id}`);
          issues.push({
            kind: 'underage',
            severity: 'substantive',
            refs: [`${req.id}.${birthKey}`, ...ageRules],
            text: `${rec.given} ${rec.surname} is under eighteen.`,
            wrong: `${req.id}.${birthKey}`,
            truth: null,
            sources: [...ageRules, `ledger:${cid}`],
          });
        }
      }
      const banns = docs.find((d) => d.type === 'banns');
      if (
        banns &&
        req.values.ceremony &&
        banns.values.ceremony &&
        difference('ceremonyDate', banns.values.ceremony, req.values.ceremony) !== 'same'
      ) {
        // The posted notice says which date is right; without one, the banns are the authority.
        const notice = docs.find((d) => d.type === 'marriage_notice');
        const formRight =
          !!notice &&
          difference('ceremonyDate', notice.values.ceremony ?? '', req.values.ceremony) === 'same';
        const [bad, good] = formRight ? [banns, req] : [req, banns];
        const agree =
          notice &&
          difference('ceremonyDate', notice.values.ceremony ?? '', good.values.ceremony ?? '') === 'same'
            ? [notice.id]
            : [];
        issues.push({
          kind: 'identity',
          severity: 'substantive',
          refs: [`${banns.id}.ceremony`, `${req.id}.ceremony`],
          text: 'The banns were read for a different day.',
          wrong: `${bad.id}.ceremony`,
          truth: good.values.ceremony as string,
          truthAttr: 'ceremonyDate',
          sources: [good.id, ...agree],
        });
      }
      break;
    }
    case 'P-4':
      break;
    case 'RP':
    case 'PP':
    case 'WP':
    case 'VP':
    case 'DR':
    case 'DL':
      permitChecks(form, req, docs, ctx, issues);
      break;
  }
}

/**
 * Round 7: each permit's own condition, printed along its foot (src/sim/cases/permits.ts). The booklet is
 * the authority on who the bearer is and where they live; a permit that disagrees with it is wrong.
 */
function permitChecks(form: FormCode, permit: Doc, docs: Doc[], ctx: AnalysisContext, issues: Issue[]): void {
  const { content } = ctx;
  const id = docs.find((d) => d.type === 'id_booklet');
  const cond = `${permit.id}._cond`;
  const rule = rulesWhere(ctx, (r) => r.permit === form);
  // The census drive (Round 9): rations for the household the enumerator counted, no more and no fewer.
  const census = form === 'PP' ? docs.find((d) => d.type === 'census_return') : undefined;
  if (
    census &&
    (census.values.persons ?? '').trim() &&
    (permit.values.household ?? '').trim() !== (census.values.persons ?? '').trim()
  ) {
    const page = rulesWhere(ctx, (r) => r.id === 'census.return');
    issues.push({
      kind: 'census',
      severity: 'substantive',
      refs: [`${permit.id}.household`, `${census.id}.persons`, ...page],
      text: `The permit is for a household of ${permit.values.household}; the census counted ${census.values.persons} at the address.`,
      wrong: `${permit.id}.household`,
      truth: census.values.persons,
      truthAttr: 'household',
      sources: [census.id, ...page],
    });
  }
  // Round 14: void if altered (the lamp), VOID in violet ink (the UV bulb), outlasting the booklet, a closed district.
  const pageOf = (check: string) => rulesWhere(ctx, (r) => r.check === check);
  const altered = pageOf('altered');
  if (altered.length && permit.overwritten)
    for (const [k, under] of Object.entries(permit.overwritten))
      issues.push({
        kind: 'altered',
        severity: 'substantive',
        refs: [`${permit.id}.${k}`, ...altered],
        text: `The permit's ${k} is written over (${under} beneath): void if altered.`,
        wrong: `${permit.id}.${k}`,
        truth: null,
        sources: [...altered, permit.id],
      });
  // Round 17 (D-086, D-088): a forged paper, shown by the specimen in Forms, or by the loupe, or by the reagent.
  if (permit.forgery) {
    const k = permit.forgery.kind;
    const pages = k === 'microprint' ? pageOf('microprint') : k === 'ink' ? pageOf('ink') : pageOf('forgery');
    const wrong =
      k === 'ink' && permit.forgery.field ? `${permit.id}.${permit.forgery.field}` : `${permit.id}._form`;
    if (pages.length)
      issues.push({
        kind: 'forged',
        severity: 'substantive',
        refs: [wrong, ...pages],
        text: FORGERY_TEXT[k],
        wrong,
        alsoWrong: wrong.endsWith('._form') ? [] : [`${permit.id}._form`],
        truth: null,
        sources: [...pages, ...(k === 'microprint' || k === 'ink' ? [] : rule)],
      });
  }
  const voidPage = pageOf('void');
  if (voidPage.length && permit.voided)
    issues.push({
      kind: 'void',
      severity: 'substantive',
      refs: [`${permit.id}._form`, ...voidPage],
      text: 'Under the violet bulb the permit reads VOID: its office cancelled it.',
      wrong: `${permit.id}._form`,
      truth: null,
      sources: [...voidPage, permit.id],
    });
  const outlast = pageOf('outlast');
  const pe = parseOfficial(permit.values.expiry ?? ''),
    be = id ? parseOfficial(id.values.expiry ?? '') : null;
  if (outlast.length && id && pe && be && compareDates(be, ctx.today) >= 0 && compareDates(pe, be) > 0)
    issues.push({
      kind: 'outlasts',
      severity: 'substantive',
      refs: [`${permit.id}.expiry`, `${id.id}.expiry`, ...outlast],
      text: `The permit runs to ${permit.values.expiry}, after the booklet's ${id.values.expiry}.`,
      wrong: `${permit.id}.expiry`,
      truth: null,
      sources: [...outlast, id.id],
    });
  for (const page of ctx.rules.filter((r) => r.check === 'closed')) {
    const names = (page.closedTo ?? []).map((x) => content.districtById.get(x)?.name.toLowerCase() ?? x);
    for (const k of ['to', 'visiting']) {
      const v = (permit.values[k] ?? '').trim();
      if (v && names.includes(v.toLowerCase()))
        issues.push({
          kind: 'quarantine',
          severity: 'substantive',
          refs: [`${permit.id}.${k}`, `rule:${page.id}`],
          text: `The permit is into ${v}, which ${page.title} closes.`,
          wrong: `${permit.id}.${k}`,
          truth: null,
          sources: [`rule:${page.id}`, 'notice'],
        });
    }
  }
  switch (form) {
    case 'RP':
    case 'PP': {
      // FROM (Residence) / DISTRICT (Provision) must be the district on the booklet. A booklet naming a
      // town on no map is the booklet's fault, not the permit's (the map says so).
      const key = form === 'RP' ? 'from' : 'district';
      const shown = permit.values[key] ?? '';
      const own = id?.values.district ?? '';
      if (!id || !own || !onMap(content, own) || difference('district', shown, own) === 'same') break;
      if (boundaryExplained(shown, own, id.values.address ?? '')) break;
      const label = form === 'RP' ? 'FROM' : 'DISTRICT';
      issues.push({
        kind: 'permit',
        severity: 'substantive',
        refs: [`${permit.id}.${key}`, `${id.id}.district`, ...rule],
        text: `The permit's ${label} is ${shown}; the bearer's booklet says ${own}.`,
        wrong: `${permit.id}.${key}`,
        truth: own,
        truthAttr: 'district',
        sources: [id.id, cond, ...rule, ...(permit.roles.subject ? [`ledger:${permit.roles.subject}`] : [])],
      });
      break;
    }
    case 'WP': {
      // The bearer's age on the day, by the booklet (the authority), else by the permit.
      const born = id?.values.birth ?? permit.values.birth ?? '';
      const a = underAge(born, ctx.today, ctx.params.workMin);
      if (!a?.under) break;
      issues.push({
        kind: 'underage',
        severity: 'substantive',
        refs: [`${permit.id}.birth`, cond, 'calendar', ...rule],
        text: `Born ${born}: ${a.age} years old today. A Work Permit wants ${ctx.params.workMin}.`,
        wrong: `${permit.id}.birth`,
        alsoWrong: [...(id ? [`${id.id}.birth`] : []), `${permit.id}._form`],
        truth: null,
        sources: [
          cond,
          'calendar',
          ...rule,
          ...(id ? [id.id] : []),
          ...(permit.roles.subject ? [`ledger:${permit.roles.subject}`] : []),
        ],
      });
      break;
    }
    case 'DR': {
      // A property sale (Round 16, Law 7): the seller as the Ledger has them, the witness, the date.
      const deed = docs.find((d) => d.type === 'deed');
      const page = rulesWhere(ctx, (r) => r.check === 'deed');
      // Round 17: the registration copies the deed; a slip in the copy is corrected from the deed.
      if (deed)
        for (const k of ['seller', 'propertyAddress'] as const) {
          const a = (permit.values[k] ?? '').trim(),
            b = (deed.values[k] ?? '').trim();
          const d = a && b ? difference(k, a, b) : 'same';
          if (d === 'same') continue;
          issues.push({
            kind: d === 'clerical' ? 'clerical' : 'identity',
            severity: d === 'clerical' ? 'clerical' : 'substantive',
            refs: [`${permit.id}.${k}`, `${deed.id}.${k}`],
            text: `The registration's ${k === 'seller' ? 'seller' : 'property'} is "${a}"; the deed has "${b}".`,
            wrong: `${permit.id}.${k}`,
            truth: b,
            truthAttr: k,
            sources: [deed.id],
          });
        }
      if (!deed || !page.length) break;
      const standing = sellerStanding(ctx, deed.values.seller ?? '', deed.values.propertyAddress ?? '');
      if (standing === 'unknown')
        issues.push({
          kind: 'deed-unknown',
          severity: 'substantive',
          refs: [`${deed.id}.seller`, ...page],
          text: `The deed's seller, ${deed.values.seller}, is nobody the Ledger knows.`,
          wrong: `${deed.id}.seller`,
          truth: null,
          sources: [...page, 'ledger:search'],
        });
      else if (standing === 'elsewhere')
        issues.push({
          kind: 'deed-not-owner',
          severity: 'substantive',
          refs: [`${deed.id}.seller`, ...page],
          text: `${deed.values.seller} is not the registered owner of ${deed.values.propertyAddress}.`,
          wrong: `${deed.id}.seller`,
          truth: null,
          sources: [...page, 'ledger:search'],
        });
      if (!(deed.values.witness ?? '').replace(/[-—–\s]/g, ''))
        issues.push({
          kind: 'deed-unwitnessed',
          severity: 'substantive',
          refs: [`${deed.id}.witness`, ...page],
          text: 'The deed is not witnessed.',
          wrong: `${deed.id}.witness`,
          truth: null,
          sources: [...page, deed.id],
        });
      const dd = parseOfficial(deed.values.deedDate ?? '');
      if (dd && compareDates(dd, ctx.today) > 0)
        issues.push({
          kind: 'deed-postdated',
          severity: 'substantive',
          refs: [`${deed.id}.deedDate`, 'calendar', ...page],
          text: `The deed is dated ${deed.values.deedDate}, after today.`,
          wrong: `${deed.id}.deedDate`,
          truth: null,
          sources: [...page, 'calendar'],
        });
      break;
    }
    case 'DL': {
      // Round 17: a dog on the Board's list of dangerous breeds gets no licence (its page in Forms has the list).
      const breed = (permit.values.breed ?? '').trim();
      if (breed && bannedBreed(breed))
        issues.push({
          kind: 'dog-banned',
          severity: 'substantive',
          refs: [`${permit.id}.breed`, cond, ...rule],
          text: `A ${breed} is on the Board's list of dangerous dogs: no licence.`,
          wrong: `${permit.id}.breed`,
          truth: null,
          sources: [cond, ...rule],
        });
      break;
    }
    case 'VP': {
      // A visit to the closed (Round 13): the host, looked up by name, DECEASED and CLASS Q. Oske's tray.
      const host = (permit.values.host ?? '').trim();
      const closed = host && ctx.params.refer.has('hostDead') ? closedByName(ctx, host) : null;
      if (closed)
        issues.push({
          kind: 'host-dead',
          severity: 'restricted',
          category: 'hostDead',
          refs: [`${permit.id}.host`, `ledger:${closed.key}.status`],
          text: `The host, ${host}, is closed in the Ledger: DECEASED ${closed.deathDate ? formatOfficial(closed.deathDate) : ''}, Class Q.`,
        });
      const v = visitTooLong(permit.values.from ?? '', permit.values.expiry ?? '', ctx.params.visitMax);
      if (!v?.tooLong) break;
      issues.push({
        kind: 'visit-long',
        severity: 'substantive',
        refs: [`${permit.id}.expiry`, `${permit.id}.from`, cond, ...rule],
        text: `The visit runs ${v.days} days, ${permit.values.from} to ${permit.values.expiry}; ${ctx.params.visitMax} at most.`,
        wrong: `${permit.id}.expiry`,
        alsoWrong: [`${permit.id}.from`, `${permit.id}._form`],
        truth: null,
        sources: [cond, permit.id, ...rule],
      });
      break;
    }
  }
}

/** What a forgery is, in the analyzer's words (Round 17). */
const FORGERY_TEXT: Record<ForgeryKind, string> = {
  crayon: 'The permit is drawn in crayon.',
  'very-official': "The permit calls itself VERY OFFICIAL. The Hall's do not.",
  beermat: 'The permit is printed on a beer mat from the Lamb and Flag.',
  duck: 'Where the emblem should be, there is a duck.',
  'header-typo': "The printed heading is spelt wrong: not the Hall's stock.",
  'band-shade': "The band is not the permit's colour: not the Hall's stock.",
  'wrong-emblem': "The emblem is another permit's: not the Hall's stock.",
  typeface: "The entries are typed on another machine than the Hall's.",
  microprint: "Under the loupe the border's microprint is wrong: not the Hall's stock.",
  ink: 'Under the reagent an entry bleeds brown: washed out and written again.',
};

/** Reunion Registry: is the person above the person recorded dead below? Same given name, same birth. */
function analyzeReunion(c: Pick<Case, 'docs' | 'people'>, issues: Issue[]): Analysis {
  const below = c.docs.find((d) => d.type === 'form_rr1');
  const above = c.docs.find((d) => d.type === 'heron_extract');
  if (!below || !above) return { issues, expected: ['REJECT'], tags: {} };
  for (const attr of ['given', 'birth'] as const) {
    const a = below.values[attr] ?? '',
      b = above.values[attr] ?? '';
    if (difference(attr === 'given' ? 'name' : 'birth', a, b) !== 'same')
      issues.push({
        kind: 'identity',
        severity: 'substantive',
        refs: [`${below.id}.${attr}`, `${above.id}.${attr}`],
        text: `The ${attr === 'given' ? 'given names' : 'dates of birth'} do not match ("${a}" / "${b}").`,
        wrong: `${above.id}.${attr}`,
        alsoWrong: [`${below.id}.${attr}`],
        truth: a,
        truthAttr: attr === 'given' ? 'name' : 'birth',
        sources: [below.id, ...(c.people.subject ? [`ledger:${c.people.subject}`] : [])],
      });
  }
  return { issues, expected: [issues.length ? 'REJECT' : 'APPROVE'], tags: {} };
}

/** What the Handbook's map and sanctions find wrong (docs/DESK_REDESIGN.md §12). */
function handbookIssues(
  c: Pick<Case, 'form' | 'docs' | 'people'>,
  ctx: AnalysisContext,
  docs: Doc[],
  req: Doc | undefined,
  issues: Issue[],
): void {
  const { content } = ctx;
  const mapRules = rulesWhere(ctx, (r) => r.check === 'map');
  // A place that is on no map of Anselbury.
  if (mapRules.length)
    for (const d of docs)
      for (const f of fieldsOf(content, d)) {
        const v = d.values[f.key];
        if (!PLACE_ATTRS.has(f.attr) || !v?.trim() || onMap(content, v)) continue;
        const cid = d.roles[f.role] ?? null;
        const rec = cid ? ctx.civic(cid) : undefined;
        const cit = cid ? ctx.pop.byId.get(cid) : undefined;
        const truth =
          f.attr === 'district' && rec
            ? recordValue(rec, 'district')
            : f.attr === 'birthDistrict' && cit
              ? districtName(cit.district)
              : null;
        const shows = truth
          ? [
              ...docsShowing(content, docs, cid, 'district', truth, d),
              ...docsShowing(content, docs, cid, 'birthDistrict', truth, d),
            ]
          : [];
        issues.push({
          kind: 'unknown-place',
          severity: 'substantive',
          refs: [`${d.id}.${f.key}`, ...mapRules],
          text: `${docType(content, d)?.title}: "${v}" is on no map of Anselbury.`,
          wrong: `${d.id}.${f.key}`,
          truth,
          truthAttr: 'district',
          orNone: true,
          sources: [...mapRules, ...(cid ? [`ledger:${cid}`] : []), ...shows],
        });
      }
  // A sanction: the request is closed to this person.
  const sid = c.people.subject;
  const rec = sid ? ctx.civic(sid) : undefined;
  if (!req || !sid || !rec) return;
  for (const r of ctx.rules) {
    if (!barApplies(content, r, c.form, rec.birth, recordValue(rec, 'district'))) continue;
    const birthKey = fieldsOf(content, req).find((f) => f.attr === 'birth' && req.roles[f.role] === sid)?.key;
    if (!birthKey) continue;
    const also = docs
      .filter((d) => d !== req)
      .flatMap((d) =>
        fieldsOf(content, d)
          .filter((f) => f.attr === 'birth' && d.roles[f.role] === sid)
          .map((f) => `${d.id}.${f.key}`),
      );
    issues.push({
      kind: 'barred',
      severity: 'substantive',
      refs: [`${req.id}.${birthKey}`, `rule:${r.id}`],
      text: `${rec.given} ${rec.surname} is barred from ${content.docTypeById.get(FORM_DOC[c.form] ?? '')?.title ?? `Form ${c.form}`} by ${r.title}.`,
      wrong: `${req.id}.${birthKey}`,
      alsoWrong: [...also, `${req.id}._form`],
      truth: null,
      sources: [`rule:${r.id}`, `ledger:${sid}`],
    });
  }
}

function siblings(pop: Population, id: string): string[] {
  const c = pop.byId.get(id);
  if (!c) return [];
  const out = new Set<string>();
  for (const p of c.parentIds) for (const k of pop.byId.get(p)?.childIds ?? []) if (k !== id) out.add(k);
  return [...out];
}

/**
 * Round 18 (docs/ROUND18.md §3, D-093): the day's notices on a permit. A bearer a notice demands a paper of, without
 * it; a permit the notice sends to the tray; a borrowed Ledger number on a day bearers are looked up.
 */
function noticeIssues(c: Pick<Case, 'form' | 'docs' | 'people' | 'petitioner'>, ctx: AnalysisContext, docs: Doc[], req: Doc, issues: Issue[]): void {
  if (!req.type.startsWith('permit_')) return;
  const book = docs.find((d) => d.type === 'id_booklet');
  const name = (book?.values.district ?? req.values.district ?? req.values.from ?? '').trim().toLowerCase();
  const district = ctx.content.districts.find((d) => d.name.toLowerCase() === name)?.id;
  const P = ctx.params;
  for (const d of P.demands) {
    if (!reaches(d, district, c.form) || docs.some((x) => x.type === d.paper)) continue;
    const title = ctx.content.docTypeById.get(d.paper)?.title ?? d.paper;
    issues.push({ kind: 'demand-missing', severity: 'substantive', refs: [`rule:${d.ruleId}`, `${req.id}._form`], text: `No ${title}, which ${ctx.content.ruleById.get(d.ruleId)?.title ?? 'the notice'} demands.`, wrong: `${req.id}._form`, truth: null, sources: [`rule:${d.ruleId}`, ...(c.petitioner ? ['face'] : [])] });
  }
  for (const t of P.trays) {
    if (!reaches(t, district, c.form)) continue;
    issues.push({ kind: 'notice-tray', severity: 'restricted', category: 'notice-tray', refs: [`rule:${t.ruleId}`, `${req.id}._form`], text: `${ctx.content.ruleById.get(t.ruleId)?.title ?? 'A notice'}: this permit goes to Oske's tray.` });
  }
  // A number the Ledger gives the bearer otherwise, on both papers alike: the look-up shows it, and the bearer, asked, says whose it is.
  const look = P.lookups.find((l) => reaches(l, district, c.form));
  if (look) for (const i of issues) if (i.kind === 'identity' && i.truthAttr === 'ledgerNo') i.sources = [...new Set([...(i.sources ?? []), `rule:${look.ruleId}`, ...(c.petitioner ? ['face'] : [])])];
}

function decide(form: FormCode, issues: Issue[], params: RuleParams): Analysis {
  const restricted = issues.filter(
    (i) =>
      i.severity === 'restricted' &&
      i.category &&
      (params.refer.has(i.category) || params.seal.has(i.category)),
  );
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
