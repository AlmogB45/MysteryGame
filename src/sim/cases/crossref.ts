/**
 * Cross-reference mode: the player selects 1–4 things (document fields, rulebook clauses, the desk
 * calendar) and asserts. Comparable selections that disagree become Findings.
 */
import { reaches } from '../rules/rules';
import type { Content } from '../../content/loader';
import { compareDates, formatOfficial, parseOfficial, type GameDate } from '../calendar/calendar';
import { correctionAttrOf, docType, FORM_DOC } from './analyze';
import { difference } from './compare';
import type { Case, Doc, Finding, Issue, IssueKind } from './types';
import {
  barApplies,
  barWho,
  districtOfPrefix,
  onMap,
  PLACE_ATTRS,
  prefixExplained,
  prefixOf,
  prefixOfDistrict,
  withPrefix,
} from './handbook';
import {
  boundaryExplained,
  PERMIT_DOC,
  underAge,
  visitTooLong,
  type PermitForm,
  bannedBreed,
} from './permits';
import { activeRules, mergeParams } from '../rules/rules';

export type XRef =
  | { kind: 'field'; docId: string; field: string }
  | { kind: 'rule'; ruleId: string }
  | { kind: 'calendar' }
  /** The person at the window. */
  | { kind: 'face' }
  /** A known hand from the pocket notebook (her letters, Oske's memos…). */
  | { kind: 'hand'; handId: string };

export interface XResult {
  result: 'finding' | 'consistent' | 'wrong' | 'explained';
  text: string;
  finding?: Finding;
  /** Why two things can't be compared, when there is more to say than that (a Handbook page's reason). */
  hint?: string;
}

interface Resolved {
  ref: string;
  attr: string;
  person: string | null; // citizen id for person attributes, null for doc/rule/calendar
  value: string;
  label: string;
  doc?: Doc;
  form?: string;
}

const PERSON_ATTRS = new Set([
  'name',
  'ledgerNo',
  'birth',
  'district',
  'address',
  'status',
  'deathDate',
  'deathCause',
  'deathPlace',
  'recordedAs',
  'correctValue',
  'newAddress',
  'newDistrict',
  'relation',
  'recordClass',
  'fatherName',
  'motherName',
  'birthDistrict',
]);

/** Attribute families that can be compared with each other. */
function family(attr: string): string {
  if (attr === 'recordedAs' || attr === 'correctValue') return 'correction';
  if (attr === 'permitDistrict' || attr === 'newDistrict') return 'destination';
  if (attr === 'expiry' || attr === 'today') return 'validity';
  return attr;
}

function resolve(content: Content, c: Case, docs: Doc[], ref: XRef, today: GameDate): Resolved | null {
  if (ref.kind === 'calendar')
    return { ref: 'calendar', attr: 'today', person: null, value: formatOfficial(today), label: 'Calendar' };
  if (ref.kind === 'hand')
    return {
      ref: `hand:${ref.handId}`,
      attr: 'hand',
      person: null,
      value: ref.handId,
      label: `${content.hands.get(ref.handId)?.name ?? 'A known hand'}`,
    };
  if (ref.kind === 'face')
    return c.petitioner
      ? {
          ref: 'face',
          attr: 'face',
          person: null,
          value: c.petitioner.citizenId,
          label: 'The person at the window',
        }
      : null;
  if (ref.kind === 'rule') {
    const r = content.ruleById.get(ref.ruleId);
    // Round 18 (D-093): a notice that demands a paper, sends permits to the tray, or wants a look-up.
    if (r?.demand || r?.tray || r?.lookup) return { ref: `rule:${ref.ruleId}`, attr: 'notice', person: null, value: r.id, label: r.title };
    // A Handbook page that checks a kind of entry: the map, the prefix table, a sanction.
    if (r?.check || r?.bar)
      return {
        ref: `rule:${ref.ruleId}`,
        attr: r.bar ? 'bar' : `handbook-${r.check}`,
        person: null,
        value: '',
        label: r.title,
      };
    // A permit's page: it checks that permit's condition, like the line printed on the card.
    if (r?.permit)
      return {
        ref: `rule:${ref.ruleId}`,
        attr: 'permit-page',
        person: null,
        value: r.permit,
        label: r.title,
        form: r.permit,
      };
    if (!r?.cite)
      return {
        ref: `rule:${ref.ruleId}`,
        attr: 'rule-text',
        person: null,
        value: '',
        label: r?.title ?? 'Rule',
      };
    const value = r.cite.value === 'today' ? formatOfficial(today) : r.cite.value;
    return {
      ref: `rule:${ref.ruleId}`,
      attr: r.cite.attr === 'expiry' ? 'today' : r.cite.attr,
      person: null,
      value,
      label: r.title,
      form: r.cite.form,
    };
  }
  const d = docs.find((x) => x.id === ref.docId);
  if (!d) return null;
  const t = docType(content, d);
  if (ref.field === '_rev')
    return {
      ref: `${d.id}._rev`,
      attr: 'revision',
      person: null,
      value: String(d.revision ?? ''),
      label: `${t?.code ?? ''} revision`,
      doc: d,
      form: t?.code,
    };
  if (ref.field === '_seal')
    return {
      ref: `${d.id}._seal`,
      attr: 'seal',
      person: null,
      value: d.sealed === false ? 'none' : d.sealForged ? 'forged' : 'sealed',
      label: `${t?.title ?? ''} seal`,
      doc: d,
    };
  // The photograph shows whoever it shows; if nobody tampered with it, that is the person at the window.
  if (ref.field === '_sig')
    return d.signature
      ? {
          ref: `${d.id}._sig`,
          attr: 'hand',
          person: null,
          value: d.signature.hand,
          label: `${t?.title ?? d.title ?? 'Paper'}: signature`,
          doc: d,
        }
      : null;
  if (ref.field === '_cond')
    return t?.condition
      ? {
          ref: `${d.id}._cond`,
          attr: `condition-${t.condition.check}`,
          person: null,
          value: '',
          label: `${t.title}: conditions`,
          doc: d,
        }
      : null;
  if (ref.field === '_form')
    return {
      ref: `${d.id}._form`,
      attr: 'paper',
      person: null,
      value: d.type,
      label: t?.title ?? d.title ?? 'Paper',
      doc: d,
    };
  if (ref.field === '_photo')
    return {
      ref: `${d.id}._photo`,
      attr: 'face',
      person: null,
      value:
        d.photoState === 'missing'
          ? '(torn out)'
          : (d.photoOf ?? c.petitioner?.citizenId ?? d.roles.subject ?? ''),
      label: `${t?.title ?? ''} photograph`,
      doc: d,
    };
  const f = t?.fields.find((x) => x.key === ref.field);
  if (!f) return null;
  const person = PERSON_ATTRS.has(f.attr) ? (d.roles[f.role] ?? null) : null;
  return {
    ref: `${d.id}.${f.key}`,
    attr: f.attr,
    person,
    value: d.values[f.key] ?? '',
    label: `${t?.title}: ${f.label}`,
    doc: d,
  };
}

/** Map a desk ref to the analyzer's vocabulary (ledger extract fields → ledger refs). */
function canonicalRefs(r: Resolved): string[] {
  const out = [r.ref];
  if (r.doc?.type === 'ledger_extract' && r.person) {
    const attrMap: Record<string, string> = {
      name: 'name',
      ledgerNo: 'ledgerNo',
      birth: 'birth',
      status: 'status',
      address: 'address',
      deathDate: 'deathDate',
      recordClass: 'recordClass',
      district: 'district',
    };
    const a = attrMap[r.attr];
    if (a) out.push(`ledger:civic:${r.person}.${a}`);
  }
  return out;
}

/**
 * What one end of a thread says, as a value a correction slip can carry (a name, a date, a number,
 * "Rev. 3"). Null when that end has no value of its own: a seal, a face, a hand, a whole paper, a clause
 * that quotes nothing.
 */
export function refValue(
  content: Content,
  c: Case,
  desk: Doc[],
  ref: XRef,
  today: GameDate,
  other?: XRef,
): string | null {
  const r = resolve(content, c, desk, ref, today);
  if (!r) return null;
  // The prefix table, threaded to a Ledger number, says what the number should be: the same digits under
  // the letters of the district the paper gives.
  if (r.attr === 'handbook-prefix' && other) {
    const o = resolve(content, c, desk, other, today);
    const district = o ? districtOnPaper(content, o) : null;
    const want = district ? prefixOfDistrict(content, district) : null;
    return o?.attr === 'ledgerNo' && want && prefixOf(o.value) !== want ? withPrefix(o.value, want) : null;
  }
  if (
    ['seal', 'face', 'hand', 'paper', 'rule-text', 'permit-page'].includes(r.attr) ||
    r.attr.startsWith('condition-')
  )
    return null;
  if (r.attr.startsWith('age') || r.value.startsWith('age:') || r.value.startsWith('permit:')) return null;
  if (r.attr === 'revision') return r.value ? `Rev. ${r.value}` : null;
  const v = r.value.trim();
  // A blank printed as a dash ("Died: —") is not a value anyone can be wrong about.
  return v && !/^[-—–\s]+$/.test(v) ? v : null;
}

let findingSeq = 0;

export function crossReference(
  content: Content,
  c: Case,
  desk: Doc[],
  refs: XRef[],
  today: GameDate,
): XResult {
  const resolved = refs.map((r) => resolve(content, c, desk, r, today));
  if (resolved.some((r) => !r))
    return { result: 'wrong', text: 'Those are not things that can be compared.' };
  const rs = resolved as Resolved[];

  // Single selection: only an absence can be noted (a missing seal).
  if (rs.length === 1) {
    const r = rs[0] as Resolved;
    if (r.attr === 'seal' && r.value === 'none')
      return finding(c, rs, `${r.label}: none. The paper is unsealed.`, 'unsealed');
    if (r.attr === 'seal' && r.value === 'forged')
      return finding(
        c,
        rs,
        `${r.label}: one ring, and the lettering is wrong. Not the Registry's seal.`,
        'forged-seal',
      );
    if (r.attr === 'seal') return { result: 'consistent', text: `${r.label}: two rings, lettered SEAL.` };
    const ref0 = refs[0];
    if (ref0?.kind === 'field' && r.doc?.overwritten?.[ref0.field]) {
      return finding(
        c,
        rs,
        `${r.label}: "${r.value}" is written over "${r.doc.overwritten[ref0.field]}".`,
        'backdated',
      );
    }
    if (r.ref.startsWith('rule:')) {
      const rule = content.ruleById.get(r.ref.slice(5));
      const needed = rule?.requires[c.form];
      if (needed) {
        const missing = needed.filter((t) => !desk.some((d) => d.type === t && !d.reference));
        if (missing.length)
          return finding(
            c,
            rs,
            `Missing: ${missing.map((t) => content.docTypeById.get(t)?.title ?? t).join(', ')}.`,
            'missing-doc',
          );
        return { result: 'consistent', text: 'Every required paper is here.' };
      }
    }
    return { result: 'wrong', text: 'Select two things to compare.' };
  }

  // Round 18: a notice of the day against a permit.
  const notice = rs.length === 2 ? rs.find((r) => r.attr === 'notice') : undefined;
  if (notice) return noticeCheck(content, c, desk, notice, rs.find((r) => r !== notice) as Resolved, rs);

  // A Handbook page against an entry: the map, the prefix table, a sanction.
  const page =
    rs.length === 2 ? rs.find((r) => r.attr.startsWith('handbook-') || r.attr === 'bar') : undefined;
  if (page) return handbookCheck(content, c, desk, page, rs.find((r) => r !== page) as Resolved, rs, today);

  // A permit's condition (the line along its foot, or its Handbook page) against an entry.
  const cond =
    rs.length === 2 ? rs.find((r) => r.attr.startsWith('condition-') || r.attr === 'permit-page') : undefined;
  if (cond) return conditionCheck(content, c, desk, cond, rs.find((r) => r !== cond) as Resolved, rs, today);
  // A visit's FROM against its UNTIL: how long is it?
  const from = rs.length === 2 ? rs.find((r) => r.attr === 'visitFrom') : undefined;
  const until = rs.find((r) => r.attr === 'expiry' && r !== from);
  if (from && until && from.doc && from.doc === until.doc) return visitCheck(content, from.doc, rs, c);

  // A clause that lists the papers a form needs, against the request: is every one of them here?
  const listRule =
    rs.length === 2
      ? rs.find((r) => r.ref.startsWith('rule:') && content.ruleById.get(r.ref.slice(5))?.requires[c.form])
      : undefined;
  const paper = rs.find((r) => r.attr === 'paper' && r !== listRule);
  if (listRule && paper) {
    const needed = content.ruleById.get(listRule.ref.slice(5))?.requires[c.form] ?? [];
    const missing = needed.filter((t) => !desk.some((d) => d.type === t && !d.reference));
    if (missing.length)
      return finding(
        c,
        rs,
        `Missing: ${missing.map((t) => content.docTypeById.get(t)?.title ?? t).join(', ')}.`,
        'missing-doc',
      );
    return { result: 'consistent', text: 'Every required paper is here.' };
  }

  // A seal against a clause about seals: does it look the way the clause says a Registry seal looks?
  const sealRule =
    rs.length === 2
      ? rs.find(
          (r) => r.attr === 'rule-text' && /seal/i.test(content.ruleById.get(r.ref.slice(5))?.text ?? ''),
        )
      : undefined;
  const seal = rs.find((r) => r.attr === 'seal');
  if (sealRule && seal) {
    if (seal.value === 'none')
      return finding(
        c,
        rs,
        `${seal.label}: none. The clause wants a seal; the paper is unsealed.`,
        'unsealed',
      );
    if (seal.value === 'forged')
      return finding(
        c,
        rs,
        `${seal.label}: one ring, and the lettering is wrong. Not the Registry's seal.`,
        'forged-seal',
      );
    return { result: 'consistent', text: `${seal.label}: two rings, lettered SEAL, as the clause says.` };
  }

  // Comparability: one attribute family, one person.
  // "Recorded as" / "Correct entry" on an L-12 compare with whatever entry is being corrected.
  const fams = new Set(rs.map((r) => family(r.attr)));
  if (fams.has('correction') && fams.size === 2) {
    const other = [...fams].find((f) => f !== 'correction') as string;
    if (other === 'name' || other === 'birth') {
      fams.delete('correction');
      for (const r of rs) if (family(r.attr) === 'correction') r.attr = other;
    }
  }
  if (fams.size !== 1) return { result: 'wrong', text: 'Those entries describe different things.' };
  const fam = [...fams][0] as string;
  if (fam === 'hand') {
    const ids = new Set(rs.map((r) => r.value));
    return ids.size > 1
      ? finding(c, rs, 'Not the same hand.', 'identity')
      : { result: 'consistent', text: 'The same hand. Every habit is there.' };
  }
  if (fam === 'paper') return { result: 'wrong', text: 'Those can\u2019t be compared.' };
  if (fam === 'face') {
    // Round 18 (D-092): no photograph at all; or the right face, put back in (the dry stamp doesn't meet).
    if (rs.some((r) => r.doc?.photoState === 'missing'))
      return finding(c, rs, 'There is no photograph: it has been torn out of the booklet.', 'photo');
    if (rs.some((r) => r.doc?.photoState === 'resealed') && !rs.some((r) => r.doc?.photoOf))
      return finding(
        c,
        rs,
        'The face is theirs, but the dry stamp does not meet across the photograph’s edge: it was taken out and put back.',
        'photo',
      );
    const ids = new Set(rs.map((r) => r.value));
    return ids.size > 1
      ? finding(c, rs, 'The photograph is of somebody else.', 'photo')
      : { result: 'consistent', text: 'The photograph is of the person at the window.' };
  }
  const persons = new Set(rs.map((r) => r.person).filter((p) => p !== null));
  if (persons.size > 1) return { result: 'wrong', text: 'Those entries describe different people.' };
  if (fam === 'revision') {
    const forms = new Set(rs.map((r) => r.form).filter(Boolean));
    if (forms.size > 1) return { result: 'wrong', text: 'That clause is about a different form.' };
  }

  // Validity: expiry against today.
  if (fam === 'validity') {
    const exp = rs.find((r) => r.attr === 'expiry');
    const now = rs.find((r) => r.attr === 'today');
    if (!exp || !now) return { result: 'consistent', text: 'Both dates agree.' };
    const d = parseOfficial(exp.value);
    if (d && compareDates(d, today) < 0)
      return finding(c, rs, `${exp.label}: ${exp.value} — expired before today (${now.value}).`, 'expired');
    return { result: 'consistent', text: `${exp.label}: still valid on ${now.value}.` };
  }

  // Permit rules: a destination district against "removal into X requires a permit".
  const permitRule = rs.find((r) => r.value.startsWith('permit:'));
  if (permitRule && fam === 'destination') {
    const district = permitRule.value.slice(7);
    // (The clause carries the attribute too: the destination is the entry, whichever end it is.)
    const dest = rs.find((r) => r.attr === 'newDistrict' && r !== permitRule);
    if (!dest || dest.value.trim().toLowerCase() !== district.toLowerCase())
      return { result: 'consistent', text: 'That clause does not apply to this removal.' };
    const permit = desk.find(
      (d) => d.type === 'permit' && (d.values.district ?? '').toLowerCase() === district.toLowerCase(),
    );
    if (!permit)
      return finding(
        c,
        rs,
        `Removal into ${district} requires a Residence Permit for ${district}; there is none.`,
        'permit',
      );
    return { result: 'consistent', text: `A permit for ${district} is on the desk.` };
  }

  // Age rules: a birth date against "of age (N)".
  const ageRule = rs.find((r) => r.value.startsWith('age:'));
  if (ageRule && fam === 'birth') {
    const min = Number(ageRule.value.slice(4));
    const births = rs.filter((r) => r !== ageRule);
    for (const b of births) {
      const d = parseOfficial(b.value);
      if (!d) continue;
      let age = today.y - d.y;
      if (today.m < d.m || (today.m === d.m && today.d < d.d)) age--;
      if (age < min) return finding(c, rs, `${b.label}: ${b.value} — not yet ${min}.`, 'underage');
    }
    return { result: 'consistent', text: `Of age (${min} or over).` };
  }

  // L-12: the difference between what is recorded and the requested correction is the request itself.
  if (c.form === 'L-12') {
    const req = desk.find((d) => d.type === 'form_l12');
    const attr = correctionAttrOf(req?.values.field ?? '');
    if (
      req &&
      attr &&
      (fam === attr || fam === 'correction') &&
      rs.every((r) => r.person === c.people.subject || r.person === null) &&
      !rs.some((r) => r.ref.endsWith('.recordedAs') && rs.some((o) => o.doc?.type === 'ledger_extract'))
    ) {
      const vals = rs.map((r) => r.value);
      const rec = req.values.recordedAs ?? '';
      const cor = req.values.correctValue ?? '';
      const isPair = vals.every(
        (v) => difference(attr, v, rec) === 'same' || difference(attr, v, cor) === 'same',
      );
      const mixed =
        vals.some((v) => difference(attr, v, rec) === 'same') &&
        vals.some((v) => difference(attr, v, cor) === 'same') &&
        difference(attr, rec, cor) !== 'same';
      if (isPair && mixed)
        return { result: 'explained', text: 'That difference is the correction being requested.' };
    }
  }

  // Pairwise comparison.
  const diffs: string[] = [];
  let worst: 'clerical' | 'substantive' | null = null;
  const corrected =
    c.form === 'L-12' ? correctionAttrOf(desk.find((d) => d.type === 'form_l12')?.values.field ?? '') : null;
  const cmpAttr =
    fam === 'correction' ? (corrected ?? 'name') : fam === 'destination' ? 'district' : rs[0]!.attr;
  for (let i = 0; i < rs.length; i++)
    for (let j = i + 1; j < rs.length; j++) {
      const a = rs[i]!,
        b = rs[j]!;
      const d = difference(cmpAttr, a.value, b.value);
      if (d !== 'same') {
        diffs.push(`${a.label} "${a.value}" ≠ ${b.label} "${b.value}"`);
        worst = worst === 'substantive' || d === 'substantive' ? 'substantive' : 'clerical';
      }
    }
  if (!diffs.length)
    return { result: 'consistent', text: `Consistent: ${rs.map((r) => r.label).join(', ')}.` };
  const kind: IssueKind =
    fam === 'revision'
      ? 'revision'
      : fam === 'destination'
        ? 'permit'
        : worst === 'clerical'
          ? 'clerical'
          : 'identity';
  return finding(c, rs, diffs.join('; ') + '.', kind);
}

/** How long a visit runs, from the card's FROM to its UNTIL. */
/** The day's limits (Round 16: a notice may change the longest visit or the youngest worker for a day or two). */
function limitsOn(content: Content, c: Case): { visitMax: number; workMin: number } {
  const p = mergeParams(activeRules(content, c.day));
  return { visitMax: p.visitMax, workMin: p.workMin };
}

function visitCheck(content: Content, permit: Doc, rs: Resolved[], c: Case): XResult {
  const max = limitsOn(content, c).visitMax;
  const v = visitTooLong(permit.values.from ?? '', permit.values.expiry ?? '', max);
  if (!v) return { result: 'wrong', text: '', hint: 'Those dates can’t be read.' };
  if (v.tooLong)
    return finding(
      c,
      rs,
      `${permit.values.from} to ${permit.values.expiry}: ${v.days} days. A visit may run ${max} at most today.`,
      'visit-long',
    );
  return {
    result: 'consistent',
    text: `${permit.values.from} to ${permit.values.expiry}: ${v.days} days. Within ${max}.`,
  };
}

/** A permit's printed condition (or its page in the Handbook) against an entry on the desk. */
/** A permit laid beside its specimen (Round 17): is it the Hall's stock? Only what the eye can see answers here. */
function specimenCheck(c: Case, entry: Resolved, rs: Resolved[]): XResult {
  const d = entry.doc;
  if (!d || !d.type.startsWith('permit_') || !['paper', 'seal'].includes(entry.attr))
    return { result: 'wrong', text: '', hint: 'Lay the permit itself beside its specimen: tie its heading.' };
  const f = d.forgery;
  // Forgeries only an instrument shows look like the specimen to the naked eye.
  if (f && f.kind !== 'microprint' && f.kind !== 'ink')
    return finding(c, rs, SPECIMEN_SAYS[f.kind] ?? 'Not the Hall’s stock.', 'forged');
  return {
    result: 'consistent',
    text: `${entry.label}: heading, colour, emblem and type as on the specimen.`,
  };
}

const SPECIMEN_SAYS: Record<string, string> = {
  crayon: 'Drawn in crayon. The specimen is printed.',
  'very-official': 'The specimen does not call itself VERY OFFICIAL.',
  beermat: 'A beer mat. The specimen is card, and does not advertise the Lamb and Flag.',
  duck: 'The specimen has no duck.',
  'header-typo': 'The heading is spelt differently from the specimen’s.',
  'band-shade': 'The band is not the specimen’s colour.',
  'wrong-emblem': 'The emblem is not the specimen’s.',
  typeface: 'The entries are not in the specimen’s type.',
};

function conditionCheck(
  content: Content,
  c: Case,
  desk: Doc[],
  cond: Resolved,
  entry: Resolved,
  rs: Resolved[],
  today: GameDate,
): XResult {
  // Round 17: a permit's page in Forms is also its specimen: the heading tied to it asks "is this the Hall's?"
  if (cond.attr === 'permit-page' && entry.attr === 'paper') {
    if (entry.doc && PERMIT_DOC[cond.value as PermitForm] !== entry.doc.type)
      return {
        result: 'wrong',
        text: '',
        hint: `That is the ${cond.label}'s page: lay the same kind of permit beside it.`,
      };
    return specimenCheck(c, entry, rs);
  }
  const permit =
    cond.doc ?? desk.find((d) => d.type === PERMIT_DOC[cond.value as PermitForm] && !d.reference);
  const t = permit ? docType(content, permit) : undefined;
  if (!permit || !t?.condition)
    return { result: 'wrong', text: '', hint: `There is no ${cond.label} on the desk to check.` };
  const id = desk.find(
    (d) =>
      d.type === 'id_booklet' &&
      !d.reference &&
      (!permit.roles.subject || d.roles.subject === permit.roles.subject),
  );
  switch (t.condition.check) {
    case 'from-district':
    case 'own-district': {
      const key = t.condition.check === 'from-district' ? 'from' : 'district';
      const label = key === 'from' ? 'FROM' : 'DISTRICT';
      if (entry.attr !== 'district')
        return {
          result: 'wrong',
          text: '',
          hint: `This condition is about the permit's ${label} and the booklet's District. Thread one of those.`,
        };
      const shown = permit.values[key] ?? '';
      // Either end: the booklet's District, or the permit's own entry (then the booklet on the desk is the other).
      const own = entry.doc === permit ? (id?.values.district ?? null) : entry.value;
      if (own === null)
        return { result: 'wrong', text: '', hint: 'No booklet on the desk to check it against.' };
      if (difference('district', shown, own) === 'same')
        return { result: 'consistent', text: `${label} ${shown} is the district on the booklet.` };
      if (boundaryExplained(shown, own, id?.values.address ?? ''))
        return {
          result: 'explained',
          text: `${shown} and ${own}: the booklet is from before the redraw of 380. The same street.`,
        };
      return finding(c, rs, `The permit's ${label} is ${shown}; the booklet says ${own}.`, 'permit');
    }
    case 'min-age': {
      if (entry.attr !== 'birth')
        return {
          result: 'wrong',
          text: '',
          hint: 'This condition is about age: thread it to a date of birth.',
        };
      const min = limitsOn(content, c).workMin;
      const a = underAge(entry.value, today, min);
      if (!a) return { result: 'wrong', text: '', hint: 'That date can’t be read.' };
      if (a.under)
        return finding(c, rs, `Born ${entry.value}: ${a.age} years old today. Under ${min}.`, 'underage');
      return { result: 'consistent', text: `Born ${entry.value}: ${a.age} years old today. Of age.` };
    }
    case 'breed': {
      // Round 17: the Dog Licence's breed against the Board's list (printed on its page in Forms).
      if (entry.attr !== 'breed' || entry.doc !== permit)
        return {
          result: 'wrong',
          text: '',
          hint: "This condition is about the dog's breed: thread it to BREED.",
        };
      if (bannedBreed(entry.value))
        return finding(
          c,
          rs,
          `A ${entry.value} is on the Board's list of dangerous dogs. No licence.`,
          'dog-banned',
        );
      return { result: 'consistent', text: `A ${entry.value}: not on the Board's list.` };
    }
    case 'visit-length': {
      if (entry.doc !== permit || (entry.attr !== 'visitFrom' && entry.attr !== 'expiry'))
        return {
          result: 'wrong',
          text: '',
          hint: 'This condition is about how long the visit runs: thread it to the card’s FROM or UNTIL.',
        };
      return visitCheck(content, permit, rs, c);
    }
  }
  return { result: 'wrong', text: '' };
}

/** The district a paper gives for the person an entry is about (the booklet's own "District"). */
function districtOnPaper(content: Content, r: Resolved): string | null {
  if (!r.doc) return null;
  const f = docType(content, r.doc)?.fields.find(
    (x) => x.attr === 'district' && (!r.person || r.doc?.roles[x.role] === r.person),
  );
  return f ? (r.doc.values[f.key] ?? null) : null;
}

/** Where the person an entry is about is from, by any paper on the desk. */
function districtOnDesk(content: Content, desk: Doc[], r: Resolved): string | null {
  const own = districtOnPaper(content, r);
  if (own) return own;
  for (const d of desk) {
    const f = docType(content, d)?.fields.find(
      (x) => x.attr === 'district' && (!r.person || d.roles[x.role] === r.person),
    );
    if (f && d.values[f.key]) return d.values[f.key] as string;
  }
  return null;
}

function handbookCheck(
  content: Content,
  c: Case,
  desk: Doc[],
  page: Resolved,
  entry: Resolved,
  rs: Resolved[],
  today: GameDate,
): XResult {
  const v = entry.value.trim();
  const isPermit = (d?: Doc) => !!d && d.type.startsWith('permit_');
  const key = entry.ref.slice(entry.ref.indexOf('.') + 1);
  // Round 14 (docs/ROUND14.md): void if altered, VOID in violet ink, a permit outlasting its booklet, a closed district.
  if (page.attr === 'handbook-altered') {
    const d = entry.doc;
    if (!d || key.startsWith('_'))
      return {
        result: 'wrong',
        text: '',
        hint: 'This page is about a figure on a paper: tie it to an entry.',
      };
    if (!d.lit?.includes('lamp'))
      return {
        result: 'wrong',
        text: '',
        hint: 'Hold the paper under the lamp first. This page is about what its raking light shows.',
      };
    const under = d.overwritten?.[key];
    if (under)
      return finding(
        c,
        rs,
        `${entry.label}: "${entry.value}" is written over "${under}". Void if altered.`,
        'altered',
      );
    return { result: 'consistent', text: `${entry.label}: one figure, laid once. Nothing written over.` };
  }
  if (page.attr === 'handbook-void') {
    const d = entry.doc;
    if (!isPermit(d) || key !== '_form')
      return {
        result: 'wrong',
        text: '',
        hint: 'This page is about a whole permit: tie it to the permit itself (its heading).',
      };
    if (!d!.lit?.includes('uv'))
      return {
        result: 'wrong',
        text: '',
        hint: 'Look at the permit under the violet bulb first. VOID is stamped in ink only that light shows.',
      };
    if (d!.voided)
      return finding(c, rs, `${entry.label}: VOID across it in violet ink. Its office cancelled it.`, 'void');
    return {
      result: 'consistent',
      text: `${entry.label}: nothing under the violet light but the Registry's watermark.`,
    };
  }
  if (page.attr === 'handbook-outlast') {
    if (entry.attr !== 'expiry' || !isPermit(entry.doc))
      return { result: 'wrong', text: '', hint: "This page is about a permit's VALID UNTIL." };
    const book = desk.find((d) => d.type === 'id_booklet' && !d.reference);
    if (!book)
      return { result: 'wrong', text: '', hint: 'There is no booklet on the desk to measure it by.' };
    const pe = parseOfficial(v),
      be = parseOfficial(book.values.expiry ?? '');
    if (!pe || !be) return { result: 'wrong', text: '', hint: 'That date can’t be read.' };
    if (compareDates(be, today) < 0)
      return {
        result: 'wrong',
        text: '',
        hint: "The booklet's own date has passed: the booklet is checked against the calendar, not this page.",
      };
    if (compareDates(pe, be) > 0)
      return finding(
        c,
        rs,
        `${entry.label}: ${v}, after the booklet's ${book.values.expiry}. No permit runs past its booklet.`,
        'outlasts',
      );
    return {
      result: 'consistent',
      text: `${entry.label}: ${v}, within the booklet's ${book.values.expiry}.`,
    };
  }
  if (page.attr === 'handbook-deed') {
    const d = entry.doc;
    const deed = d?.type === 'deed' ? d : desk.find((x) => x.type === 'deed' && !x.reference);
    if (!deed || (d?.type !== 'deed' && d?.type !== 'permit_property'))
      return {
        result: 'wrong',
        text: '',
        hint: 'This page is about a deed: tie it to the seller, the witness or the date.',
      };
    if (entry.attr === 'seller') {
      if (!deed.checked?.includes('seller'))
        return { result: 'wrong', text: '', hint: 'Look the seller up at the terminal first, by name.' };
      if (deed.sellerStatus === 'unknown')
        return finding(
          c,
          rs,
          `${v}: the Ledger has nobody of that name. Nobody of that name can sell a house.`,
          'deed-unknown',
        );
      if (deed.sellerStatus === 'elsewhere')
        return finding(
          c,
          rs,
          `${v}: the Ledger has them living at another address. Not the owner of ${deed.values.propertyAddress}.`,
          'deed-not-owner',
        );
      return { result: 'consistent', text: `${v}: the registered owner of ${deed.values.propertyAddress}.` };
    }
    if (entry.attr === 'witness') {
      if (!v.replace(/[-—–\s]/g, ''))
        return finding(
          c,
          rs,
          'Witnessed by nobody. A deed nobody witnessed is not a deed.',
          'deed-unwitnessed',
        );
      return { result: 'consistent', text: `Witnessed by ${v}.` };
    }
    if (entry.attr === 'deedDate') {
      const dd = parseOfficial(v);
      if (!dd) return { result: 'wrong', text: '', hint: 'That date can’t be read.' };
      if (compareDates(dd, today) > 0)
        return finding(
          c,
          rs,
          `Dated ${v}: after today. A deed cannot be signed in the future.`,
          'deed-postdated',
        );
      return { result: 'consistent', text: `Dated ${v}: before today.` };
    }
    return { result: 'wrong', text: '', hint: 'Tie it to the deed’s seller, its witness, or its date.' };
  }
  // Round 17 (D-086): the permit against the Hall's specimen (its heading, colour, emblem, type).
  if (page.attr === 'handbook-forgery') return specimenCheck(c, entry, rs);
  // Round 17 (D-088): the loupe's microprint along the band; the reagent's drop on an entry.
  if (page.attr === 'handbook-microprint') {
    const d = entry.doc;
    if (!d || !d.type.startsWith('permit_') || key !== '_form')
      return {
        result: 'wrong',
        text: '',
        hint: 'This page is about a whole permit: tie it to the permit itself (its heading).',
      };
    if (!d.lit?.includes('loupe'))
      return {
        result: 'wrong',
        text: '',
        hint: 'Hold the loupe over the permit first. The microprint is too small for the eye.',
      };
    if (d.forgery?.kind === 'microprint')
      return finding(
        c,
        rs,
        `${entry.label}: under the loupe the band's line is not HALL OF RECORDS · ANSELBURY. Not the Hall's press.`,
        'forged',
      );
    return {
      result: 'consistent',
      text: `${entry.label}: under the loupe, HALL OF RECORDS · ANSELBURY, over and over.`,
    };
  }
  if (page.attr === 'handbook-ink') {
    const d = entry.doc;
    if (!d || !d.type.startsWith('permit_') || key.startsWith('_'))
      return {
        result: 'wrong',
        text: '',
        hint: 'This page is about the ink of an entry: tie it to the entry you put the reagent on.',
      };
    if (!d.tested?.includes(key))
      return { result: 'wrong', text: '', hint: 'Put a drop of reagent on that entry first.' };
    if (d.forgery?.kind === 'ink' && d.forgery.field === key)
      return finding(
        c,
        rs,
        `${entry.label}: the reagent bleeds brown. Washed out and written again.`,
        'forged',
      );
    return { result: 'consistent', text: `${entry.label}: the reagent turns it blue-black. The Hall's ink.` };
  }
  if (page.attr === 'handbook-closed') {
    if (!PLACE_ATTRS.has(entry.attr) || !v)
      return {
        result: 'wrong',
        text: '',
        hint: 'The notice is about where a permit takes the bearer: TO, or VISITING.',
      };
    const rule = content.ruleById.get(page.ref.slice(5));
    const closed = (rule?.closedTo ?? []).map((id) => content.districtById.get(id)?.name.toLowerCase() ?? id);
    if (entry.attr !== 'newDistrict')
      return { result: 'consistent', text: 'The notice closes the way in, not the way out.' };
    if (closed.includes(v.toLowerCase()))
      return finding(
        c,
        rs,
        `${entry.label}: ${v}. Closed by the notice: no permit into ${v} is recorded while it stands.`,
        'quarantine',
      );
    return { result: 'consistent', text: `${v} is not under the notice.` };
  }
  if (page.attr === 'handbook-map') {
    if (!PLACE_ATTRS.has(entry.attr) || !v)
      return {
        result: 'wrong',
        text: '',
        hint: 'The map answers for places: a district, a district of birth, a new district.',
      };
    if (onMap(content, v)) return { result: 'consistent', text: `${v} is on the map of Anselbury.` };
    return finding(c, rs, `${entry.label}: "${v}" is on no map of Anselbury.`, 'unknown-place');
  }
  if (page.attr === 'handbook-prefix') {
    if (entry.attr !== 'ledgerNo' || !v)
      return { result: 'wrong', text: '', hint: 'The prefix table answers for Ledger numbers.' };
    const p = prefixOf(v);
    const issuer = p ? districtOfPrefix(content, p) : null;
    if (!p || !issuer)
      return finding(
        c,
        rs,
        `${entry.label}: no district on the map issues numbers beginning "${p ?? v.slice(0, 2)}".`,
        'identity',
      );
    const district = districtOnPaper(content, entry);
    if (!district)
      return {
        result: 'wrong',
        text: '',
        hint: `${p} is ${issuer}. This paper names no district to check it against.`,
      };
    if (district.trim().toLowerCase() === issuer.toLowerCase())
      return { result: 'consistent', text: `${p} is ${issuer}, as the paper says.` };
    if (prefixExplained(p, district))
      return {
        result: 'explained',
        text: `${p} is Ostrel; the paper says ${district}. Numbers issued before the redraw of 380 keep OS.`,
      };
    return finding(
      c,
      rs,
      `${entry.label} "${v}" begins ${p}, which is ${issuer}; the paper says ${district}.`,
      'clerical',
    );
  }
  // A sanction.
  const rule = content.ruleById.get(page.ref.slice(5));
  if (!rule?.bar) return { result: 'wrong', text: '' };
  if (entry.attr !== 'birth')
    return { result: 'wrong', text: '', hint: 'A sanction is checked against a date of birth.' };
  const formName = content.docTypeById.get(FORM_DOC[rule.bar.form] ?? '')?.title ?? `Form ${rule.bar.form}`;
  if (rule.bar.form !== c.form)
    return { result: 'consistent', text: `${rule.title} is about ${formName}; this request is not.` };
  const born = parseOfficial(v);
  if (!born) return { result: 'wrong', text: '', hint: 'That date can’t be read.' };
  const district = districtOnDesk(content, desk, entry);
  if (barApplies(content, rule, c.form, born, district))
    return finding(
      c,
      rs,
      `Born ${v}${district ? `, of ${district}` : ''}: barred by ${rule.title} (${barWho(content, rule)}).`,
      'barred',
    );
  return { result: 'consistent', text: `Not barred by ${rule.title} (${barWho(content, rule)}).` };
}

/**
 * Round 18 (docs/ROUND18.md §3, D-093): a notice tied to a permit. Is the bearer one it is about? Then: is the paper
 * it demands on the desk (handed over at ASK); or this permit is for the tray; or the bearer is to be looked up.
 */
function noticeCheck(content: Content, c: Case, desk: Doc[], page: Resolved, entry: Resolved, rs: Resolved[]): XResult {
  const rule = content.ruleById.get(page.value);
  if (!rule || !entry.doc?.type.startsWith('permit_')) return { result: 'wrong', text: '', hint: 'This notice is about a permit: tie it to the permit itself.' };
  const name = districtOnDesk(content, desk, entry);
  const id = content.districts.find((d) => d.name.toLowerCase() === (name ?? '').trim().toLowerCase())?.id;
  const m = rule.demand ?? rule.tray ?? rule.lookup;
  if (!m || !reaches(m, id, c.form)) return { result: 'consistent', text: `${rule.title}: about ${rule.who ?? 'others'}. Not this bearer.` };
  if (rule.demand) {
    const title = content.docTypeById.get(rule.demand.paper)?.title ?? 'paper';
    if (desk.some((d) => d.type === rule.demand?.paper && !d.held)) return { result: 'consistent', text: `${rule.title}: the ${title} is on the desk. Read it.` };
    return finding(c, rs, `${rule.title}: no ${title} has been shown. ASK for it; none to show: CONTESTED.`, 'demand-missing');
  }
  if (rule.tray) return { result: 'consistent', text: `${rule.title}: not ours to decide. Oske's tray.` };
  return { result: 'consistent', text: `${rule.title}: look the bearer up at the terminal before anything is recorded.` };
}

function finding(c: Case, rs: Resolved[], text: string, kind: IssueKind): XResult {
  const refs = rs.flatMap(canonicalRefs);
  const relevant = c.issues.some(
    (i: Issue) =>
      i.refs.some((r) => refs.includes(r)) &&
      (i.kind === kind || i.severity !== 'clerical' || kind === 'clerical'),
  );
  const f: Finding = { id: `fd${++findingSeq}`, caseId: c.id, refs, text, kind, relevant };
  return { result: 'finding', text, finding: f };
}
