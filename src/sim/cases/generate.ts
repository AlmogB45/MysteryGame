/**
 * Procedural case generation. Builds clean documents from the Ledger, injects 0–1 errors chosen to
 * produce a target verdict, then analyzes the result and keeps it only if the analysis agrees.
 */
import { reaches } from '../rules/rules';
import { Rng } from '../rng/rng';
import {
  addDays,
  compareDates,
  diffDays,
  formatOfficial,
  parseOfficial,
  type GameDate,
} from '../calendar/calendar';
import type { Citizen, LedgerRecord, Population } from '../population/types';
import type { Content } from '../../content/loader';
import {
  analyzeCase,
  districtName,
  FORM_DOC,
  BOUNDARY_380,
  requestDoc,
  type AnalysisContext,
} from './analyze';
import { birthCert, docId, idBooklet, portraitFor, remembranceFile, signatureOf } from './docs';
import { farDate, misspell, nudgeDate, transposeDigits } from './compare';
import {
  CAREFUL_FORGERIES,
  CRUDE_FORGERIES,
  type Case,
  type CaseEffects,
  type Doc,
  type FormCode,
  type Petitioner,
  type Stamp,
} from './types';
import type { Personality, Vignette } from '../../content/schemas';
import { TUNING } from '../tuning';
import { render, type TemplateContext } from '../../content/template';
import { STAGED } from '../population/generate';
import { onMap, withPrefix } from './handbook';
import {
  ageOn,
  BANNED_BREEDS,
  isPermitForm,
  LAWFUL_BREEDS,
  PERMIT_DOC,
  PERMIT_FROM_DAY,
  PERMIT_FORMS,
  type PermitForm,
} from './permits';

/** Towns a forger or a careless clerk writes that are on no map of Anselbury (some of them nearly are). */
// Round 17: names that sound like Anselbury and are on no map of it (a booklet from nowhere is the common case now).
const UNMAPPED_PLACES = [
  'Marrowby',
  'Hollin Cross',
  'Pellam',
  'Stour End',
  'Brackwater',
  'Saltmere Reach',
  'Ostrelford',
  'Kessmoor Vale',
  'Fennick Fen',
  'Westmoor',
  'Corrowby',
  'Saltmarsh',
  'Upper Fennick',
  'Kessford',
  'Varrowdale',
  'Hallowmere',
  'Northgate',
  'Lower Varrow',
  'Gullhaven',
];

/** A real district's name misspelt so that, as written, it is on no map (Round 17: "Corow", "Fenick"). */
function misspellPlace(rng: Rng, content: Content, name: string): string | null {
  for (let k = 0; k < 12; k++) {
    const t = misspell(rng, name);
    if (t !== name && !onMap(content, t)) return t;
  }
  return null;
}

/** A printed heading with one letter wrong: a forger's careful copy (RESIDENSE PERMIT). */
function misspellHeader(rng: Rng, header: string): string {
  const words = header.split(' ');
  const i = words.reduce((best, w, k) => (w.length > (words[best] ?? '').length ? k : best), 0);
  const w = words[i] ?? header;
  const title = w.charAt(0) + w.slice(1).toLowerCase();
  let t = misspell(rng, title);
  for (let k = 0; k < 6 && t.toLowerCase() === title.toLowerCase(); k++) t = misspell(rng, title);
  words[i] = t.toUpperCase();
  return words.join(' ');
}

/** An address copied with one letter dropped from the street's name (12 Pale Stret). */
function misspellAddress(rng: Rng, address: string): string {
  const m = /^(\S+\s+)(.+)$/.exec(address);
  const head = m ? m[1]! : '';
  const street = m ? m[2]! : address;
  if (street.length < 4) return address;
  const i = rng.int(1, street.length - 2);
  if (street[i] === ' ') return address;
  return head + street.slice(0, i) + street.slice(i + 1);
}

export interface GenOptions {
  form?: FormCode;
  outcome?: Stamp;
  error?: string;
  district?: string;
  subjectId?: string;
  petitioner?: boolean;
  /** People already at the window today: nobody comes twice with different papers. */
  avoid?: ReadonlySet<string>;
  /** Entries forced onto a permit (a vignette's employer, host or place). */
  values?: Record<string, string>;
  /** Who comes: age in whole years today, and sex. */
  age?: [number, number];
  sex?: 'f' | 'm';
}

const FORM_WEIGHTS_BY_ACT: Record<number, [FormCode, number][]> = {
  1: [
    ['L-12', 34],
    ['R-3', 26],
    ['D-1', 16],
    ['P-4', 8],
    ['M-7', 10],
    ['Q-9', 6],
  ],
  2: [
    ['L-12', 26],
    ['R-3', 24],
    ['D-1', 18],
    ['P-4', 8],
    ['M-7', 10],
    ['Q-9', 14],
  ],
  3: [
    ['L-12', 24],
    ['R-3', 26],
    ['D-1', 18],
    ['P-4', 8],
    ['M-7', 10],
    ['Q-9', 14],
  ],
  4: [
    ['L-12', 22],
    ['R-3', 24],
    ['D-1', 18],
    ['P-4', 10],
    ['M-7', 10],
    ['Q-9', 16],
  ],
  5: [
    ['L-12', 24],
    ['R-3', 26],
    ['D-1', 18],
    ['P-4', 10],
    ['M-7', 10],
    ['Q-9', 12],
  ],
};

const OUTCOME_WEIGHTS: [Stamp, number][] = [
  ['APPROVE', 34],
  ['AMEND', 26],
  ['REJECT', 32],
  ['REFER', 8],
];

/** Error kinds available per form and outcome. */
const ERRORS: Record<string, Record<string, string[]>> = {
  AMEND: {
    'L-12': ['recordedAs-slip', 'id-ledgerNo', 'form-ledgerNo', 'prefix-slip'],
    'R-3': ['form-name', 'form-ledgerNo', 'id-birth', 'address-slip', 'prefix-slip'],
    'D-1': ['form-name', 'form-ledgerNo', 'informant-ledgerNo'],
    'P-4': ['form-name', 'form-ledgerNo', 'prefix-slip'],
    'M-7': ['form-nameA', 'form-ledgerNoB'],
    'Q-9': [],
  },
  REJECT: {
    'L-12': [
      'expired-id',
      'old-revision',
      'missing-cert',
      'cert-mismatch',
      'unsealed-cert',
      'id-other-person',
      'photo-other',
      'forged-seal',
      'unknown-place',
    ],
    'R-3': [
      'expired-id',
      'old-revision',
      'missing-id',
      'permit-missing',
      'permit-wrong',
      'permit-expired',
      'id-other-person',
      'address-wrong',
      'photo-other',
      'forged-seal',
      'unknown-place',
      'barred',
    ],
    'D-1': [
      'unsealed-cert',
      'missing-cert',
      'already-dead',
      'cert-date',
      'old-revision',
      'expired-id',
      'photo-other',
      'forged-seal',
    ],
    'P-4': ['expired-id', 'missing-card', 'id-other-person', 'photo-other', 'unknown-place', 'barred'],
    'M-7': ['underage', 'banns-date', 'old-revision', 'unsealed-banns'],
    'Q-9': [],
    'RR-1': ['near-miss'],
  },
  REFER: {
    'P-4': ['ledger-dead'],
    'Q-9': ['qclass'],
  },
  SEAL: {
    'Q-9': ['qclass'],
  },
};

/** Errors that only appear once the clerk has been told about them. */
const ERROR_FROM_DAY: Record<string, number> = {
  'photo-other': 3,
  'forged-seal': 9,
  'permit-expired': 5,
  'prefix-slip': 2,
  'unknown-place': 2,
};

/**
 * Round 7 (docs/DESK_REDESIGN.md §13): everyday business is an Identity Booklet and one Permit. Faults
 * common to every permit, and each permit's own (its printed condition). The booklet is the authority on
 * who the bearer is, so a disagreement between the two is always the permit's fault.
 */
const PERMIT_WEIGHTS: [PermitForm, number][] = [
  ['RP', 30],
  ['WP', 26],
  ['VP', 24],
  ['PP', 20],
  ['DR', 14],
  ['DL', 13],
];
const PERMIT_OUTCOMES: [Stamp, number][] = [
  ['APPROVE', 32],
  ['AMEND', 22],
  ['REJECT', 38],
  ['REFER', 8],
];
const PERMIT_COMMON: Record<'AMEND' | 'REJECT' | 'REFER', string[]> = {
  AMEND: [
    'permit-name',
    'permit-ledgerNo',
    'permit-birth',
    'permit-prefix',
    'deed-seller-typo',
    'deed-address-typo',
  ],
  REJECT: [
    'expired-id',
    'permit-expired',
    'permit-other-person',
    'photo-other',
    'unsealed-permit',
    'forged-seal',
    'unknown-place',
    'missing-id',
    'altered',
    'outlasts',
    'void',
    'place-typo',
    'forged-crude',
    'forged-careful',
    'forged-invisible',
    'photo-missing',
    'photo-lookalike',
    'photo-resealed',
    'demand-missing',
    'demand-expired',
    'demand-other',
    'borrowed-number',
  ],
  REFER: ['qclass-id', 'notice-tray'],
};
/** Each permit's own condition broken (picked about half the time a permit is refused, so its rule matters). */
const PERMIT_OWN: Record<PermitForm, string[]> = {
  RP: ['res-from', 'barred', 'quarantine'],
  WP: ['underage', 'barred'],
  VP: ['visit-long', 'quarantine'],
  PP: ['prov-district', 'barred', 'census-count'],
  DR: ['deed-unknown', 'deed-not-owner', 'deed-unwitnessed', 'deed-postdated'],
  DL: ['dog-banned'],
};
/** One new kind of fault at a time: none of these before its day. */
const PERMIT_ERROR_FROM_DAY: Record<string, number> = {
  'permit-ledgerNo': 2,
  'permit-birth': 2,
  'permit-prefix': 6,
  'permit-other-person': 2,
  'photo-other': 3,
  // Round 18 (D-092): a photograph torn out (once the Photographs page is in force), a lookalike's face, one put back.
  'photo-missing': 3,
  'photo-lookalike': 7,
  'photo-resealed': 10,
  'unsealed-permit': 4,
  'missing-id': 4,
  'forged-seal': 9,
  // Round 17 (D-086): booklets from districts on no map from the second day; a district misspelt from the third;
  // forgeries a child could spot from the second day, careful ones from the fifth; slips in a deed's copy.
  'unknown-place': 2,
  'place-typo': 3,
  'forged-crude': 2,
  'forged-careful': 5,
  // Round 17 (D-088): forgeries no eye can see, once the instrument that shows them is on the desk.
  'forged-invisible': 9,
  'deed-seller-typo': 10,
  'deed-address-typo': 10,
  barred: 6,
  // Round 13: a visit to someone the Ledger has closed (the host looked up at the terminal).
  'host-dead': 16,
  // Round 14 (docs/ROUND14.md): a figure written over (the lamp, from day 3), a permit outlasting its booklet,
  // VOID in violet ink (the UV bulb, day 16), the Varrow quarantine (its notice, days 18–23).
  altered: 4,
  outlasts: 8,
  void: 17,
  quarantine: 8,
  // Round 16: property sales (Law 7), from the day the deeds come.
  'deed-unknown': 10,
  'deed-not-owner': 10,
  'deed-unwitnessed': 10,
  'deed-postdated': 10,
};
/** Round 17: what people call their dogs. */
const DOG_NAMES = [
  'Biscuit',
  'Captain',
  'Mrs Pockets',
  'Nelson',
  'Toby',
  'Sausage',
  'Duke',
  'Patch',
  'The Bishop',
  'Rags',
  'Lady Margaret',
  'Bones',
  'Scamp',
  'Napoleon',
  'Pickle',
  'Rover',
];

/**
 * Round 18 (D-093): the faults a notice of the day makes (drawn four times as often while it stands), and which kind
 * of notice makes each.
 */
const NOTICE_FAULTS: Record<string, 'demand' | 'lookup' | 'tray' | 'closed' | 'bar'> = {
  'demand-missing': 'demand',
  'demand-expired': 'demand',
  'demand-other': 'demand',
  'borrowed-number': 'lookup',
  'notice-tray': 'tray',
  quarantine: 'closed',
  barred: 'bar',
};
/** How often a fault is drawn from its pool, against 1 for the rest (Round 17, D-086). */
const ERROR_WEIGHT: Record<string, number> = {
  'photo-other': 3,
  'photo-missing': 2.5,
  'photo-lookalike': 3,
  'photo-resealed': 2.5,
  'unknown-place': 4,
  'place-typo': 3.5,
  'forged-crude': 3.5,
  'forged-careful': 4,
  'forged-invisible': 3,
  'deed-seller-typo': 2,
  'deed-address-typo': 2,
};
const TRADES: [string, string][] = [
  ['Pit hand', 'Kessmoor Colliery'],
  ['Docker', 'Saltmere Docks'],
  ['Mill hand', 'Corrow Mills'],
  ['Porter', 'Hallow Junction Station'],
  ['Laundress', 'Varrow Steam Laundry'],
  ['Fish gutter', 'Saltmere Fish Market'],
  ['Junior clerk', 'Corrow Ministry of Provision'],
  ['Brickmaker', 'Ostrel Brickfield'],
  ['Shop boy', 'Fennick Co-operative'],
  ['Slate dresser', 'Kessmoor Slate Co.'],
  ['Seamstress', 'Varrow Mantle Works'],
  ['Lamp boy', 'Ostrel Gasworks'],
];

/**
 * The permit a request turns into when an event or arc asks for more of a form at the window: the old
 * forms map onto the business they stood for; a kind not yet seen (its Handbook page comes later) is a
 * Residence Permit instead.
 */
export function permitForLegacy(form: FormCode | undefined, rng: Rng, day: number): PermitForm | undefined {
  if (!form) return undefined;
  const want: PermitForm = isPermitForm(form)
    ? form
    : form === 'R-3'
      ? 'RP'
      : form === 'P-4'
        ? 'PP'
        : form === 'M-7' || form === 'D-1'
          ? 'VP'
          : rng.pick([...PERMIT_FORMS]);
  return day >= PERMIT_FROM_DAY[want] ? want : 'RP';
}

/** Transactional access to the Ledger's error overlay, so discarded attempts leave no trace. */
export interface LedgerErrorSink {
  mark(): number;
  rollback(mark: number): void;
  error(citizenId: string, field: string, to: string): void;
}

/** Two portraits a player can tell apart on a booklet photo (skin index = head % 6, pale to dark). */
export function clearlyDifferent(
  a: { head: number; hair: number; hairTint?: number },
  b: { head: number; hair: number; hairTint?: number },
): boolean {
  const skinGap = Math.abs((a.head % 6) - (b.head % 6));
  const ch = (c: number | undefined, sh: number) => ((c ?? 0) >> sh) & 0xff;
  const tintGap = [16, 8, 0].reduce((sum, sh) => sum + Math.abs(ch(a.hairTint, sh) - ch(b.hairTint, sh)), 0);
  return skinGap >= 3 || (a.hair !== b.hair && tintGap > 100);
}

export class CaseGenerator {
  constructor(
    private content: Content,
    private pop: Population,
    private ctx: () => AnalysisContext,
    private sink: LedgerErrorSink,
    private templateCtx: () => TemplateContext,
  ) {}

  private registerLedgerError(citizenId: string, field: string, to: string): void {
    this.sink.error(citizenId, field, to);
  }

  private adults(
    rng: Rng,
    district: string | undefined,
    today: GameDate,
    pred: (c: Citizen, r: LedgerRecord) => boolean = () => true,
  ): Citizen {
    const ctx = this.ctx();
    for (let tries = 0; tries < 400; tries++) {
      const c = rng.pick(this.pop.citizens);
      if (c.story || c.truth !== 'alive' || this.avoid?.has(c.id)) continue;
      if (district && c.district !== district) continue;
      if (today.y - c.birth.y < 18) continue;
      const r = ctx.civic(c.id);
      if (!r || r.status !== 'alive') continue;
      if (!pred(c, r)) continue;
      return c;
    }
    throw new Error('No suitable citizen found');
  }

  /** Someone a sanction in force bars from this form (born in its years, of its district). */
  private barred(rng: Rng, form: FormCode, today: GameDate): Citizen {
    const bars = this.ctx().rules.filter((r) => r.bar?.form === form);
    if (!bars.length) throw new Error(`No sanction on ${form}`);
    const bar = rng.pick(bars).bar as NonNullable<(typeof bars)[number]['bar']>;
    return this.adults(
      rng,
      bar.district,
      today,
      (_c, r) => r.birth.y >= bar.born[0] && r.birth.y <= bar.born[1],
    );
  }

  private avoid: ReadonlySet<string> | undefined;

  generate(rng: Rng, day: number, act: number, opts: GenOptions = {}): Case {
    this.avoid = opts.avoid;
    try {
      return this.generateInner(rng, day, act, opts);
    } finally {
      this.avoid = undefined;
    }
  }

  private generateInner(rng: Rng, day: number, act: number, opts: GenOptions = {}): Case {
    // Everyday business is an Identity Booklet and one Permit (Round 7); the old request forms are the
    // story's, built only when a story case asks for one by name.
    if (!opts.form || isPermitForm(opts.form)) return this.generatePermit(rng, day, opts);
    for (let attempt = 0; attempt < 30; attempt++) {
      const form =
        opts.form ??
        (rng.weighted(FORM_WEIGHTS_BY_ACT[act] ?? FORM_WEIGHTS_BY_ACT[1]!, ([, w]) => w)[0] as FormCode);
      let outcome = opts.outcome ?? (rng.weighted(OUTCOME_WEIGHTS, ([, w]) => w)[0] as Stamp);
      if (form === 'Q-9')
        outcome = this.ctx().params.seal.has('qclass')
          ? 'SEAL'
          : this.ctx().params.refer.has('qclass')
            ? 'REFER'
            : outcome;
      const rules = this.ctx().rules;
      // The Handbook's faults only once the Handbook has the page that shows them.
      const shown = (e: string) =>
        e === 'census-count'
          ? this.censusDay(day)
          : e === 'barred'
            ? rules.some((r) => r.bar?.form === form)
            : e === 'unknown-place'
              ? rules.some((r) => r.check === 'map')
              : e === 'prefix-slip'
                ? rules.some((r) => r.check === 'prefix')
                : true;
      const errs = (outcome === 'APPROVE' ? [] : (ERRORS[outcome]?.[form] ?? [])).filter(
        (e) => (day >= (ERROR_FROM_DAY[e] ?? 0) && shown(e)) || opts.error === e,
      );
      if (outcome !== 'APPROVE' && !errs.length) continue;
      const error = opts.error ?? (errs.length ? rng.pick(errs) : null);
      const mark = this.sink.mark();
      try {
        const c = this.build(rng, day, form, outcome, error, opts);
        if (!c) {
          this.sink.rollback(mark);
          continue;
        }
        const a = analyzeCase(c, this.ctx(), { handbook: true });
        if (a.expected[0] !== outcome) {
          this.sink.rollback(mark);
          continue;
        }
        c.expected = a.expected;
        c.issues = a.issues;
        c.tags = a.tags;
        if (c.petitioner) {
          c.petitioner.ask = [this.askLine(rng, a.issues[0]?.kind ?? 'default', c.petitioner.name)];
          // Bad papers sometimes come with crowns folded inside.
          const p = this.personality(c.petitioner.personality);
          if (p && a.expected.includes('REJECT') && !a.expected.includes('APPROVE') && rng.chance(p.bribe)) {
            const n = rng.int(...TUNING.rewards.bribe);
            c.petitioner.bribe = n;
            const lines = this.content.coinLines.bribe;
            if (lines.length)
              c.petitioner.bribeLine = render(rng.pick(lines), {
                ...this.templateCtx(),
                vars: { ...this.templateCtx().vars, n, name: c.petitioner.name },
              });
          }
        }
        return c;
      } catch {
        this.sink.rollback(mark);
        continue;
      }
    }
    // Fallback: a plain approve case.
    const c = this.build(rng, day, 'R-3', 'APPROVE', null, {}) as Case;
    const a = analyzeCase(c, this.ctx(), { handbook: true });
    return { ...c, expected: a.expected, issues: a.issues, tags: a.tags };
  }

  private build(
    rng: Rng,
    day: number,
    form: FormCode,
    outcome: Stamp,
    error: string | null,
    opts: GenOptions,
  ): Case | null {
    const ctx = this.ctx();
    const today = ctx.today;
    const id = `p${day}-${rng.int(1000, 999999)}`;
    const docs: Doc[] = [];
    const people: Record<string, string> = {};
    const rev = (f: string) => ctx.params.revision[f] ?? 1;
    const formDoc = (
      values: Record<string, string>,
      roles: Record<string, string>,
      sigName: string,
    ): Doc => ({
      id: docId('f'),
      type: FORM_DOC[form] as string,
      roles,
      values: { ...values, date: formatOfficial(today), signature: signatureOf(sigName) },
      revision: rev(form),
      stamps: [],
    });
    let subject: Citizen;
    let vars: Record<string, string> = {};

    switch (form) {
      case 'L-12': {
        subject = opts.subjectId
          ? (this.pop.byId.get(opts.subjectId) as Citizen)
          : this.adults(rng, opts.district, today);
        const rec = ctx.civic(subject.id) as LedgerRecord;
        people.subject = subject.id;
        // The Ledger carries a slip; the certificate shows the truth. We register the slip in the Ledger.
        const attr = rng.chance(0.6) ? 'name' : 'birth';
        const truthName = `${rec.given} ${rec.surname}`;
        const truthBirth = formatOfficial(rec.birth);
        const slip = attr === 'name' ? misspell(rng, truthName) : formatOfficial(nudgeDate(rng, rec.birth));
        if (attr === 'name') {
          const [g, ...s] = slip.split(' ');
          if (g !== rec.given) this.registerLedgerError(subject.id, 'given', g as string);
          if (s.join(' ') !== rec.surname) this.registerLedgerError(subject.id, 'surname', s.join(' '));
        } else this.registerLedgerError(subject.id, 'birth', slip);
        const correct = attr === 'name' ? truthName : truthBirth;
        const idDoc = idBooklet({ ...(ctx.civic(subject.id) as LedgerRecord) }, subject, today, rng);
        docs.push(
          formDoc(
            {
              name: truthName,
              ledgerNo: rec.ledgerNo,
              birth: attr === 'birth' ? truthBirth : formatOfficial(rec.birth),
              field: attr === 'name' ? 'Name' : 'Date of birth',
              recordedAs: slip,
              correctValue: correct,
              reason: rng.pick(
                attr === 'name'
                  ? [
                      'Misspelt at registration',
                      'Copied wrong by the district office',
                      'Error since the 380 re-issue',
                      'Wrong on every paper since school',
                    ]
                  : [
                      'Wrong date at registration',
                      'Copied wrong by the district office',
                      'Error since the 380 re-issue',
                      'Day written in the wrong box',
                    ],
              ),
            },
            { subject: subject.id },
            truthName,
          ),
          idDoc,
          birthCert(
            {
              ...rec,
              given: truthName.split(' ')[0] as string,
              surname: truthName.split(' ').slice(1).join(' '),
              birth: rec.birth,
            },
            subject,
            this.pop,
          ),
        );
        vars = { field: attr === 'name' ? 'name' : 'date of birth' };
        break;
      }
      case 'R-3': {
        subject = opts.subjectId
          ? (this.pop.byId.get(opts.subjectId) as Citizen)
          : error === 'barred'
            ? this.barred(rng, form, today)
            : this.adults(rng, opts.district, today);
        const rec = ctx.civic(subject.id) as LedgerRecord;
        people.subject = subject.id;
        const permitDistricts = [...ctx.params.permitDistricts];
        const wantPermit =
          error === 'permit-missing' ||
          error === 'permit-wrong' ||
          error === 'permit-expired' ||
          (outcome !== 'REJECT' && rng.chance(0.25) && permitDistricts.length > 0);
        const listed = this.content.districts
          .filter((d) => d.listed && d.id !== subject.district)
          .map((d) => d.id);
        const dest =
          wantPermit && permitDistricts.length
            ? rng.pick(
                permitDistricts.filter((d) => d !== subject.district).length
                  ? permitDistricts.filter((d) => d !== subject.district)
                  : permitDistricts,
              )
            : rng.pick(listed.filter((d) => !permitDistricts.includes(d)));
        const dd = this.content.districtById.get(dest);
        const newAddress = `${rng.int(1, 120)} ${rng.pick(dd?.streets ?? ['High Street'])}`;
        docs.push(
          formDoc(
            {
              name: `${rec.given} ${rec.surname}`,
              ledgerNo: rec.ledgerNo,
              birth: formatOfficial(rec.birth),
              address: rec.address,
              newAddress,
              newDistrict: districtName(dest),
            },
            { subject: subject.id },
            `${rec.given} ${rec.surname}`,
          ),
        );
        docs.push(idBooklet(rec, subject, today, rng));
        if (permitDistricts.includes(dest) && error !== 'permit-missing') {
          docs.push({
            id: docId('pm'),
            type: 'permit',
            roles: { subject: subject.id },
            values: {
              name: `${rec.given} ${rec.surname}`,
              ledgerNo: rec.ledgerNo,
              district: districtName(
                error === 'permit-wrong' ? rng.pick(listed.filter((d) => d !== dest)) : dest,
              ),
              expiry: formatOfficial(
                error === 'permit-expired'
                  ? addDays(today, -rng.int(2, 300))
                  : addDays(today, rng.int(60, 700)),
              ),
            },
            sealed: true,
            stamps: [],
          });
        }
        vars = { newDistrict: districtName(dest) };
        break;
      }
      case 'D-1': {
        // The informant is a living adult relative; the deceased is someone alive in the Ledger who has just died.
        let informant: Citizen | null = null;
        let deceased: Citizen | null = null;
        for (let k = 0; k < 200 && !deceased; k++) {
          const cand = this.adults(rng, opts.district, today, (c) => c.childIds.length > 0 || !!c.spouseId);
          const rels = [...cand.childIds, cand.spouseId ?? '', ...cand.parentIds]
            .map((x) => this.pop.byId.get(x))
            .filter((x): x is Citizen => !!x && !x.story && !this.avoid?.has(x.id));
          const target =
            error === 'already-dead'
              ? rels.find((r) => ctx.civic(r.id)?.status === 'dead' && r.truth === 'dead')
              : rels.find(
                  (r) =>
                    ctx.civic(r.id)?.status === 'alive' && r.truth === 'alive' && today.y - r.birth.y >= 30,
                );
          if (target) {
            informant = cand;
            deceased = target;
          }
        }
        if (!informant || !deceased) return null;
        subject = deceased;
        people.deceased = deceased.id;
        people.informant = informant.id;
        const drec = ctx.civic(deceased.id) as LedgerRecord;
        const irec = ctx.civic(informant.id) as LedgerRecord;
        const relation =
          informant.spouseId === deceased.id
            ? informant.sex === 'f'
              ? 'Wife'
              : 'Husband'
            : informant.childIds.includes(deceased.id)
              ? informant.sex === 'f'
                ? 'Mother'
                : 'Father'
              : informant.sex === 'f'
                ? 'Daughter'
                : 'Son';
        const deathDate =
          drec.status === 'dead' && drec.deathDate ? drec.deathDate : addDays(today, -rng.int(2, 20));
        const place = rng.pick(['At home', 'Infirmary', `${districtName(deceased.district)} Hospital`]);
        docs.push(
          formDoc(
            {
              name: `${drec.given} ${drec.surname}`,
              ledgerNo: drec.ledgerNo,
              birth: formatOfficial(drec.birth),
              deathDate: formatOfficial(deathDate),
              deathPlace: place,
              informant: `${irec.given} ${irec.surname}`,
              informantNo: irec.ledgerNo,
              relation,
            },
            { deceased: deceased.id, informant: informant.id },
            `${irec.given} ${irec.surname}`,
          ),
        );
        if (error !== 'missing-cert')
          docs.push({
            id: docId('dc'),
            type: 'death_cert',
            roles: { deceased: deceased.id },
            values: {
              name: `${drec.given} ${drec.surname}`,
              birth: formatOfficial(drec.birth),
              deathDate: formatOfficial(error === 'cert-date' ? farDate(rng, deathDate) : deathDate),
              cause: rng.pick([
                'Pneumonia',
                'Heart failure',
                'Chest complaint',
                'Old age',
                'Stroke',
                'Pit-cough',
              ]),
              physician: `Dr. ${rng.pick(this.content.populationNames.common)}`,
              issued: formatOfficial(addDays(deathDate, 1)),
            },
            sealed: error !== 'unsealed-cert',
            stamps: [],
          });
        docs.push(idBooklet(irec, informant, today, rng));
        // The deceased's booklet is surrendered, and the undertaker's slip comes with it.
        const dbook = idBooklet(drec, deceased, today, rng);
        dbook.title = 'Identity Booklet (of the deceased)';
        docs.push(dbook);
        docs.push({
          id: docId('us'),
          type: 'undertaker_slip',
          roles: { deceased: deceased.id },
          values: {
            name: `${drec.given} ${drec.surname}`,
            deathDate: formatOfficial(deathDate),
            firm: `${rng.pick(['Pallister', 'Gaunt', 'Ashby', 'Merrow'])} & Sons, ${districtName(deceased.district)}`,
          },
          stamps: [],
        });
        // The form's Relation is the informant's to the deceased ("Mother": she is the deceased's mother);
        // the petitioner speaks of the deceased, so the other way round ("My son, …").
        const theirs =
          informant.spouseId === deceased.id
            ? deceased.sex === 'f'
              ? 'wife'
              : 'husband'
            : informant.childIds.includes(deceased.id)
              ? deceased.sex === 'f'
                ? 'daughter'
                : 'son'
              : deceased.sex === 'f'
                ? 'mother'
                : 'father';
        vars = { relation: theirs, deceased: `${drec.given} ${drec.surname}` };
        // The petitioner is the informant.
        subject = informant;
        break;
      }
      case 'P-4': {
        subject = opts.subjectId
          ? (this.pop.byId.get(opts.subjectId) as Citizen)
          : error === 'barred'
            ? this.barred(rng, form, today)
            : this.adults(rng, opts.district, today);
        people.subject = subject.id;
        if (error === 'ledger-dead') {
          // A paper death: the Ledger has this living person recorded dead.
          this.registerLedgerError(subject.id, 'status', 'dead');
          this.registerLedgerError(
            subject.id,
            'deathDate',
            formatOfficial(addDays(today, -rng.int(40, 900))),
          );
          this.registerLedgerError(
            subject.id,
            'deathCause',
            rng.pick(['Pneumonia', 'Influenza', 'Not stated']),
          );
        }
        const rec = ctx.civic(subject.id) as LedgerRecord;
        docs.push(
          formDoc(
            {
              name: `${rec.given} ${rec.surname}`,
              ledgerNo: rec.ledgerNo,
              birth: formatOfficial(rec.birth),
              cardNo: `PC-${rng.int(100000, 999999)}`,
              reason:
                error === 'ledger-dead'
                  ? 'Cancelled — holder deceased'
                  : rng.pick(['Cancelled in error', 'Lapsed while in hospital', 'Lost in the post']),
            },
            { subject: subject.id },
            `${rec.given} ${rec.surname}`,
          ),
        );
        docs.push(idBooklet(rec, subject, today, rng));
        if (error !== 'missing-card') {
          const f = docs[0] as Doc;
          docs.push({
            id: docId('pc'),
            type: 'provision_card',
            roles: { subject: subject.id },
            values: {
              name: `${rec.given} ${rec.surname}`,
              cardNo: f.values.cardNo as string,
              district: districtName(rec.district),
              status: 'CANCELLED',
            },
            stamps: [],
          });
        }
        break;
      }
      case 'Q-9': {
        // An Ostrel inquirer asking after a relative lost in the Quieting.
        let inq: Citizen | null = null;
        let lost: Citizen | null = null;
        for (let k = 0; k < 300 && !lost; k++) {
          const cand = this.adults(rng, 'ostrel', today);
          const rels = [...cand.childIds, cand.spouseId ?? '', ...cand.parentIds]
            .map((x) => this.pop.byId.get(x))
            .filter((x): x is Citizen => !!x && !x.story);
          const target = rels.find((r) => ctx.civic(r.id)?.qclass);
          if (target) {
            inq = cand;
            lost = target;
          }
        }
        if (!inq || !lost) return null;
        subject = inq;
        people.inquirer = inq.id;
        people.lost = lost.id;
        const irec = ctx.civic(inq.id) as LedgerRecord;
        const lrec = ctx.civic(lost.id) as LedgerRecord;
        // "Relation to the lost" is the inquirer's (a mother asking after her daughter writes "Mother", as the
        // authored files do); what she says aloud names the lost one ("My daughter").
        const lostIs = inq.childIds.includes(lost.id)
          ? lost.sex === 'f'
            ? 'Daughter'
            : 'Son'
          : inq.spouseId === lost.id
            ? lost.sex === 'f'
              ? 'Wife'
              : 'Husband'
            : lost.sex === 'f'
              ? 'Mother'
              : 'Father';
        const relation = inq.childIds.includes(lost.id)
          ? inq.sex === 'f'
            ? 'Mother'
            : 'Father'
          : inq.spouseId === lost.id
            ? inq.sex === 'f'
              ? 'Wife'
              : 'Husband'
            : inq.sex === 'f'
              ? 'Daughter'
              : 'Son';
        const request = rng.pick([
          'Place of burial',
          'A Remembrance certificate',
          'Circumstances of death',
          'Any effects returned',
        ]);
        docs.push(
          formDoc(
            {
              name: `${irec.given} ${irec.surname}`,
              ledgerNo: irec.ledgerNo,
              relation,
              lostName: `${lrec.given} ${lrec.surname}`,
              lostDate: lrec.deathDate ? formatOfficial(lrec.deathDate) : '',
              request,
            },
            { inquirer: inq.id, lost: lost.id },
            `${irec.given} ${irec.surname}`,
          ),
        );
        docs.push(idBooklet(irec, inq, today, rng));
        docs.push(
          remembranceFile(
            lrec,
            lrec.deathDate?.y === 380 && lrec.deathDate.m === 1
              ? `the winter ground, row ${rng.int(1, 40)}-${rng.int(1, 90)}`
              : `Ostrel Cemetery, row ${rng.int(1, 60)}`,
          ),
        );
        vars = { lost: `${lrec.given} ${lrec.surname}`, relation: lostIs.toLowerCase(), request };
        void STAGED;
        break;
      }
      case 'M-7': {
        // Unmarried in the population and in the Ledger as played (a marriage recorded at this desk counts).
        const wed = (id: string) => !!ctx.civic(id)?.notes.some((n) => n.startsWith('Married to'));
        const a = this.adults(
          rng,
          opts.district,
          today,
          (c) => !c.spouseId && !wed(c.id) && today.y - c.birth.y < 40,
        );
        let bCit: Citizen | null = null;
        for (let k = 0; k < 200 && !bCit; k++) {
          const cand = rng.pick(this.pop.citizens);
          const r = ctx.civic(cand.id);
          if (
            !cand.story &&
            !this.avoid?.has(cand.id) &&
            cand.id !== a.id &&
            cand.sex !== a.sex &&
            !cand.spouseId &&
            !wed(cand.id) &&
            r?.status === 'alive' &&
            cand.truth === 'alive'
          ) {
            const age = today.y - cand.birth.y;
            if (error === 'underage' ? age >= 15 && age <= 16 : age >= 19 && age < 45) bCit = cand;
          }
        }
        if (!bCit) return null;
        subject = a;
        people.partyA = a.id;
        people.partyB = bCit.id;
        const ra = ctx.civic(a.id) as LedgerRecord;
        const rb = ctx.civic(bCit.id) as LedgerRecord;
        const ceremony = addDays(today, rng.int(3, 20));
        docs.push(
          formDoc(
            {
              nameA: `${ra.given} ${ra.surname}`,
              ledgerNoA: ra.ledgerNo,
              birthA: formatOfficial(ra.birth),
              nameB: `${rb.given} ${rb.surname}`,
              ledgerNoB: rb.ledgerNo,
              birthB: formatOfficial(rb.birth),
              ceremony: formatOfficial(ceremony),
            },
            { partyA: a.id, partyB: bCit.id },
            `${ra.given} ${ra.surname}`,
          ),
        );
        docs.push({
          id: docId('bn'),
          type: 'banns',
          roles: { partyA: a.id, partyB: bCit.id },
          values: {
            nameA: `${ra.given} ${ra.surname}`,
            nameB: `${rb.given} ${rb.surname}`,
            ceremony: formatOfficial(error === 'banns-date' ? addDays(ceremony, rng.int(7, 30)) : ceremony),
          },
          sealed: error !== 'unsealed-banns',
          stamps: [],
        });
        // Both parties bring their booklets, and the notice that was posted at the church door.
        docs.push(idBooklet(ra, a, today, rng), idBooklet(rb, bCit, today, rng));
        docs.push({
          id: docId('mn'),
          type: 'marriage_notice',
          roles: { partyA: a.id, partyB: bCit.id },
          values: {
            nameA: `${ra.given} ${ra.surname}`,
            nameB: `${rb.given} ${rb.surname}`,
            ceremony: formatOfficial(ceremony),
          },
          stamps: [],
        });
        // The one waiting outside is the other party ("She's waiting outside" was said of grooms too).
        vars = { partnerIs: bCit.sex === 'f' ? "She's" : "He's", partner: rb.given };
        break;
      }
      case 'RR-1': {
        // A selected person: dead in the civic Ledger, alive in the Heron Register.
        const pool = this.pop.citizens.filter((x) => x.selection && !x.story);
        const who = rng.pick(pool);
        const civ = ctx.civic(who.id);
        const her = this.pop.recordsByCitizen.get(who.id)?.find((r) => r.register === 'heron');
        if (!civ || !her) return null;
        let shown = her;
        if (outcome === 'REJECT') {
          // A near miss: someone else above with a similar birth year.
          const other = pool.find(
            (x) =>
              x.id !== who.id &&
              Math.abs(x.birth.y - who.birth.y) <= 2 &&
              x.sex === who.sex &&
              this.pop.recordsByCitizen.get(x.id)?.some((r) => r.register === 'heron'),
          );
          const oh = other
            ? this.pop.recordsByCitizen.get(other.id)?.find((r) => r.register === 'heron')
            : undefined;
          if (!oh) return null;
          shown = { ...oh, surname: her.surname };
        }
        subject = who;
        people.subject = who.id;
        const claimant =
          this.pop.byId.get(
            who.parentIds.find((p) => this.pop.byId.get(p)?.truth === 'alive') ?? who.spouseId ?? '',
          ) ?? null;
        docs.push({
          id: docId('rr'),
          type: 'form_rr1',
          roles: { subject: 'rr' },
          values: {
            name: `${civ.given} ${civ.surname}`,
            ledgerNo: civ.ledgerNo,
            birth: formatOfficial(civ.birth),
            given: civ.given,
            claimant: claimant ? `${claimant.given} ${claimant.surname}` : 'The Registry',
            date: formatOfficial(today),
            signature: claimant ? `${claimant.given[0]}. ${claimant.surname}` : 'for the Registry',
          },
          revision: 1,
          stamps: [],
        });
        docs.push({
          id: docId('hx'),
          type: 'heron_extract',
          roles: { subject: 'rr' },
          values: {
            name: `${shown.given} ${shown.surname}`,
            ledgerNo: shown.ledgerNo,
            birth: formatOfficial(shown.birth),
            given: shown.given,
            address: shown.address,
            below: `${shown.given} ${civ.surname}`,
            status: 'Living',
          },
          ink: 'verdigris',
          stamps: [],
        });
        vars = { lost: `${civ.given} ${civ.surname}` };
        break;
      }
      default:
        return null;
    }

    // ------------------------------------------------ inject the error
    const req = docs[0] as Doc;
    const idDoc = docs.find((d) => d.type === 'id_booklet');
    const cert = docs.find((d) => d.type === 'birth_cert' || d.type === 'death_cert');
    switch (error) {
      case null:
      case undefined:
        break;
      case 'recordedAs-slip':
        req.values.recordedAs = misspell(rng, req.values.recordedAs ?? '');
        break;
      case 'id-ledgerNo':
        if (idDoc) idDoc.values.ledgerNo = transposeDigits(rng, idDoc.values.ledgerNo ?? '');
        break;
      case 'form-ledgerNo':
        req.values.ledgerNo = transposeDigits(rng, req.values.ledgerNo ?? '');
        break;
      case 'informant-ledgerNo':
        req.values.informantNo = transposeDigits(rng, req.values.informantNo ?? '');
        break;
      case 'form-name':
        req.values.name = misspell(rng, req.values.name ?? '');
        break;
      case 'form-nameA':
        req.values.nameA = misspell(rng, req.values.nameA ?? '');
        break;
      case 'form-ledgerNoB':
        req.values.ledgerNoB = transposeDigits(rng, req.values.ledgerNoB ?? '');
        break;
      case 'id-birth':
        if (idDoc) {
          const b = (ctx.civic(idDoc.roles.subject as string) as LedgerRecord).birth;
          idDoc.values.birth = formatOfficial(nudgeDate(rng, b));
        }
        break;
      case 'address-slip':
        req.values.address = (req.values.address ?? '').replace(/^(\d+)/, (n) =>
          n.length > 1
            ? n.split('').reverse().join('') === n
              ? String(Number(n) + 1)
              : n.split('').reverse().join('')
            : String(Number(n) + 1),
        );
        break;
      case 'address-wrong':
        req.values.address = `${rng.int(1, 120)} ${rng.pick(this.content.districtById.get(subject.district)?.streets ?? ['High Street'])}`;
        break;
      case 'expired-id':
        if (idDoc) {
          // Past any grace in force (the flood), or it wouldn't be a fault at all.
          const grace =
            this.ctx().params.grace.find((g) => districtName(g.district) === idDoc.values.district)?.days ??
            0;
          idDoc.values.expiry = formatOfficial(addDays(today, -rng.int(3 + grace, 400 + grace)));
        }
        break;
      case 'old-revision':
        req.revision = Math.max(1, (req.revision ?? 2) - 1);
        if (req.revision === rev(form)) req.revision = rev(form) + 1;
        break;
      case 'missing-cert':
        docs.splice(
          docs.findIndex((d) => d.type === 'birth_cert' || d.type === 'death_cert'),
          1,
        );
        break;
      case 'missing-id':
        docs.splice(
          docs.findIndex((d) => d.type === 'id_booklet'),
          1,
        );
        break;
      case 'missing-card':
        break; // card never added
      case 'cert-mismatch':
        if (cert) cert.values.name = misspell(rng, misspell(rng, cert.values.name ?? '')) + 'e';
        break;
      case 'unsealed-cert':
        if (cert) cert.sealed = false;
        break;
      case 'photo-other':
        // Someone else's face in the booklet: same sex, roughly the same age, a different look.
        if (idDoc) {
          const own = idDoc.photo;
          for (let k = 0; k < 200; k++) {
            const o = rng.pick(this.pop.citizens);
            const holder = this.pop.byId.get(idDoc.roles.subject as string);
            if (
              !holder ||
              o.id === holder.id ||
              o.sex !== holder.sex ||
              Math.abs(o.birth.y - holder.birth.y) > 12
            )
              continue;
            const p = portraitFor(o, today);
            // Different at a glance on a half-size photograph, not in the set of the mouth: skin well apart,
            // or another hairstyle in a plainly different colour. (Two grey buns in one shade were "someone else".)
            if (own && !clearlyDifferent(p, own)) continue;
            idDoc.photo = { ...p, hair: p.hair, clothes: p.clothes };
            idDoc.photoOf = o.id;
            break;
          }
        }
        break;
      case 'prefix-slip':
        // The right digits under another district's letters (the Handbook's prefix table shows it).
        if (idDoc) {
          const own = this.content.districtById.get(subject.district)?.prefix;
          const others = this.content.districts
            .filter((d) => d.listed && d.prefix !== own)
            .map((d) => d.prefix);
          idDoc.values.ledgerNo = withPrefix(idDoc.values.ledgerNo ?? '', rng.pick(others));
        }
        break;
      case 'unknown-place': {
        // A town on no map: on the booklet, or on the certificate's district of birth.
        const onCert = form === 'L-12' && cert && rng.chance(0.5);
        const target = onCert ? cert : idDoc;
        if (target) target.values.district = rng.pick(UNMAPPED_PLACES);
        break;
      }
      case 'forged-seal': {
        const sealed = docs.find((d) => d.sealed === true && d.type !== 'id_booklet') ?? cert;
        if (sealed) sealed.sealForged = true;
        break;
      }
      case 'id-other-person':
        if (idDoc) {
          idDoc.values.birth = formatOfficial(
            farDate(rng, (ctx.civic(idDoc.roles.subject as string) as LedgerRecord).birth),
          );
          idDoc.values.ledgerNo = `${idDoc.values.ledgerNo?.slice(0, 3)}${rng.int(1000, 9999)}-${String(rng.int(0, 9999)).padStart(4, '0')}`;
        }
        break;
      default:
        break; // errors realised during construction (permit-*, already-dead, cert-date, underage, banns-date, unsealed-banns, ledger-dead, qclass)
    }

    // ------------------------------------------------ innocent mismatches (red herrings)
    const herrings = this.plantHerrings(rng, day, form, docs, subject, error);

    const petitioner = opts.petitioner === false ? null : this.petitioner(rng, subject, form, vars, today);
    return {
      id,
      day,
      form,
      subjectId: subject.id,
      people,
      docs,
      petitioner,
      expected: [],
      issues: [],
      tags: {},
      authored: null,
      tutorial: [],
      onStamp: {},
      ledgerKeys: Object.values(people).map((p) => `civic:${p}`),
      intent: { outcome, error },
      herrings,
    };
  }

  /** A permit case: pick the kind and the fault, build it, and keep it only if the analysis agrees. */
  private generatePermit(rng: Rng, day: number, opts: GenOptions): Case {
    const kinds = PERMIT_WEIGHTS.filter(([f]) => day >= PERMIT_FROM_DAY[f]);
    const free = !opts.district && !opts.subjectId && !opts.error && !opts.outcome && !opts.form && !opts.age && !opts.sex && !opts.values;
    for (let attempt = 0; attempt < 40; attempt++) {
      // Round 18 (D-093): while a notice is in force the hall fills with the people it is about. Now and then the
      // case is one of theirs: from its district, of its forms; and the tray's go to the tray.
      const focus = free ? this.noticeFocus(rng, day) : null;
      const form =
        (opts.form as PermitForm | undefined) ?? focus?.form ?? (rng.weighted(kinds, ([, w]) => w)[0] as PermitForm);
      let outcome = opts.outcome ?? (rng.weighted(PERMIT_OUTCOMES, ([, w]) => w)[0] as Stamp);
      // Day 1 is gentle: nobody is sent to the tray but the one Oske shows you.
      if (outcome === 'REFER' && day < 2 && !opts.outcome) outcome = 'REJECT';
      const rules = this.ctx().rules;
      const shown = (e: string) =>
        e === 'barred'
          ? rules.some((r) => r.bar?.form === form)
          : e === 'unknown-place'
            ? rules.some((r) => r.check === 'map')
            : e === 'permit-prefix'
              ? rules.some((r) => r.check === 'prefix')
              : e === 'host-dead'
                ? rules.some((r) => r.refer.includes('hostDead'))
                : e === 'altered'
                  ? rules.some((r) => r.check === 'altered')
                  : e === 'void'
                    ? rules.some((r) => r.check === 'void')
                    : e === 'outlasts'
                      ? rules.some((r) => r.check === 'outlast')
                      : e === 'quarantine'
                        ? rules.some((r) => r.check === 'closed')
                        : e.startsWith('deed-')
                          ? rules.some((r) => r.check === 'deed')
                          : e === 'place-typo'
                            ? rules.some((r) => r.check === 'map')
                            : e === 'dog-banned'
                              ? rules.some((r) => r.permit === 'DL')
                              : e === 'forged-invisible'
                                ? rules.some((r) => r.check === 'microprint' || r.check === 'ink')
                                : e.startsWith('forged-') && e !== 'forged-seal'
                                  ? rules.some((r) => r.check === 'forgery')
                                  : e.startsWith('photo-')
                                    ? rules.some((r) => r.id === 'core.photo')
                                    : NOTICE_FAULTS[e]
                                      ? !!this.noticeFor(e, form)
                                      : true;
      // A vignette says who comes (their age, their sex): no fault that would send someone else instead.
      const fits = (e: string) =>
        !(
          (e === 'underage' && opts.age && opts.age[0] >= this.ctx().params.workMin) ||
          (e === 'barred' && (opts.age || opts.sex)) ||
          ((e === 'res-from' || e === 'prov-district') && opts.values?.from) ||
          ((e === 'altered' || e === 'outlasts') && form === 'VP') ||
          (e === 'quarantine' && (opts.values?.to || opts.values?.visiting)) ||
          (e === 'altered' && opts.values?.expiry) ||
          (e.startsWith('deed-') && form !== 'DR') ||
          (e === 'place-typo' && (form === 'WP' || form === 'DR' || form === 'DL'))
        );
      const open = (e: string) =>
        (day >= (PERMIT_ERROR_FROM_DAY[e] ?? 0) && shown(e) && fits(e)) || opts.error === e;
      let error: string | null = opts.error ?? null;
      if (focus?.tray) {
        outcome = 'REFER';
        error = 'notice-tray';
      }
      // …and about half the time one of theirs is refused, it is for what the notice is about.
      if (focus && !error && rng.chance(TUNING.round18.noticeFault)) {
        const faults = focus.faults.filter(open);
        if (faults.length) {
          outcome = 'REJECT';
          error = rng.pick(faults);
        }
      }
      if (!error && outcome !== 'APPROVE') {
        // A permit's own way to go wrong: its condition broken (REJECT), or a visit to the closed (REFER, VP).
        const own =
          outcome === 'REJECT'
            ? PERMIT_OWN[form].filter(open)
            : outcome === 'REFER' && form === 'VP' && !opts.values?.host
              ? ['host-dead'].filter(open)
              : [];
        const common = (PERMIT_COMMON[outcome as 'AMEND' | 'REJECT' | 'REFER'] ?? []).filter(open);
        const pool = own.length && (rng.chance(0.5) || !common.length) ? own : common;
        if (!pool.length) continue;
        // Round 17: the faults that make the booklet's Map and the specimens matter come more often.
        // Round 18: and those a notice of the day is about, four times as often again.
        error = rng.weighted(pool, (e) => (ERROR_WEIGHT[e] ?? 1) * (NOTICE_FAULTS[e] ? 4 : 1));
      }
      const mark = this.sink.mark();
      try {
        const c = this.buildPermit(rng, day, form, outcome, error, focus?.district ? { ...opts, district: focus.district } : opts);
        if (!c) {
          this.sink.rollback(mark);
          continue;
        }
        const a = analyzeCase(c, this.ctx(), { handbook: true });
        // A Q booklet is recorded as it stands in the weeks the memo says so (SEAL reads as RECORD).
        // (A closed number is not a Q file: it stays the tray's while Q files are sealed.)
        const want =
          outcome === 'REFER' && error !== 'host-dead' && this.ctx().params.seal.has('qclass')
            ? 'SEAL'
            : outcome;
        if (a.expected[0] !== want) {
          this.sink.rollback(mark);
          continue;
        }
        c.expected = a.expected;
        c.issues = a.issues;
        c.tags = a.tags;
        if (c.petitioner) {
          // ASK hears why the papers are as they are, in the bearer's words, when there is a fault with a
          // reason to it (a closed number shows no mismatch to QUESTION: this is where its story is told).
          const why = error ? this.content.petitionerLines.motive[error] : undefined;
          c.petitioner.ask = [
            why?.length
              ? render(rng.pick(why), this.templateCtx())
              : this.askLine(rng, a.issues[0]?.kind ?? 'default', c.petitioner.name),
          ];
          // What they say going away, for a fault with a story to it (a closed number, a boy too young).
          if (error)
            for (const s of ['APPROVE', 'AMEND', 'REJECT', 'REFER'] as Stamp[]) {
              const lines = this.content.petitionerLines.afterFault[`${error} ${s}`];
              if (lines?.length) (c.petitioner.own ??= {})[s] = render(rng.pick(lines), this.templateCtx());
            }
          const p = this.personality(c.petitioner.personality);
          if (p && a.expected.includes('REJECT') && !a.expected.includes('APPROVE') && rng.chance(p.bribe)) {
            const n = rng.int(...TUNING.rewards.bribe);
            c.petitioner.bribe = n;
            const lines = this.content.coinLines.bribe;
            if (lines.length)
              c.petitioner.bribeLine = render(rng.pick(lines), {
                ...this.templateCtx(),
                vars: { ...this.templateCtx().vars, n, name: c.petitioner.name },
              });
          }
        }
        return c;
      } catch {
        this.sink.rollback(mark);
        continue;
      }
    }
    const c = this.buildPermit(rng, day, 'RP', 'APPROVE', null, {}) as Case;
    const a = analyzeCase(c, this.ctx(), { handbook: true });
    return { ...c, expected: a.expected, issues: a.issues, tags: a.tags };
  }

  /** Round 18: the notice in force that makes fault `e` on this form (its district, if it has one). */
  private noticeFor(e: string, form: string): { ruleId: string; district?: string } | null {
    const P = this.ctx().params;
    const kind = NOTICE_FAULTS[e];
    const fits = (m: { forms?: string[] }) => !m.forms || m.forms.includes(form);
    if (kind === 'demand') return P.demands.find(fits) ?? null;
    if (kind === 'lookup') return P.lookups.find(fits) ?? null;
    if (kind === 'tray') return P.trays.find(fits) ?? null;
    if (kind === 'closed') return this.ctx().rules.some((r) => r.check === 'closed') ? { ruleId: 'closed' } : null;
    if (kind === 'bar') return this.ctx().rules.some((r) => r.bar?.form === form) ? { ruleId: 'bar' } : null;
    return null;
  }

  /**
   * Round 18: about two cases in five, while a notice stands, are of the people it is about: its district, its kind
   * of permit; with the faults it makes to hand.
   */
  private noticeFocus(rng: Rng, day: number): { district?: string; form?: PermitForm; tray?: boolean; faults: string[] } | null {
    const P = this.ctx().params;
    const rules = this.ctx().rules;
    const ok = (f: string): f is PermitForm => (PERMIT_FORMS as readonly string[]).includes(f) && day >= PERMIT_FROM_DAY[f as PermitForm];
    const formOf = (forms?: string[]) => {
      const fs = (forms ?? []).filter(ok);
      return fs.length ? rng.pick(fs) : undefined;
    };
    const DEMAND = ['demand-missing', 'demand-expired', 'demand-other'];
    const pool: { district?: string; form?: PermitForm; tray?: boolean; faults: string[] }[] = [
      ...P.demands.map((d) => ({ district: d.district, form: formOf(d.forms), faults: DEMAND })),
      ...P.lookups.map((d) => ({ district: d.district, form: formOf(d.forms), faults: ['borrowed-number'] })),
      ...P.trays.map((d) => ({ district: d.district, form: formOf(d.forms), tray: true, faults: [] })),
      ...P.grace.map((g) => ({ district: g.district, faults: [] })),
      ...(rules.some((r) => r.check === 'closed') ? [{ form: formOf(['RP', 'VP']), faults: ['quarantine'] }] : []),
      ...rules.filter((r) => r.bar && ok(r.bar.form)).map((r) => ({ form: r.bar!.form as PermitForm, faults: ['barred'] })),
    ];
    if (!pool.length || !rng.chance(TUNING.round18.noticeFocus)) return null;
    return rng.pick(pool);
  }

  /** The census drive's days (Round 9): a Provision Permit comes with the enumerator's return. */
  censusDay(day: number): boolean {
    return !!this.content.days.get(day)?.mechanics.includes('census');
  }

  /** Anyone alive and well of an age (in whole years today), for the permits that take the young too. */
  private ofAge(
    rng: Rng,
    district: string | undefined,
    today: GameDate,
    min: number,
    max: number,
    pred: (c: Citizen, r: LedgerRecord) => boolean = () => true,
  ): Citizen {
    const ctx = this.ctx();
    for (let tries = 0; tries < 600; tries++) {
      const c = rng.pick(this.pop.citizens);
      if (c.story || c.truth !== 'alive' || this.avoid?.has(c.id)) continue;
      if (district && c.district !== district) continue;
      const r = ctx.civic(c.id);
      if (!r || r.status !== 'alive') continue;
      const age = ageOn(r.birth, today);
      if (age < min || age > max || !pred(c, r)) continue;
      return c;
    }
    throw new Error('No suitable citizen found');
  }

  private civicNameCache: Map<string, number> | null = null;
  /** How many people in the civic Ledger have each full name (Round 16: a deed's seller looked up by name). */
  private civicNameCounts(): Map<string, number> {
    if (!this.civicNameCache) {
      const m = new Map<string, number>();
      for (const r of this.pop.records)
        if (r.register === 'civic')
          m.set(`${r.given} ${r.surname}`, (m.get(`${r.given} ${r.surname}`) ?? 0) + 1);
      this.civicNameCache = m;
    }
    return this.civicNameCache;
  }

  private closedNamesCache: Set<string> | null = null;
  /** Full names the Ledger has closed (DECEASED, CLASS Q), as they would be written on a permit. */
  private closedNames(): Set<string> {
    if (!this.closedNamesCache) {
      const ctx = this.ctx();
      this.closedNamesCache = new Set(
        this.pop.records
          .filter((r) => r.register === 'civic')
          .map((r) => ctx.civic(r.citizenId) ?? r)
          .filter((r) => r.status === 'dead' && r.qclass)
          .map((r) => `${r.given} ${r.surname}`),
      );
    }
    return this.closedNamesCache;
  }

  /** A closed person nobody else in the Ledger shares a name with (so the look-up finds them, and only them). */
  private closedHost(rng: Rng): string | null {
    const count = new Map<string, number>();
    for (const r of this.pop.records)
      if (r.register === 'civic')
        count.set(`${r.given} ${r.surname}`, (count.get(`${r.given} ${r.surname}`) ?? 0) + 1);
    const story = new Set(
      [...this.pop.byId.values()].filter((c) => c.story).map((c) => `${c.given} ${c.surname}`),
    );
    const pool = [...this.closedNames()].filter((n) => count.get(n) === 1 && !story.has(n));
    return pool.length ? rng.pick(pool) : null;
  }

  private buildPermit(
    rng: Rng,
    day: number,
    form: PermitForm,
    outcome: Stamp,
    error: string | null,
    opts: GenOptions,
  ): Case | null {
    const ctx = this.ctx();
    const today = ctx.today;
    // Not within three weeks of the birthday that would change the answer: nobody is asked to split a day.
    const clearOfBirthday = (_c: Citizen, r: LedgerRecord) => {
      const gap = Math.abs(diffDays({ y: today.y, m: r.birth.m, d: Math.min(r.birth.d, 28) }, today));
      return gap > 21 && gap < 365 - 21;
    };
    let subject: Citizen;
    const sexOk = (c: Citizen) => !opts.sex || c.sex === opts.sex;
    if (opts.subjectId) subject = this.pop.byId.get(opts.subjectId) as Citizen;
    else if (error === 'barred') subject = this.barred(rng, form, today);
    // A closed number is always Ostrel's (it was Ostrel that was closed): the bearer is of Ostrel too, so the
    // letters agree and only the Ledger shows it.
    else if (opts.age)
      subject = this.ofAge(
        rng,
        opts.district,
        today,
        opts.age[0],
        opts.age[1],
        (c, r) => sexOk(c) && (form !== 'WP' || clearOfBirthday(c, r)),
      );
    else if (opts.sex) subject = this.adults(rng, opts.district, today, (c) => sexOk(c));
    // Round 18: the people a notice is about, for the fault it makes.
    else if (error && NOTICE_FAULTS[error] && ['demand', 'lookup', 'tray'].includes(NOTICE_FAULTS[error]!)) {
      const n = this.noticeFor(error, form);
      if (!n) return null;
      subject = form === 'WP' ? this.ofAge(rng, n.district ?? opts.district, today, Math.max(18, ctx.params.workMin), 60, clearOfBirthday) : this.adults(rng, n.district ?? opts.district, today);
    } else if (form === 'WP' && error === 'underage')
      subject = this.ofAge(rng, opts.district, today, 13, ctx.params.workMin - 1, clearOfBirthday);
    else if (form === 'WP' && rng.chance(0.3))
      subject = this.ofAge(rng, opts.district, today, ctx.params.workMin, 17, clearOfBirthday);
    // From day 8, now and then someone from the streets the boundary moved across (an innocent mismatch).
    else if (
      (form === 'RP' || form === 'PP') &&
      day >= 8 &&
      !opts.district &&
      !['res-from', 'prov-district', 'unknown-place', 'barred'].includes(error ?? '') &&
      rng.chance(0.1)
    )
      subject = this.adults(rng, 'ostrel', today, (c) => BOUNDARY_380.some((st) => c.street.includes(st)));
    else subject = this.adults(rng, opts.district, today);
    if (!subject) return null;
    // (A notice's fault only on someone the notice is about: a vignette's own bearer may be from elsewhere.)
    if (error && NOTICE_FAULTS[error] && ['demand', 'lookup', 'tray'].includes(NOTICE_FAULTS[error]!)) {
      const P = ctx.params;
      const list = NOTICE_FAULTS[error] === 'demand' ? P.demands : NOTICE_FAULTS[error] === 'lookup' ? P.lookups : P.trays;
      if (!list.some((m) => reaches(m, subject.district, form))) return null;
    }
    const rec = ctx.civic(subject.id) as LedgerRecord;
    const id = `p${day}-${rng.int(1000, 999999)}`;
    const people: Record<string, string> = { subject: subject.id };
    const idDoc = idBooklet(rec, subject, today, rng);
    // Class is printed only when it isn't General (Round 8: one less entry to read on every booklet; a Q stands out).
    if (error === 'qclass-id') idDoc.values.class = 'Q';
    // Districts a notice has closed (the Varrow quarantine): only a permit meant to be refused for it goes there.
    const closedTo = new Set(ctx.rules.filter((r) => r.check === 'closed').flatMap((r) => r.closedTo ?? []));
    if (error === 'quarantine' && (!closedTo.size || [...closedTo].includes(subject.district))) return null;
    const listed = this.content.districts.filter(
      (d) =>
        d.listed &&
        d.id !== subject.district &&
        (error === 'quarantine' ? closedTo.has(d.id) : !closedTo.has(d.id)),
    );
    const elsewhere = () => rng.pick(listed);
    const values: Record<string, string> = {
      name: `${rec.given} ${rec.surname}`,
      ledgerNo: rec.ledgerNo,
      birth: formatOfficial(rec.birth),
    };
    const validFor = () => formatOfficial(addDays(today, rng.int(45, 700)));
    let vars: Record<string, string> = {};
    let dealOwner: Citizen | null = null;
    switch (form) {
      case 'RP': {
        const dest = elsewhere();
        values.from = idDoc.values.district as string;
        values.to = dest.name;
        values.newAddress = `${rng.int(1, 120)} ${rng.pick(dest.streets ?? ['High Street'])}`;
        values.expiry = validFor();
        vars = { newDistrict: dest.name };
        break;
      }
      case 'WP': {
        const [trade, employer] = rng.pick(TRADES);
        values.trade = trade;
        values.employer = employer;
        values.expiry = validFor();
        vars = { trade: trade.toLowerCase(), employer };
        break;
      }
      case 'VP': {
        const dest = elsewhere();
        const start = addDays(today, rng.int(0, 4));
        // At most 14 days; sometimes exactly 14 (that is allowed: read the dates, don't guess).
        const vmax = ctx.params.visitMax;
        const days =
          error === 'visit-long'
            ? rng.int(vmax + 3, vmax + 24)
            : rng.chance(0.2)
              ? vmax
              : rng.int(3, vmax - 1);
        values.visiting = dest.name;
        // The host: somebody living (never, by chance, a name the Ledger has closed: that is a fault of its own),
        // or, for a visit to the closed, the one person of that name, DECEASED and CLASS Q (Round 13).
        if (error === 'host-dead') {
          const host = this.closedHost(rng);
          if (!host) return null;
          values.host = host;
        } else
          for (let k = 0; k < 20; k++) {
            values.host = `${rng.pick(rng.chance(0.5) ? this.content.populationNames.female : this.content.populationNames.male)} ${rng.pick(this.content.populationNames.common)}`;
            if (!this.closedNames().has(values.host)) break;
          }
        values.from = formatOfficial(start);
        values.expiry = formatOfficial(addDays(start, days - 1));
        vars = {
          newDistrict: dest.name,
          host: values.host,
          relation: rng.pick(['mother', 'sister', 'aunt', 'father', 'brother', 'daughter', 'grandmother']),
        };
        break;
      }
      case 'PP': {
        values.district = idDoc.values.district as string;
        values.household = String(rng.int(1, 7));
        values.expiry = validFor();
        break;
      }
      case 'DL': {
        // Round 17: a dog, in its owner's name and district. Breed from the lawful ones unless that is the fault.
        values.dogName = rng.pick(DOG_NAMES);
        values.breed = error === 'dog-banned' ? rng.pick(BANNED_BREEDS) : rng.pick(LAWFUL_BREEDS);
        values.district = idDoc.values.district as string;
        values.expiry = validFor();
        vars = { dogName: values.dogName, breed: values.breed };
        break;
      }
      case 'DR': {
        // A property sale (Round 16): the seller is the house's registered owner, unless that is the fault, and
        // the only person of that name in the Ledger, so a look-up finds them and nobody else.
        const names = this.civicNameCounts();
        dealOwner = this.adults(
          rng,
          undefined,
          today,
          (c, r) => c.id !== subject.id && names.get(`${r.given} ${r.surname}`) === 1 && !!r.address,
        );
        const orec = ctx.civic(dealOwner.id);
        values.propertyAddress = orec?.address ?? '';
        values.district = this.content.districtById.get(dealOwner.district)?.name ?? 'Ostrel';
        values.seller = `${orec?.given ?? dealOwner.given} ${orec?.surname ?? dealOwner.surname}`;
        values.expiry = validFor();
        vars = { seller: values.seller, street: values.propertyAddress };
        break;
      }
    }
    // A vignette's own entries (an employer, a host, a place), and the lines that speak of them.
    if (opts.values) {
      Object.assign(values, opts.values);
      vars = {
        ...vars,
        newDistrict: values.to ?? values.visiting ?? vars.newDistrict ?? '',
        host: values.host ?? vars.host ?? '',
        trade: (values.trade ?? vars.trade ?? '').toLowerCase(),
        employer: values.employer ?? vars.employer ?? '',
      };
    }
    const permit: Doc = {
      id: docId('pm'),
      type: PERMIT_DOC[form],
      roles: { subject: subject.id },
      values,
      sealed: true,
      stamps: [],
    };
    const docs: Doc[] = [permit, idDoc];
    // The deed the sale was made on (Round 16), after the booklet (a missing booklet takes the second place).
    const witnesses = ['A. Coombe', 'R. Pell', 'M. Ashby', 'T. Garland', 'E. Lusk', 'J. Pryor'];
    const deed: Doc | null =
      form === 'DR'
        ? {
            id: docId('dd'),
            type: 'deed',
            roles: { subject: subject.id },
            values: {
              seller: values.seller ?? '',
              name: values.name as string,
              propertyAddress: values.propertyAddress ?? '',
              district: values.district ?? '',
              price: `${rng.int(40, 400)} crowns`,
              deedDate: formatOfficial(addDays(today, -rng.int(2, 40))),
              witness: rng.pick(witnesses),
            },
            sealed: true,
            stamps: [],
            sellerStatus: 'owner',
          }
        : null;
    if (deed) docs.push(deed);
    // The census drive: the enumerator's return for the address, the household he counted there.
    if (form === 'PP' && this.censusDay(day)) {
      const n = Number(values.household ?? '1');
      const counted =
        error === 'census-count'
          ? String(Math.max(1, n - rng.int(1, Math.min(3, Math.max(1, n - 1)))))
          : String(n);
      if (error === 'census-count' && counted === String(n)) values.household = String(n + rng.int(1, 3));
      const enumerators = ['A. Pryor', 'D. Mabey', 'H. Lusk', 'R. Coates', 'J. Winn'];
      docs.push({
        id: docId('cn'),
        type: 'census_return',
        roles: { subject: subject.id },
        values: {
          name: values.name as string,
          address: rec.address,
          persons: counted,
          enumerator: rng.pick(enumerators),
          date: formatOfficial(addDays(today, -rng.int(1, Math.max(1, day - 20)))),
        },
        stamps: [],
      });
    }

    switch (error) {
      case null:
        break;
      case 'permit-name':
        values.name = misspell(rng, values.name as string);
        break;
      case 'permit-ledgerNo':
        values.ledgerNo = transposeDigits(rng, values.ledgerNo as string);
        break;
      case 'permit-birth':
        values.birth = formatOfficial(nudgeDate(rng, rec.birth));
        break;
      case 'permit-prefix': {
        const own = this.content.districtById.get(subject.district)?.prefix;
        const others = this.content.districts
          .filter((d) => d.listed && d.prefix !== own)
          .map((d) => d.prefix);
        values.ledgerNo = withPrefix(values.ledgerNo as string, rng.pick(others));
        break;
      }
      case 'permit-other-person':
        values.birth = formatOfficial(farDate(rng, rec.birth));
        values.ledgerNo = `${(values.ledgerNo as string).slice(0, 3)}${rng.int(1000, 9999)}-${String(rng.int(0, 9999)).padStart(4, '0')}`;
        break;
      case 'expired-id': {
        const grace =
          ctx.params.grace.find((g) => districtName(g.district) === idDoc.values.district)?.days ?? 0;
        idDoc.values.expiry = formatOfficial(addDays(today, -rng.int(3 + grace, 400 + grace)));
        break;
      }
      case 'permit-expired':
        if (form === 'VP') {
          const end = addDays(today, -rng.int(2, 40));
          values.from = formatOfficial(addDays(end, -rng.int(2, ctx.params.visitMax - 1)));
          values.expiry = formatOfficial(end);
        } else values.expiry = formatOfficial(addDays(today, -rng.int(2, 300)));
        break;
      case 'photo-other': {
        const own = idDoc.photo;
        for (let k = 0; k < 200; k++) {
          const o = rng.pick(this.pop.citizens);
          if (o.id === subject.id || o.sex !== subject.sex || Math.abs(o.birth.y - subject.birth.y) > 12)
            continue;
          const p = portraitFor(o, today);
          if (own && !clearlyDifferent(p, own)) continue;
          idDoc.photo = { ...p, hair: p.hair, clothes: p.clothes };
          idDoc.photoOf = o.id;
          break;
        }
        if (!idDoc.photoOf) return null;
        break;
      }
      case 'photo-missing':
        idDoc.photo = undefined;
        idDoc.photoState = 'missing';
        break;
      case 'photo-resealed':
        idDoc.photoState = 'resealed';
        break;
      case 'photo-lookalike': {
        // Round 18 (D-092): the same colouring and about the same age, but another face (hair, spectacles, a beard, the
        // set of the eyes): a careful look at the window shows it, a glance does not.
        const own = idDoc.photo;
        if (!own) return null;
        for (let k = 0; k < 300; k++) {
          const o = rng.pick(this.pop.citizens);
          if (o.id === subject.id || o.sex !== subject.sex || Math.abs(o.birth.y - subject.birth.y) > 8)
            continue;
          const p = portraitFor(o, today);
          if (p.head % 6 !== own.head % 6 || clearlyDifferent(p, own)) continue;
          const diffs = [
            p.hair !== own.hair,
            p.extra !== own.extra,
            p.eyes !== own.eyes,
            p.mouth !== own.mouth,
          ].filter(Boolean).length;
          if (diffs < 3 || (p.hair === own.hair && p.extra === own.extra)) continue;
          idDoc.photo = { ...p, hair: p.hair, clothes: p.clothes };
          idDoc.photoOf = o.id;
          break;
        }
        if (!idDoc.photoOf) return null;
        break;
      }
      case 'unsealed-permit':
        permit.sealed = false;
        break;
      case 'forged-seal':
        permit.sealForged = true;
        break;
      case 'unknown-place': {
        // A vignette that names its own unmapped place has put it on the permit already; one that names a
        // real place keeps it (the fault goes on the booklet instead).
        if (
          (opts.values?.to && !onMap(this.content, opts.values.to)) ||
          (opts.values?.visiting && !onMap(this.content, opts.values.visiting))
        )
          break;
        const place = rng.pick(UNMAPPED_PLACES.filter((p) => !onMap(this.content, p)));
        // Round 17: mostly the booklet itself, from a district that is on no map (its permit copies it).
        if (form === 'RP' && !opts.values?.to && rng.chance(0.25)) values.to = place;
        else if (form === 'VP' && !opts.values?.visiting && rng.chance(0.25)) values.visiting = place;
        else {
          idDoc.values.district = place;
          if (form === 'RP' && !opts.values?.from) values.from = place;
          if (form === 'PP' || form === 'DL') values.district = place;
        }
        break;
      }
      case 'place-typo': {
        // Round 17: a real district, misspelt ("Corow", "Fenick"): not on the Map as written; the booklet or the
        // Map gives the right spelling.
        const slips: string[] = [];
        if (form === 'RP')
          slips.push(...(opts.values?.from ? [] : ['from']), ...(opts.values?.to ? [] : ['to']));
        if (form === 'VP' && !opts.values?.visiting) slips.push('visiting');
        if (form === 'PP') slips.push('district');
        if (!slips.length) return null;
        const key = rng.pick(slips);
        const typo = misspellPlace(rng, this.content, values[key] ?? '');
        if (!typo) return null;
        values[key] = typo;
        break;
      }
      case 'forged-crude':
      case 'forged-careful': {
        // Round 17: the paper itself is false (crude: anyone can see it; careful: against the specimen).
        const kind = rng.pick(error === 'forged-crude' ? CRUDE_FORGERIES : CAREFUL_FORGERIES);
        const header = this.content.docTypeById.get(PERMIT_DOC[form])?.header ?? '';
        permit.forgery = {
          kind,
          ...(kind === 'header-typo'
            ? { header: misspellHeader(rng, header) }
            : kind === 'very-official'
              ? { header: `VERY OFFICIAL ${header}` }
              : {}),
        };
        break;
      }
      case 'forged-invisible': {
        // Round 17: a good forgery. The loupe's microprint, or (once Stores issue the reagent) an entry washed and rewritten.
        const pages = this.ctx().rules;
        const ink =
          pages.some((r) => r.check === 'ink') &&
          (!pages.some((r) => r.check === 'microprint') || rng.chance(0.5));
        if (ink)
          permit.forgery = {
            kind: 'ink',
            field: rng.pick(['name', 'expiry', 'birth'].filter((k) => values[k] !== undefined)),
          };
        else permit.forgery = { kind: 'microprint' };
        break;
      }
      case 'deed-seller-typo':
        // Round 17: the registration copies the deed, and copies the seller's name wrong.
        if (!deed) return null;
        values.seller = misspell(rng, values.seller ?? '');
        break;
      case 'deed-address-typo': {
        if (!deed) return null;
        const a = values.propertyAddress ?? '';
        const m = /^(\d+)(.*)$/.exec(a);
        // A house number one off, or a letter out in the street.
        values.propertyAddress =
          m && rng.chance(0.5)
            ? `${Number(m[1]) + rng.pick([-1, 1, 10])}${m[2]}`.replace(/^0/, '1')
            : misspellAddress(rng, a);
        if (values.propertyAddress === a) return null;
        break;
      }
      case 'missing-id':
        docs.splice(1, 1);
        break;
      case 'deed-unknown': {
        // A seller the Ledger has never heard of: a name from the Lamb and Flag.
        if (!deed) return null;
        const names = this.civicNameCounts();
        let n = '';
        for (let k = 0; k < 60 && (!n || names.has(n)); k++)
          n = `${rng.pick(rng.chance(0.5) ? this.content.populationNames.female : this.content.populationNames.male)} ${rng.pick(this.content.populationNames.common)}`;
        if (!n || names.has(n)) return null;
        values.seller = n;
        deed.values.seller = n;
        deed.sellerStatus = 'unknown';
        break;
      }
      case 'deed-not-owner': {
        // A real person, selling a house the Ledger has someone else living in.
        if (!deed || !dealOwner) return null;
        const owner = dealOwner;
        const other = this.adults(
          rng,
          undefined,
          today,
          (c, r) =>
            c.id !== subject.id &&
            c.id !== owner.id &&
            !!r.address &&
            r.address !== ctx.civic(owner.id)?.address,
        );
        const orec = ctx.civic(other.id);
        if (!orec?.address) return null;
        values.propertyAddress = orec.address;
        deed.values.propertyAddress = orec.address;
        values.district = this.content.districtById.get(other.district)?.name ?? values.district ?? '';
        deed.values.district = values.district as string;
        deed.sellerStatus = 'elsewhere';
        break;
      }
      case 'deed-unwitnessed':
        if (!deed) return null;
        deed.values.witness = '—';
        break;
      case 'deed-postdated':
        if (!deed) return null;
        deed.values.deedDate = formatOfficial(addDays(today, rng.int(2, 30)));
        break;
      case 'altered': {
        // Run out, and one figure of the year made a figure more: ink on ink, heavier, and under the lamp the old one shows.
        const was = addDays(today, -rng.int(4, 90));
        permit.overwritten = { expiry: formatOfficial(was) };
        values.expiry = formatOfficial({ ...was, y: was.y + 1 });
        break;
      }
      case 'outlasts': {
        const be = addDays(today, rng.int(12, 70));
        idDoc.values.expiry = formatOfficial(be);
        values.expiry = formatOfficial(addDays(be, rng.int(15, 200)));
        break;
      }
      case 'void':
        // Cancelled and reissued by its office; the bearer brought the old one. VOID in ink that only violet light shows.
        permit.voided = true;
        permit.uv = [
          ...(permit.uv ?? []),
          { text: 'VOID', x: 64, y: 40, size: 26, angle: -12 },
          {
            text: `REISSUED ${formatOfficial(addDays(today, -rng.int(3, 40)))}`,
            x: 74,
            y: 76,
            size: 7,
            angle: -12,
          },
        ];
        break;
      case 'res-from':
      case 'prov-district':
        values[form === 'RP' ? 'from' : 'district'] = elsewhere().name;
        break;
      default:
        break; // realised in the choice of subject or dates (underage, visit-long, barred, qclass-id)
    }

    // No permit runs past its booklet unless that is the fault (Round 14): a booklet in date outlives the permit.
    {
      const pe = parseOfficial(values.expiry ?? ''),
        be = parseOfficial(idDoc.values.expiry ?? '');
      if (error !== 'outlasts' && pe && be && compareDates(be, today) >= 0 && compareDates(pe, be) > 0)
        idDoc.values.expiry = formatOfficial(addDays(pe, rng.int(30, 900)));
    }
    const herrings: string[] = [];
    // The redraw of 380: the booklet (from before) says Ostrel; the permit (issued since) says Hallow Junction.
    const key = form === 'RP' ? 'from' : form === 'PP' ? 'district' : null;
    if (
      key &&
      values[key] === 'Ostrel' &&
      BOUNDARY_380.some((st) => subject.street.includes(st)) &&
      day >= 8 &&
      error !== 'res-from' &&
      error !== 'prov-district'
    ) {
      values[key] = 'Hallow Junction';
      herrings.push('boundary-380');
    }
    // Near misses that look wrong to a guess and are right to a count: sixteen is old enough, fourteen days is a visit.
    if (form === 'WP' && error !== 'underage' && ageOn(rec.birth, today) < 18) herrings.push('work-young');
    if (
      form === 'VP' &&
      error !== 'visit-long' &&
      error !== 'permit-expired' &&
      values.from &&
      values.expiry &&
      diffDays(parseOfficial(values.expiry) as GameDate, parseOfficial(values.from) as GameDate) + 1 ===
        ctx.params.visitMax
    )
      herrings.push('visit-fourteen');
    // The flood grace: a Saltmere booklet a few days out of date is fine while the rule stands.
    const grace = ctx.params.grace.find((g) => districtName(g.district) === idDoc.values.district);
    if (grace && error !== 'expired-id' && docs.includes(idDoc) && rng.chance(0.6)) {
      idDoc.values.expiry = formatOfficial(addDays(today, -rng.int(2, Math.max(2, grace.days - 2))));
      herrings.push('flood-grace');
    }
    // A Ledger number borrowed from someone else of the district, on the booklet and the permit alike (only a
    // look-up of the name shows it).
    if (error === 'borrowed-number') {
      const other = this.adults(rng, subject.district, today, (c2, r2) => c2.id !== subject.id && r2.ledgerNo.slice(0, 2) === rec.ledgerNo.slice(0, 2));
      const no = ctx.civic(other.id)?.ledgerNo;
      if (!no || no === rec.ledgerNo) return null;
      idDoc.values.ledgerNo = no;
      values.ledgerNo = no;
    }
    // Round 18 (D-093): a notice's demand. The bearer carries the paper (in a pocket until ASKed), unless that is
    // the fault; out of date, or someone else's, when that is.
    let demand: Case['demand'];
    const dm = ctx.params.demands.find((d) => reaches(d, subject.district, form));
    if (error?.startsWith('demand-') && !dm) return null;
    if (dm) {
      const has = error !== 'demand-missing';
      demand = { ruleId: dm.ruleId, paper: dm.paper, has, asked: false };
      if (has) {
        const pv: Record<string, string> = { name: `${rec.given} ${rec.surname}`, ledgerNo: idDoc.values.ledgerNo as string, expiry: formatOfficial(addDays(today, error === 'demand-expired' ? -rng.int(3, 90) : rng.int(20, 400))) };
        if (error === 'demand-other') {
          const kin = rng.pick(subject.sex === 'f' ? this.content.populationNames.female : this.content.populationNames.male);
          pv.name = `${kin === rec.given ? `${kin}a` : kin} ${rec.surname}`;
        }
        if (dm.paper === 'health_cert') Object.assign(pv, { officer: rng.pick(['Dr A. Venn', 'Dr H. Coyle', 'Dr M. Strand', 'Nurse E. Pole']), finding: rng.pick(['Free of fever', 'Fit; no sign of fever', 'Clean bill of health']) });
        if (dm.paper === 'engagement_letter') Object.assign(pv, { employer: values.employer ?? rng.pick(TRADES)[1], trade: values.trade ?? rng.pick(TRADES)[0] });
        if (dm.paper === 'lodging_cert') Object.assign(pv, { landlord: `${rng.pick(['Mrs', 'Mr'])} ${rng.pick(this.content.populationNames.common)}`, newAddress: values.newAddress ?? rec.address });
        docs.push({ id: docId('dm'), type: dm.paper, roles: { subject: subject.id }, values: pv, sealed: true, stamps: [], held: true });
      }
    }
    const petitioner = opts.petitioner === false ? null : this.petitioner(rng, subject, form, vars, today);
    return {
      id,
      day,
      form,
      subjectId: subject.id,
      people,
      docs,
      petitioner,
      expected: [],
      issues: [],
      tags: {},
      authored: null,
      tutorial: [],
      onStamp: {},
      ledgerKeys: [`civic:${subject.id}`],
      intent: { outcome, error },
      herrings,
      ...(demand ? { demand } : {}),
    };
  }

  /**
   * Mismatches that are not faults, each explained in the rulebook (docs/DESK_REDESIGN.md §7): a married
   * woman's maiden name on her birth certificate, a Fennick year-only birth, the 380 boundary, an old P-4,
   * a ration-era quarter-day on a Remembrance file. The analyzer knows them; the thread doesn't.
   */
  private plantHerrings(
    rng: Rng,
    day: number,
    form: FormCode,
    docs: Doc[],
    subject: Citizen,
    error: string | null,
  ): string[] {
    const out: string[] = [];
    const cert = docs.find((d) => d.type === 'birth_cert');
    const req = docs[0];
    if (cert && !['cert-mismatch', 'id-other-person'].includes(error ?? '')) {
      const field = req?.values.field ?? '';
      if (subject.maiden && subject.sex === 'f' && !field.toLowerCase().includes('name') && rng.chance(0.7)) {
        cert.values.name = `${(cert.values.name ?? '').split(' ')[0]} ${subject.maiden}`;
        out.push('married-name');
      } else if (
        subject.district === 'fennick' &&
        day >= 2 &&
        !field.toLowerCase().includes('birth') &&
        rng.chance(0.7)
      ) {
        cert.values.birth = `c. ${subject.birth.y}`;
        out.push('fennick-year');
      }
    }
    if (
      BOUNDARY_380.some((s) => subject.street.includes(s)) &&
      subject.district === 'ostrel' &&
      docs.some((d) => d.type === 'id_booklet')
    )
      out.push('boundary-380');
    if (form === 'P-4' && day >= 4 && req && rng.chance(0.45)) {
      req.revision = 2;
      out.push('old-p4');
    }
    // The flood grace: a Saltmere booklet a few days out of date is fine while the rule stands.
    const idDoc = docs.find((d) => d.type === 'id_booklet');
    const grace = idDoc
      ? this.ctx().params.grace.find((g) => districtName(g.district) === idDoc.values.district)
      : undefined;
    if (idDoc && grace && error !== 'expired-id' && rng.chance(0.6)) {
      idDoc.values.expiry = formatOfficial(
        addDays(this.ctx().today, -rng.int(2, Math.max(2, grace.days - 2))),
      );
      out.push('flood-grace');
    }
    if (form === 'Q-9' && day >= 9) {
      const file = docs.find((d) => d.type === 'remembrance_file');
      const m = /\.(I|II|III)\.380$/.exec(file?.values.deathDate ?? '');
      if (file && m && rng.chance(0.8)) {
        file.values.deathDate = '25.III.380';
        out.push('ration-quarter-day');
      }
    }
    return out;
  }

  /**
   * A vignette's person (content/dialogue/vignettes.yaml): their own words over generated papers, what
   * he thinks once it is decided, and what it leaves on the evening board. The ruling is remembered
   * (`vig:<id>`), and a series remembers who came (`vigwho:<series>`), so the same person comes back.
   */
  applyVignette(c: Case, v: Vignette, rng: Rng): void {
    const p = c.petitioner;
    const pv = requestDoc(c)?.values ?? {};
    const tctx = this.templateCtx();
    const who = this.pop.byId.get(c.subjectId);
    const vars: Record<string, string | number> = {
      ...tctx.vars,
      ...pv,
      name: p?.name ?? '',
      given: who?.given ?? '',
      surname: who?.surname ?? '',
      district: who ? districtName(who.district) : '',
      newDistrict: pv.to ?? pv.visiting ?? '',
      trade: (pv.trade ?? '').toLowerCase(),
    };
    const r = (t: string) => render(t, { ...tctx, vars });
    c.vignette = v.id;
    if (p) {
      if (v.greet) p.greet = r(v.greet);
      p.purpose = r(v.purpose);
      if (v.ask.length) p.ask = [r(rng.pick(v.ask))];
      for (const [k, line] of Object.entries(v.after)) p.after[k as Stamp] = r(line);
      // A story is told, not bought: no crowns under these papers.
      p.bribe = undefined;
      p.bribeLine = undefined;
    }
    c.thought = Object.fromEntries(Object.entries(v.thought).map(([k, t]) => [k, r(t)]));
    if (v.note) c.note = { title: r(v.note.title), text: r(v.note.text) };
    if (v.learn.length) c.learn = [...new Set([...(c.learn ?? []), ...v.learn])];
    for (const ruling of ['APPROVE', 'AMEND', 'REJECT', 'REFER'] as const) {
      const fx = [v.onStamp.any, v.onStamp[ruling]].filter((e): e is NonNullable<typeof e> => !!e);
      const own: CaseEffects = { ...(c.onStamp[ruling] ?? {}) };
      for (const e of fx) {
        if (e.standing) own.standing = (own.standing ?? 0) + e.standing;
        if (e.scrutiny) own.scrutiny = (own.scrutiny ?? 0) + e.scrutiny;
        if (e.money) own.money = (own.money ?? 0) + e.money;
        if (e.relationship) own.relationship = { ...(own.relationship ?? {}), ...e.relationship };
        if (e.learn) own.learn = [...(own.learn ?? []), ...e.learn];
        if (e.toast) own.toast = e.toast;
        if (e.flags) own.flags = { ...(own.flags ?? {}), ...e.flags };
      }
      own.flags = {
        ...(own.flags ?? {}),
        [`vig:${v.id}`]: ruling,
        ...(v.series ? { [`vigwho:${v.series}`]: c.subjectId } : {}),
      };
      c.onStamp[ruling] = own;
    }
  }

  personality(id: string | undefined): Personality | undefined {
    return id ? this.content.personalities.find((p) => p.id === id) : undefined;
  }

  /** A petitioner's answer when questioned about a Finding of `kind`. */
  answer(rng: Rng, p: Petitioner, kind: string): string {
    const pers = this.personality(p.personality);
    const L = this.content.petitionerLines.ask;
    const pools = [pers?.question[kind], L[kind], pers?.question.default, L.default].filter(
      (x): x is string[] => !!x && x.length > 0,
    );
    // Authored petitioners answer from their own lines first.
    if (!pers && p.ask.length) return p.ask[rng.int(0, p.ask.length - 1)] as string;
    const pool = pools[0] ?? [];
    return render(pool.length ? rng.pick(pool) : 'I don\u2019t know what to tell you.', {
      ...this.templateCtx(),
      vars: { ...this.templateCtx().vars, name: p.name },
    });
  }

  askLine(rng: Rng, kind: string, name: string): string {
    const pool = this.content.petitionerLines.ask;
    const list = pool[kind] ?? pool.default ?? [];
    return render(list.length ? rng.pick(list) : '', {
      ...this.templateCtx(),
      vars: { ...this.templateCtx().vars, name },
    });
  }

  petitioner(
    rng: Rng,
    who: Citizen,
    form: FormCode,
    vars: Record<string, string>,
    today: GameDate,
  ): Petitioner {
    const L = this.content.petitionerLines;
    const tctx = this.templateCtx();
    const pickLine = (pool: Record<string, string[]>, key: string) => {
      const local = pool[key];
      const list = local && local.length && rng.chance(0.6) ? local : (pool.default ?? []);
      const line = list.length ? rng.pick(list) : '';
      return render(line, {
        ...tctx,
        vars: {
          ...tctx.vars,
          ...vars,
          name: `${who.given} ${who.surname}`,
          district: districtName(who.district),
        },
      });
    };
    const sayPurpose = (key: string) => {
      const list = L.purpose[key]?.length ? L.purpose[key]! : (L.purpose.default ?? []);
      return list.length
        ? render(rng.pick(list), {
            ...tctx,
            vars: {
              ...tctx.vars,
              ...vars,
              name: `${who.given} ${who.surname}`,
              district: districtName(who.district),
            },
          })
        : '';
    };
    const p = portraitFor(who, today);
    // A voice that suits the bearer's years (an "elderly and polite" fourteen-year-old jarred).
    const years = ageOn(who.birth, today);
    const fits = this.content.personalities.filter((x) => !x.age || (years >= x.age[0] && years <= x.age[1]));
    const pers = fits.length ? rng.weighted(fits, (x) => x.weight) : undefined;
    const own = (pool: string[] | undefined, fallback: string, chance: number) =>
      pool?.length && rng.chance(chance)
        ? render(rng.pick(pool), {
            ...tctx,
            vars: { ...tctx.vars, ...vars, name: `${who.given} ${who.surname}` },
          })
        : fallback;
    const after = (s: Stamp) => own(pers?.after[s], pickLine(L.after, s), 0.6);
    return {
      citizenId: who.id,
      portrait: p,
      name: `${who.given} ${who.surname}`,
      // Someone registering a death or asking after the lost doesn't open with "Morning! Big day.":
      // on those forms the plain greetings only, never the personality's chirpier ones.
      // Nor with a district joke ("Ah. Finally."): the quiet greetings.
      greet: own(
        form === 'D-1' || form === 'Q-9' ? undefined : pers?.greet,
        pickLine(L.greet, form === 'D-1' || form === 'Q-9' ? 'somber' : who.district),
        0.55,
      ),
      // A Q-9 petitioner asks for what the form asks for (he said "where is he buried" over a request for
      // the circumstances of death).
      // What they want, always said (it used to fall back, two times in five, to a "default" pool that
      // doesn't exist, and they said only good morning: B-114).
      purpose: sayPurpose(
        form === 'Q-9' && vars.request && L.purpose[`Q-9 ${vars.request}`]?.length
          ? `Q-9 ${vars.request}`
          : form,
      ),
      ask: [pickLine(L.ask, 'default')],
      after: {
        APPROVE: after('APPROVE'),
        AMEND: after('AMEND'),
        REJECT: after('REJECT'),
        REFER: after('REFER'),
      },
      personality: pers?.id,
      tip: pers && rng.chance(pers.tip) ? rng.int(...TUNING.rewards.tip) : undefined,
    };
  }
}
