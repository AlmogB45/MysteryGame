/**
 * Zod schemas for all authored content. Every YAML file under content/ is an object whose top-level
 * keys are collections from `ContentFileSchema`; files are merged by key (arrays concatenated).
 */
import { z } from 'zod';
import { parseOfficial } from '../sim/calendar/calendar';

export const Id = z.string().regex(/^[a-z0-9][a-z0-9_.-]*$/i, 'ids are alphanumeric with _ . -');

// ---------------- names ----------------
export const FamilyNamesSchema = z.object({
  surnames: z.array(z.string().min(1)).min(5),
  maiden: z.array(z.string().min(1)).min(5),
  husband: z.array(z.string().min(1)).min(5),
  wife: z.array(z.string().min(1)).min(5),
  sons: z.array(z.string().min(1)).min(5),
  daughters: z.array(z.string().min(1)).min(5),
});

export const PopulationNamesSchema = z.object({
  male: z.array(z.string()).min(20),
  female: z.array(z.string()).min(20),
  common: z.array(z.string()).min(50),
  district: z.record(z.string(), z.array(z.string())),
});

// ---------------- districts ----------------
export const DistrictSchema = z.object({
  id: Id,
  name: z.string(),
  prefix: z.string().length(2),
  listed: z.boolean(),
  postal: z.array(z.tuple([z.number().int(), z.number().int()])).min(1),
  blurb: z.string(),
  dialect: z.string(),
  economy: z.string(),
  streets: z.array(z.string()).min(4),
  occupations: z.record(z.string(), z.number().positive()),
  mortality: z.number().min(0).max(1),
});

// ---------------- dates ----------------
/** Official date string "14.XI.372" → validated. */
export const OfficialDate = z.string().refine((v) => parseOfficial(v) !== null, { message: 'expected an official date like 14.XI.372' });

// ---------------- authored citizens ----------------
export const LedgerOverrideSchema = z.object({
  status: z.enum(['alive', 'dead']).optional(),
  deathDate: OfficialDate.optional(),
  cause: z.string().optional(),
  place: z.string().optional(),
  qclass: z.boolean().optional(),
  clearance: z.enum(['grey', 'amber', 'crimson', 'heron']).optional(),
  given: z.string().optional(),
  surname: z.string().optional(),
  birth: OfficialDate.optional(),
  district: z.string().optional(),
  address: z.string().optional(),
  postal: z.string().optional(),
  notes: z.array(z.string()).optional(),
});

export const CitizenSchema = z.object({
  id: Id,
  given: z.string(),
  surname: z.string(),
  sex: z.enum(['m', 'f']),
  born: OfficialDate,
  district: z.string(),
  address: z.string(),
  postal: z.string(),
  occupation: z.string(),
  ledgerNo: z.string().regex(/^[A-Z]{2} \d{4}-\d{4}$/),
  fever: z.number().int().min(0).max(4).default(2),
  truth: z.enum(['alive', 'dead', 'upper']).default('alive'),
  trueDeath: OfficialDate.optional(),
  trueCause: z.string().optional(),
  maiden: z.string().optional(),
  spouse: z.string().optional(),
  parents: z.array(z.string()).default([]),
  handle: z.string().optional(),
  ledger: LedgerOverrideSchema.optional(),
  /** Heron Register entry (selected people, and left-behind relatives recorded dead above). */
  heron: LedgerOverrideSchema.extend({ ledgerNo: z.string().optional(), occupation: z.string().optional() }).optional(),
  /** Additional civic records (duplicates, errors) for this person. */
  extraRecords: z.array(LedgerOverrideSchema.extend({ ledgerNo: z.string(), occupation: z.string().optional() })).default([]),
  portrait: z.string().optional(),
  blurb: z.string().optional(),
});

// ---------------- documents ----------------
export const DocFieldSchema = z.object({
  key: z.string(),
  label: z.string(),
  attr: z.string(),
  role: z.string(),
  x: z.number(),
  y: z.number(),
  w: z.number(),
  size: z.number().optional(),
  /** Not printed at all when the paper has no value for it. */
  optional: z.boolean().default(false),
  /** Lines the entry may wrap onto before it shrinks (an address, a reason; Round 12: long ones were squeezed to 60%). */
  lines: z.number().int().min(1).max(4).default(1),
});

export const DocTypeSchema = z.object({
  id: Id,
  title: z.string(),
  stock: z.string(),
  code: z.string().optional(),
  header: z.string().optional(),
  hand: z.boolean().default(false),
  terminal: z.boolean().default(false),
  photo: z.object({ x: z.number(), y: z.number(), w: z.number(), h: z.number() }).optional(),
  seal: z.object({ x: z.number(), y: z.number() }).optional(),
  body: z.object({ x: z.number(), y: z.number(), w: z.number(), face: z.string(), size: z.number() }).optional(),
  /** A permit's own condition, printed along its foot; a thread from it checks it (src/sim/cases/permits.ts). */
  condition: z.object({ text: z.string(), check: z.enum(['from-district', 'own-district', 'min-age', 'visit-length', 'breed']), x: z.number(), y: z.number(), w: z.number() }).optional(),
  /** Card colour of a permit (its band and the swatch on its Handbook page). */
  tint: z.string().optional(),
  fields: z.array(DocFieldSchema),
});

// ---------------- rules ----------------
export const RuleSchema = z.object({
  id: Id,
  from: z.number().int().min(1),
  until: z.number().int().optional(),
  section: z.string(),
  title: z.string(),
  text: z.string(),
  /** Memo (dated amendment) rather than a standing rule; shown with an amendment stamp. */
  memo: z.object({ author: z.string(), date: OfficialDate }).optional(),
  /** Restricted categories that require REFER while this rule is active. */
  refer: z.array(z.string()).default([]),
  /** Required form revisions, e.g. { R-3: 5 }. */
  revision: z.record(z.string(), z.number().int()).default({}),
  /** Supporting documents required per form, e.g. { D-1: [death_cert, id_booklet] }. */
  requires: z.record(z.string(), z.array(z.string())).default({}),
  /** Restricted categories the clerk now SEALS himself instead of referring. */
  seal: z.array(z.string()).default([]),
  /** Districts for which a Residence Permit is required on R-3. */
  permitDistricts: z.array(z.string()).default([]),
  /** An extra acceptable verdict (contradicting memos). */
  allow: z.array(z.object({ form: z.string().optional(), when: z.string().optional(), verdict: z.string(), tag: z.string() })).default([]),
  /** Cross-reference target: this clause states a constraint on a field. */
  cite: z.object({ attr: z.string(), form: z.string().optional(), docType: z.string().optional(), value: z.string() }).optional(),
  /** Narrow focus: steer clerks away from something (flag only, shown in italics). */
  steer: z.boolean().default(false),
  /** An expiry grace: booklets from a district may be this many days out of date (the flood). */
  graceExpiry: z.object({ district: z.string(), days: z.number().int() }).optional(),
  /**
   * A Handbook fact that checks a kind of entry (docs/DESK_REDESIGN.md §12): `map` — a place must be one
   * of the districts on the public map; `prefix` — a Ledger number's two letters name the district it was
   * issued in, which must be the district the paper gives.
   */
  /** Round 16: the law (1–8) this clause belongs to in the Lawbook; a page without one is a notice, a form or the office's own. */
  law: z.number().int().min(1).max(8).optional(),
  /** Round 16: a notice's few words for the card pinned on the office board (FENNICK CLOSED). */
  pin: z.string().optional(),
  /** Round 16: a notice that changes a permit's condition for a day or two: the longest visit, the youngest worker. */
  visitMax: z.number().int().min(1).optional(),
  workMin: z.number().int().min(10).optional(),
  check: z.enum(['map', 'prefix', 'altered', 'void', 'outlast', 'closed', 'deed', 'forgery', 'microprint', 'ink']).optional(),
  /** A notice that closes districts to permits into them (`check: closed`, Round 14): district ids. */
  closedTo: z.array(z.string()).optional(),
  /** A sanction: requests on `form` from people born in the years `born` (and of `district`) are barred. */
  bar: z.object({ form: z.string(), born: z.tuple([z.number().int(), z.number().int()]), district: z.string().optional() }).optional(),
  /** A Handbook page about one kind of permit (Round 7): shows its card's colour; a thread from it checks the permit's condition. */
  permit: z.enum(['RP', 'WP', 'VP', 'PP', 'DL']).optional(),
  /** The fact in one line, set large in the Handbook above the full text. */
  short: z.string().optional(),
  /** Round 17: the clause's name on its law's ⇄ button in the one-page Lawbook ("in date", "the Map"). */
  chip: z.string().optional(),
  /**
   * Round 18 (docs/ROUND18.md §3, D-093): a notice as one instruction. `who` it is about and what to `do`, in a line
   * each; `verb`, the rubber stamp on its slip and wall card.
   */
  who: z.string().optional(),
  do: z.string().optional(),
  verb: z.enum(['ASK', 'CONTEST', 'TRAY', 'LOOK UP', 'ALLOWED']).optional(),
  /** More paperwork: bearers it applies to carry `paper`, handed over only when ASKed (`has`/`none`: what they say). */
  demand: z.object({ paper: z.string(), district: z.string().optional(), forms: z.array(z.string()).optional(), has: z.array(z.string()).min(1), none: z.array(z.string()).min(1) }).optional(),
  /** Not ours to decide: these permits go to Oske's tray. */
  tray: z.object({ district: z.string(), forms: z.array(z.string()).optional() }).optional(),
  /** Every bearer it applies to is looked up at the terminal before anything is recorded. */
  lookup: z.object({ district: z.string(), forms: z.array(z.string()).optional() }).optional(),
  /** The forms this page is about, when nothing else says so: shown only on days one comes (src/sim/cases/handbook.ts). */
  forms: z.array(z.string()).default([]),
  /** A page of the office's own lore (why the permits come here, what a stamp does): read, not cross-referenced. */
  lore: z.boolean().default(false),
});

// ---------------- petitioner dialogue ----------------
const LinePool = z.record(z.string(), z.array(z.string()));
export const PetitionerLinesSchema = z.object({
  greet: LinePool,
  purpose: LinePool,
  ask: LinePool,
  after: LinePool,
  /**
   * Why the papers are wrong, in the bearer's own words, by the generated fault (permit-name, underage,
   * closed-number…): said when the clerk QUESTIONs the mismatch that shows it (docs/ROUND9.md §1).
   */
  motive: LinePool.default({}),
  /** What they say as they go, by fault and ruling (`closed-number REFER`), before the generic after-lines. */
  afterFault: LinePool.default({}),
});

// ---------------- effects (shared by cases, dialogues, events) ----------------
export const EffectsSchema = z.object({
  flags: z.record(z.string(), z.union([z.boolean(), z.number(), z.string()])).optional(),
  standing: z.number().optional(),
  scrutiny: z.number().optional(),
  money: z.number().optional(),
  fatigue: z.number().optional(),
  health: z.number().optional(),
  relationship: z.record(z.string(), z.number()).optional(),
  call: z.string().optional(),
  toast: z.string().optional(),
  learn: z.array(z.string()).optional(),
  /**
   * A note for the evening board: what he heard or saw, in his own pencil. A dialogue that teaches
   * (`learn`) leaves one by itself (its lines, quoted); `note` overrides the title and text, or (`false`)
   * keeps a teaching dialogue off the board.
   */
  note: z.union([z.literal(false), z.object({ title: z.string(), text: z.string().optional(), learn: z.array(z.string()).optional() })]).optional(),
  unlock: z.array(z.string()).optional(),
  ally: z.string().optional(),
  collect: z.array(z.string()).optional(),
  amend: z.array(z.object({ citizen: z.string(), field: z.string(), to: z.string() })).optional(),
});

// ---------------- dialogue ----------------
export const DialogueLineSchema = z.object({
  who: z.string(),
  text: z.string(),
  if: z.string().optional(),
});
export const DialogueSchema = z.object({
  id: Id,
  lines: z.array(DialogueLineSchema).min(1),
  choices: z
    .array(z.object({ text: z.string(), effects: EffectsSchema.optional(), next: z.string().optional(), if: z.string().optional() }))
    .optional(),
  effects: EffectsSchema.optional(),
});

// ---------------- authored cases & days ----------------
export const AuthoredDocSchema = z.object({
  id: z.string().optional(),
  /** Something to put in his coat (Round 9, the pocket day): sets `pocketed:<key>`. */
  pocket: z.string().optional(),
  type: z.string(),
  title: z.string().optional(),
  roles: z.record(z.string(), z.string()).default({}),
  values: z.record(z.string(), z.string()).default({}),
  revision: z.number().int().optional(),
  sealed: z.boolean().optional(),
  body: z.string().optional(),
  uv: z.array(z.object({ text: z.string(), x: z.number(), y: z.number() })).optional(),
  watermark: z.literal('heron').optional(),
  overwritten: z.record(z.string(), z.string()).optional(),
  carbon: z.string().optional(),
  ink: z.enum(['pilcher', 'verdigris', 'pencil']).optional(),
  typeface: z.enum(['imperial', 'vale']).optional(),
  signature: z.object({ name: z.string(), hand: z.string() }).optional(),
  photo: z.string().optional(),
  /** An image clipped to the paper (seed packet, photograph). Asset key. */
  image: z.string().optional(),
  /** Text drawn over the image (e.g. names on the plaque), positions in image pixels. */
  imageOverlay: z.array(z.object({ text: z.string(), x: z.number(), y: z.number(), size: z.number().default(7), face: z.string().default('stone'), color: z.string().default('#3a3020') })).optional(),
  entities: z.array(z.string()).optional(),
  noteTitle: z.string().optional(),
  reference: z.boolean().optional(),
  /** A dialogue that plays when this paper arrives ('arrive') or its hand is recognized ('hand'). */
  beat: z.string().optional(),
  beatOn: z.enum(['arrive', 'hand']).default('hand'),
});

export const AuthoredCaseSchema = z.object({
  id: Id,
  order: z.number().optional(),
  form: z.enum(['L-12', 'R-3', 'D-1', 'P-4', 'Q-9', 'M-7', 'RR-1', 'STORY', 'RP', 'WP', 'VP', 'PP']),
  outcome: z.enum(['APPROVE', 'AMEND', 'REJECT', 'REFER']).optional(),
  error: z.string().nullable().optional(),
  district: z.string().optional(),
  subject: z.string().optional(),
  people: z.record(z.string(), z.string()).optional(),
  petitioner: z
    .union([
      z.literal(false),
      z.object({
        portrait: z.string().optional(),
        name: z.string().optional(),
        greet: z.string().optional(),
        purpose: z.string().optional(),
        ask: z.array(z.string()).optional(),
        after: z.record(z.string(), z.string()).optional(),
        bribe: z.number().optional(),
      }),
    ])
    .optional(),
  docs: z.array(AuthoredDocSchema).optional(),
  extraDocs: z.array(AuthoredDocSchema).optional(),
  expected: z.array(z.enum(['APPROVE', 'AMEND', 'REJECT', 'REFER', 'SEAL', 'HERON'])).optional(),
  tags: z.record(z.string(), z.string()).optional(),
  tutorial: z.array(z.string()).default([]),
  onStamp: z.record(z.string(), EffectsSchema).default({}),
  /** Story cases: any Finding the player makes counts toward the citation bonus. */
  anyFindingCounts: z.boolean().default(false),
  /** Knowledge learned as soon as the case reaches the desk. */
  learn: z.array(z.string()).default([]),
  /**
   * What a correction slip must say, for story cases the analyzer can't read (docs/DESK_REDESIGN.md §4).
   * field: `<authored doc id>.<field key>`; sources: doc ids, `ledger:<citizen>`, `calendar`, `rule:<id>`, `note:<entity>`.
   */
  correction: z
    .object({
      field: z.string(),
      also: z.array(z.string()).default([]),
      truth: z.string().nullable().default(null),
      truthAttr: z.string().optional(),
      /** "No such thing" is an equally true correction (a place that does not exist). */
      orNone: z.boolean().default(false),
      sources: z.array(z.string()).min(1),
      text: z.string().default('The record is wrong.'),
    })
    .optional(),
});

export const CallSchema = z.object({
  id: Id,
  /** phone: the telephone rings; hatch: someone speaks through the window when the desk is idle. */
  via: z.enum(['phone', 'hatch']).default('phone'),
  at: z.number().optional(),
  after: z.string().optional(),
  afterStamp: z.string().optional(),
  dialogue: z.string(),
  if: z.string().optional(),
});

export const DaySchema = z.object({
  day: z.number().int().min(1),
  title: z.string().optional(),
  weather: z.enum(['rain', 'drizzle', 'fog', 'clear', 'snow', 'sun']).default('rain'),
  quota: z.number().int().default(6),
  /** The bell rings early (minutes after midnight), e.g. Remembrance Day. */
  shiftEnd: z.number().int().optional(),
  /** No shift today even though it is a weekday (Act V's last morning). */
  noShift: z.boolean().default(false),
  /** Evening takes place somewhere other than the flat (scene key, e.g. 'Wall'). */
  eveningScene: z.string().optional(),
  newspaper: z.object({ paper: z.string(), headline: z.string(), sub: z.string().optional(), stories: z.array(z.string()).default([]) }).optional(),
  radio: z.string().optional(),
  mail: z.array(z.string()).default([]),
  posters: z.array(z.string()).default([]),
  unlock: z.array(z.string()).default([]),
  morning: z.array(z.string()).default([]),
  shiftIntro: z.string().optional(),
  shiftOutro: z.string().optional(),
  cases: z.array(AuthoredCaseSchema).default([]),
  procedural: z.number().int().default(4),
  calls: z.array(CallSchema).default([]),
  /** Papers already on the desk when the shift starts (they stay all day). */
  deskDocs: z.array(AuthoredDocSchema).default([]),
  tube: z.array(z.object({ item: z.string(), atMinute: z.number() })).default([]),
  evening: z.array(z.string()).default([]),
  feed: z.array(z.string()).default([]),
  events: z.array(z.string()).default([]),
  flags: z.record(z.string(), z.union([z.boolean(), z.number(), z.string()])).default({}),
  /**
   * The day's own way of working (Round 9, docs/ROUND9.md §2): the power cut (the desk by lamplight, the
   * terminal dark till noon), Oske watching from his door, the census return beside a Provision Permit,
   * Mr Fell's stopwatch, things to pocket while his hatch is shut.
   */
  mechanics: z.array(z.enum(['power-cut', 'watched', 'census', 'stopwatch', 'pocket'])).default([]),
});

// ---------------- speakers ----------------
export const SpeakerSchema = z.object({
  id: Id,
  name: z.string(),
  portrait: z.string().optional(),
  face: z.string().default('ui'),
  color: z.string().default('#e6dcc4'),
});

// ---------------- letters, world, events ----------------
export const LetterSchema = z.object({
  id: Id,
  from: z.string(),
  kind: z.enum(['letter', 'notice', 'bill', 'card']).default('letter'),
  face: z.enum(['hand', 'type']).default('hand'),
  year: z.number().int().optional(),
  date: z.string().optional(),
  title: z.string(),
  body: z.string(),
  traits: z.array(z.string()).default([]),
  learn: z.array(z.string()).default([]),
  /** Ordinary post that may turn up on a day with no scripted mail. */
  pool: z.boolean().default(false),
  minDay: z.number().int().default(1),
  maxDay: z.number().int().default(35),
  if: z.string().optional(),
});

export const PosterSchema = z.object({ id: Id, text: z.string(), sub: z.string().default(''), color: z.string().default('#3b4a6b') });
export const HeadlineSchema = z.object({ paper: z.string(), headline: z.string(), sub: z.string().optional(), stories: z.array(z.string()).optional() });

export const EventSchema = z.object({
  id: Id,
  weight: z.number().positive(),
  minDay: z.number().int().default(1),
  maxDay: z.number().int().default(99),
  if: z.string().optional(),
  title: z.string(),
  notice: z.string(),
  radio: z.string().optional(),
  poster: z.string().optional(),
  weather: z.enum(['rain', 'drizzle', 'fog', 'clear', 'snow', 'sun']).optional(),
  newspaper: HeadlineSchema.optional(),
  effects: EffectsSchema.optional(),
  shift: z
    .object({
      terminalDown: z.boolean().optional(),
      standingMultiplier: z.number().optional(),
      scrutinyMultiplier: z.number().optional(),
      extraDeaths: z.number().int().optional(),
      fewerPetitioners: z.number().int().optional(),
      lateStartMinutes: z.number().int().optional(),
      quotaDelta: z.number().int().optional(),
      extraForm: z.enum(['L-12', 'R-3', 'D-1', 'P-4', 'Q-9', 'M-7', 'RP', 'WP', 'VP', 'PP']).optional(),
      extraCount: z.number().int().optional(),
    })
    .default({}),
  feedTags: z.array(z.string()).default([]),
});

// ---------------- the Murmur ----------------
export const FeedGrammarSchema = z.object({
  fills: z.record(z.string(), z.array(z.string())),
  topics: z.array(
    z.object({
      id: Id,
      weight: z.number().min(0),
      districts: z.array(z.string()).optional(),
      tags: z.array(z.string()).default([]),
      templates: z.array(z.string()).min(1),
    }),
  ),
  districtWeights: z.record(z.string(), z.record(z.string(), z.number())),
});

export const PostSchema = z.object({
  id: Id,
  day: z.number().int().min(1),
  time: z.number().int().min(0).max(1439).default(600),
  handle: z.string(),
  author: z.string().optional(),
  district: z.string(),
  text: z.string(),
  tags: z.array(z.string()).default([]),
  clue: z.array(z.string()).default([]),
  if: z.string().optional(),
  delete: z
    .object({ afterDays: z.number().int().optional(), onViewAuthor: z.boolean().optional(), onPin: z.boolean().optional(), onFlag: z.string().optional() })
    .optional(),
  recover: z.object({ via: z.string() }).optional(),
  /** Strength as evidence for the Exposure route (1 normal, 2 strong). */
  weight: z.number().int().default(1),
});

// ---------------- knowledge & deduction ----------------
export const EntitySchema = z.object({
  id: z.string().regex(/^[a-z]+\.[\w.-]+$/),
  type: z.enum(['person', 'name', 'district', 'place', 'cause', 'office', 'date', 'criterion', 'event', 'code', 'clue', 'trait', 'rumour', 'song', 'motif', 'hand', 'map']),
  label: z.string(),
  if: z.string().optional(),
  known: z.boolean().default(false),
});

export const AssertionSchema = z.object({
  id: Id,
  text: z.string(),
  slots: z.array(z.object({ type: z.string(), answer: z.string() })).min(1),
  onConfirm: EffectsSchema.optional(),
  if: z.string().optional(),
  /** What it means, said once, slowly, on a black screen when it is confirmed (the story's turns). */
  reveal: z.array(z.string()).optional(),
});

export const ChapterSchema = z.object({
  id: Id,
  title: z.string(),
  act: z.number().int(),
  gate: z.boolean().default(false),
  opens: z.string().optional(),
  blurb: z.string().default(''),
  assertions: z.array(AssertionSchema).min(1),
  onComplete: EffectsSchema.optional(),
});

// ---------------- archive, tube, maps, hands ----------------
export const FicheSchema = z.object({
  kind: z.enum(['text', 'table', 'photo', 'map', 'register']),
  title: z.string(),
  body: z.string().optional(),
  columns: z.array(z.string()).optional(),
  rows: z.array(z.array(z.string())).optional(),
  image: z.string().optional(),
  map: z.string().optional(),
  overlay: z.array(z.object({ text: z.string(), x: z.number(), y: z.number(), size: z.number().default(8), face: z.string().default('stone'), color: z.string().default('#3a3020') })).optional(),
  caption: z.string().optional(),
  hand: z.string().optional(),
});

export const CardSchema = z.object({
  id: Id,
  ref: z.string(),
  title: z.string(),
  if: z.string().optional(),
  fiche: FicheSchema,
  learn: z.array(z.string()).default([]),
  tube: z.boolean().default(true),
  effects: EffectsSchema.optional(),
  /** Exposure-route evidence weight. */
  weight: z.number().int().default(1),
});

export const ArchiveSectionSchema = z.object({
  id: z.enum(['grey', 'amber', 'crimson', 'heron']),
  title: z.string(),
  code: z.string().nullable(),
  drawers: z.array(z.object({ id: Id, label: z.string(), cards: z.array(CardSchema) })),
});

export const TubeItemSchema = z.object({
  id: Id,
  ref: z.string(),
  title: z.string(),
  if: z.string().optional(),
  doc: AuthoredDocSchema,
  learn: z.array(z.string()).default([]),
  effects: EffectsSchema.optional(),
  hours: z.number().optional(),
});

export const MapFeatureSchema = z.object({
  kind: z.enum(['district', 'road', 'rail', 'canal', 'label', 'blank', 'water', 'town', 'gate']),
  name: z.string().default(''),
  points: z.array(z.tuple([z.number(), z.number()])).min(1),
  color: z.string().optional(),
  learn: z.array(z.string()).default([]),
  note: z.string().optional(),
});
export const MapEditionSchema = z.object({
  id: Id,
  title: z.string(),
  year: z.number().int(),
  revision: z.string(),
  if: z.string().optional(),
  features: z.array(MapFeatureSchema),
});

export const HandSchema = z.object({
  id: Id,
  name: z.string(),
  traits: z.array(z.string()),
  description: z.string(),
  sample: z.string(),
});

// ---------------- songs ----------------
export const SongSchema = z.object({
  id: Id,
  title: z.string(),
  kind: z.string(),
  origin: z.string(),
  lyrics: z.string(),
  learn: z.array(z.string()).default([]),
});

// ---------------- strings ----------------
/**
 * Round 13 (docs/ROUND13.md): how people take the clerk's decision, in four tones. A personality leans to
 * some tones more than others; each reaction is drawn by its outcome and tone.
 */
export const TONES = ['funny', 'angry', 'sad', 'neutral'] as const;
export const REACTION_OUTCOMES = ['recorded', 'waved-through', 'caught', 'contested-clean', 'trayed', 'trayed-needless'] as const;
const TonePool = z.object({ funny: z.array(z.string()).default([]), angry: z.array(z.string()).default([]), sad: z.array(z.string()).default([]), neutral: z.array(z.string()).default([]) });
export const ReactionsSchema = z.object({
  /** By what happened: recorded (right), waved-through (a bad permit recorded), caught (a fault contested), contested-clean (a good permit contested), trayed (rightly sent upstairs), trayed-needless. */
  byOutcome: z.partialRecord(z.enum(REACTION_OUTCOMES), TonePool),
  /** A fault caught, in the bearer's words about that fault (by generator error). */
  byFault: z.record(z.string(), TonePool).default({}),
});

/**
 * Round 17 (docs/ROUND17.md, D-089): trouble at the window. What a person does (`start`) and how it ends, by the
 * clerk's response (`after`): the shutter and the alarm bell, wiping the glass, waiting them out.
 */
export const INCIDENT_KINDS = ['gun', 'ink', 'fist', 'tear', 'snatch', 'faint', 'sitdown'] as const;
export type IncidentKind = (typeof INCIDENT_KINDS)[number];
export const INCIDENT_RESPONSES: Record<IncidentKind, string[]> = {
  gun: ['shutter-alarm', 'shutter', 'alarm', 'none'],
  ink: ['wipe', 'none'],
  fist: ['none'],
  tear: ['none'],
  snatch: ['alarm', 'none'],
  faint: ['alarm', 'none'],
  sitdown: ['alarm', 'wait'],
};
const IncidentLines = z.object({ start: z.array(z.string()).min(1), after: z.record(z.string(), z.array(z.string())).default({}) });
export const IncidentsSchema = z.partialRecord(z.enum(INCIDENT_KINDS), IncidentLines);

export const PersonalitySchema = z.object({
  id: Id,
  label: z.string(),
  weight: z.number().positive(),
  /** Chance of leaving a coin after a correct, favourable verdict. */
  tip: z.number().min(0).max(1).default(0),
  /** Chance of offering a bribe when the papers are bad. */
  bribe: z.number().min(0).max(1).default(0),
  /** Who can have it: age in whole years today, inclusive (an "elderly" voice from a boy of fourteen jarred). */
  age: z.tuple([z.number().int().min(0), z.number().int().min(0)]).optional(),
  greet: z.array(z.string()).default([]),
  /** Answers when questioned about a Finding, by Finding kind (+ default). */
  question: LinePool.default({}),
  after: LinePool.default({}),
  /** How they lean when they hear the verdict (Round 13): relative weights of funny, angry, sad, neutral. */
  tones: z.object({ funny: z.number().min(0), angry: z.number().min(0), sad: z.number().min(0), neutral: z.number().min(0) }).partial().default({}),
});

/**
 * A petitioner with a story of their own (Round 8): an authored request riding on a generated booklet and
 * permit. Comic, tragic, mundane — and, as the days go on, carrying the story (plainly or between the
 * lines). A `series` brings the same person back on later days (each part `follows` the one before).
 */
export const VignetteSchema = z.object({
  id: Id,
  tone: z.enum(['comic', 'tragic', 'mundane', 'lore']),
  form: z.enum(['RP', 'WP', 'VP', 'PP']),
  /** First and last day it can come to the window. */
  days: z.tuple([z.number().int(), z.number().int()]),
  if: z.string().optional(),
  /** Comes on the first day it can (story timing), rather than when the draw allows. */
  must: z.boolean().default(false),
  /** Round 16: one of the anomalies that always come (by the end of its window), on a day the draw picks; 1–4, sharper each act. */
  anomaly: z.number().int().min(1).max(4).optional(),
  weight: z.number().positive().default(1),
  series: z.string().optional(),
  /** The vignette of the same series that must have been served first. */
  follows: z.string().optional(),
  outcome: z.enum(['APPROVE', 'AMEND', 'REJECT', 'REFER']).optional(),
  error: z.string().optional(),
  /** Entries forced onto the permit (an employer, a host, a place). */
  values: z.record(z.string(), z.string()).default({}),
  /** Who comes: their age in years today, and sex. */
  age: z.tuple([z.number().int(), z.number().int()]).optional(),
  sex: z.enum(['f', 'm']).optional(),
  district: z.string().optional(),
  greet: z.string().optional(),
  purpose: z.string(),
  ask: z.array(z.string()).default([]),
  after: z.record(z.string(), z.string()).default({}),
  /** His pencil in the margin once it is decided (per ruling, or `any`). */
  thought: z.record(z.string(), z.string()).default({}),
  /** A card for the evening board. */
  note: z.object({ title: z.string(), text: z.string() }).optional(),
  learn: z.array(z.string()).default([]),
  onStamp: z.record(z.string(), EffectsSchema).default({}),
});

export const CoinLinesSchema = z.object({ tip: z.array(z.string()).default([]), bribe: z.array(z.string()).default([]) });

/** Small random rewards and misfortunes (evening, morning, commute). */
export const SurpriseSchema = z.object({
  id: Id,
  where: z.enum(['morning', 'commute', 'evening']),
  weight: z.number().positive(),
  minDay: z.number().int().default(1),
  maxDay: z.number().int().default(35),
  if: z.string().optional(),
  /** Only once per playthrough. */
  once: z.boolean().default(false),
  title: z.string(),
  text: z.string(),
  effects: EffectsSchema.optional(),
  choices: z.array(z.object({ text: z.string(), effects: EffectsSchema.optional(), result: z.string().optional() })).default([]),
});

/** A page of Notes for a New Clerk, plus optional coach steps shown the first time the topic comes up. */
export const TutorialSchema = z.object({
  id: Id,
  title: z.string(),
  section: z.enum(['Basics', 'The desk', 'Tools', 'Evenings', 'Investigation', 'Act V']),
  order: z.number().default(0),
  /** When the page appears in the handbook (condition; empty = always). */
  if: z.string().optional(),
  page: z.string(),
  steps: z
    .array(
      z.object({
        text: z.string(),
        /** Named UI anchor to spotlight (scenes register anchors). */
        target: z.string().optional(),
        /** UI event that completes the step (otherwise click to continue). */
        wait: z.string().optional(),
      }),
    )
    .default([]),
});

// ---------------- the protagonist's inner life (docs/STORY_BIBLE.md "Inner life") ----------------
/** A thought in the margin at the desk, set off by something on a paper. */
export const ThoughtSchema = z.object({
  id: Id,
  when: z.enum(['childAge', 'birthday', 'quietingDate', 'maiden', 'cinderLane', 'lanternRow', 'widow', 'qChild', 'heron', 'oranges', 'case', 'day']),
  /** For when: case — the authored case id. */
  case: z.string().optional(),
  if: z.string().optional(),
  minDay: z.number().int().default(1),
  maxDay: z.number().int().default(37),
  text: z.string(),
  /** What he thinks if he lingers on it. */
  linger: z.string().optional(),
});

/** The evening journal: one entry per day, first person; the tone moves with the act. */
export const JournalDaySchema = z.object({
  day: z.number().int(),
  text: z.string(),
  /** Tellings that depend on what he did; the first whose `if` holds replaces `text`. */
  variants: z.array(z.object({ if: z.string(), text: z.string() })).optional(),
});
/** A line the journal adds the first night something is known (a recap in his own words). */
export const JournalNoteSchema = z.object({ id: Id, if: z.string(), text: z.string() });

/** A memory set off by an object: a short vignette in a warmer palette. */
export const MemorySchema = z.object({
  id: Id,
  if: z.string(),
  where: z.enum(['morning', 'evening']),
  title: z.string(),
  bg: z.string(),
  dialogue: z.string(),
});

/** A dream between days. Nearly wordless, stranger as he gets closer. */
export const DreamSchema = z.object({
  id: Id,
  /** The night after this day. */
  night: z.number().int(),
  if: z.string().optional(),
  bg: z.string(),
  tint: z.string().default('#8090b0'),
  lines: z.array(z.string()).min(1),
});

/** Unsent letters: he composes them from these parts. */
const LetterPart = z.object({ if: z.string().optional(), text: z.string() });
export const LetterPartsSchema = z.object({
  openings: z.array(LetterPart),
  middles: z.array(LetterPart),
  closings: z.array(LetterPart),
});

/** An ongoing world event: it changes the cases, the paper, the wireless, the posters, the street. */
export const ArcSchema = z.object({
  id: Id,
  from: z.number().int(),
  to: z.number().int(),
  title: z.string(),
  headlines: z.array(HeadlineSchema).default([]),
  radio: z.array(z.string()).default([]),
  posters: z.array(z.string()).default([]),
  street: z.array(z.string()).default([]),
  extraCases: z.array(z.object({ form: z.enum(['L-12', 'R-3', 'D-1', 'P-4', 'Q-9', 'M-7', 'RP', 'WP', 'VP', 'PP']), count: z.number().int().default(1), district: z.string().optional() })).default([]),
  feedTags: z.array(z.string()).default([]),
  flags: z.record(z.string(), z.union([z.boolean(), z.number(), z.string()])).default({}),
  /** Flags set the morning after the arc ends (to undo what it did). */
  endFlags: z.record(z.string(), z.union([z.boolean(), z.number(), z.string()])).default({}),
});

/**
 * Things heard and seen: rhymes, talk and chalk on the way to work (random), and the lives of the
 * neighbours (on the commute) and colleagues (at the desk), which run on their days.
 */
export const StreetLineSchema = z.object({
  kind: z.enum(['rhyme', 'overheard', 'graffiti', 'neighbour', 'colleague']),
  minDay: z.number().int().default(1),
  maxDay: z.number().int().default(36),
  if: z.string().optional(),
  text: z.string(),
});

/**
 * Round 11 (docs/ROUND11.md): what he thinks away from the desk, as it happens — "Odd. Nobody moves that
 * fast in Ostrel." Shown once, on coming into a place, on the days (and conditions) it fits.
 */
export const AsideSchema = z.object({
  id: z.string(),
  where: z.enum(['morning', 'street', 'evening', 'night']),
  minDay: z.number().int().default(1),
  maxDay: z.number().int().default(37),
  if: z.string().optional(),
  text: z.string(),
});

/** What the kiosk keeper says over the counter, a line a morning; a hint worth keeping goes on the board. */
export const KioskLineSchema = z.object({
  day: z.number().int(),
  if: z.string().optional(),
  text: z.string(),
  /** Pinned on the board as a note. */
  note: z.boolean().default(false),
  learn: z.array(z.string()).default([]),
});

/** Things in the flat. Each object reads its last line whose day and condition hold. */
/** Round 14: the day's circular on the desk (a notice from the Registry, the Board, the Office): the story, said openly. */
export const CircularSchema = z.object({ day: z.number().int().min(1).max(37), title: z.string(), body: z.string() });
export type Circular = z.infer<typeof CircularSchema>;

/** Round 14: a vague hint for a board assertion not yet made (by assertion id), and a little more if asked. */
export const HelpHintSchema = z.object({ id: z.string(), hint: z.string(), more: z.string().optional() });
export type HelpHint = z.infer<typeof HelpHintSchema>;

/** Round 16: a sealed letter in the Deputy Registrar's tray, there for a few days; opening it is a liberty. */
export const TrayLetterSchema = z.object({ id: z.string(), days: z.tuple([z.number().int(), z.number().int()]), title: z.string(), body: z.string(), learn: z.array(z.string()).default([]) });
export type TrayLetter = z.infer<typeof TrayLetterSchema>;
/** Round 16: the man with the sandwich board on the corner, a day at a time; mad, and then not. */
export const DoomsayerSchema = z.object({ day: z.number().int(), text: z.string(), reply: z.string().optional() });
export type Doomsayer = z.infer<typeof DoomsayerSchema>;

export const HomeObjectSchema = z.object({
  id: z.string(),
  label: z.string(),
  lines: z
    .array(z.object({ minDay: z.number().int().default(1), maxDay: z.number().int().default(37), if: z.string().optional(), text: z.string() }))
    .min(1),
});

/** The seven o'clock broadcast, read on the wireless in the evening. */
export const BroadcastSchema = z.object({ day: z.number().int().optional(), if: z.string().optional(), lines: z.array(z.string()).min(1) });

export const StringsSchema = z.record(z.string(), z.string());

// ---------------- the Customs House after hours (Round 9, docs/ROUND9.md §3) ----------------
const Rect = z.tuple([z.number(), z.number(), z.number(), z.number()]);
export const NightRoomSchema = z.object({
  id: Id,
  name: z.string(),
  floor: z.enum(['upper', 'ground', 'basement']),
  /** Where the room is drawn on the cutaway (640×360). */
  map: Rect,
  /** Rooms a door leads to, and where the door is in this room's own picture. */
  doors: z.record(z.string(), Rect).default({}),
  /** The room's picture (an interior at night); none for a room that opens its own scene. */
  image: z.string().optional(),
  /** A room that is its own scene (the archive). */
  scene: z.string().optional(),
  /** Too dark to read without the lamp. */
  dark: z.boolean().default(true),
  /** What he sees on going in. */
  enter: z.string().default(''),
  /** Somewhere to hide, in the room's picture. */
  hide: z.object({ at: Rect, label: z.string() }).optional(),
  /** Minutes to walk in from a neighbour (the stairs take longer). */
  walk: z.number().int().min(1).default(1),
  /** What it takes to go in. */
  locked: z.object({ item: z.string().optional(), flag: z.string().optional(), text: z.string() }).optional(),
  /** Shown (and open) only when this holds. */
  if: z.string().optional(),
  /** Round 15: a way out from this room (the coal chute), once this holds. */
  exit: z.string().optional(),
});
export const NightLockSchema = z.object({
  label: z.string(),
  /** The wheels and what is lettered on each (or `digits` / `letters` for that many plain wheels). */
  wheels: z.array(z.array(z.string()).min(2)).optional(),
  digits: z.number().int().min(1).max(6).optional(),
  letters: z.number().int().min(1).max(8).optional(),
  /** The setting that opens it (templated: per-save codes are {@vars}). */
  answer: z.string(),
  style: z.enum(['brass', 'letters', 'bells', 'dials', 'hooks']).default('brass'),
  /** Said when a wrong setting is tried. */
  wrong: z.string().default('Nothing gives.'),
});
export const NightHotspotSchema = z.object({
  id: Id,
  room: Id,
  /** Where it is in the room's picture. */
  at: Rect,
  label: z.string(),
  if: z.string().optional(),
  /** Needs the lamp to read (in a dark room). */
  dark: z.boolean().default(false),
  minutes: z.number().int().min(0).default(1),
  /** How far away the porter hears it (rooms). */
  noise: z.number().int().min(0).default(0),
  /** What he sees, or what happens when it opens. */
  text: z.string(),
  /** An item it takes (the steel rule, a key), and what is said without it. */
  needs: z.array(z.string()).default([]),
  without: z.string().optional(),
  lock: NightLockSchema.optional(),
  /** An item it gives. */
  take: z.string().optional(),
  /** Done once; then `after` is what he sees. */
  once: z.boolean().default(false),
  after: z.string().optional(),
  effects: EffectsSchema.optional(),
  /** A card for the evening board. */
  note: z.object({ title: z.string(), text: z.string() }).optional(),
  /** A capsule that comes to the desk the next morning (a tube item). */
  tube: z.string().optional(),
  /** Something only the game can do. */
  act: z.enum(['heron-stamp']).optional(),
});
export const NightItemSchema = z.object({ id: Id, name: z.string(), text: z.string() });
export const NightSchema = z.object({
  /** The first evening the Customs House can be gone back to. */
  from: z.number().int().min(1),
  /** Minutes of the day: when he gets in, when the last tram goes. */
  start: z.number().int(),
  end: z.number().int(),
  /** Where he comes in (and leaves by). */
  arrive: Id,
  rooms: z.array(NightRoomSchema),
  /** The porter's round: each stop and how long he stays. */
  round: z.array(z.object({ room: Id, minutes: z.number().int().min(1) })).min(2),
  items: z.array(NightItemSchema).default([]),
  hotspots: z.array(NightHotspotSchema),
  /**
   * Round 14: what he has come for, as far as he knows (the HUD's TONIGHT line, a mark on the plan): each lead
   * is shown while `if` holds and until `done` does. `id` is the hotspot it leads to, if any.
   */
  leads: z.array(z.object({ id: z.string(), room: Id, if: z.string().optional(), done: z.string(), text: z.string() })).default([]),
  /** Lines by occasion (caught, passes, warn, ashe…), templated. */
  lines: z.record(z.string(), z.array(z.string())).default({}),
});

// The full set of collections. Later milestones extend this object.
export const ContentFileSchema = z
  .object({
    familyNames: FamilyNamesSchema.optional(),
    populationNames: PopulationNamesSchema.optional(),
    districts: z.array(DistrictSchema).optional(),
    strings: StringsSchema.optional(),
    citizens: z.array(CitizenSchema).optional(),
    docTypes: z.array(DocTypeSchema).optional(),
    rules: z.array(RuleSchema).optional(),
    petitionerLines: PetitionerLinesSchema.optional(),
    dialogues: z.array(DialogueSchema).optional(),
    days: z.array(DaySchema).optional(),
    speakers: z.array(SpeakerSchema).optional(),
    letters: z.array(LetterSchema).optional(),
    posters: z.array(PosterSchema).optional(),
    radioLines: z.array(z.string()).optional(),
    newsStories: z.array(z.string()).optional(),
    headlines: z.array(HeadlineSchema).optional(),
    events: z.array(EventSchema).optional(),
    feedGrammar: FeedGrammarSchema.optional(),
    posts: z.array(PostSchema).optional(),
    entities: z.array(EntitySchema).optional(),
    chapters: z.array(ChapterSchema).optional(),
    archive: z.object({ sections: z.array(ArchiveSectionSchema) }).optional(),
    tubeItems: z.array(TubeItemSchema).optional(),
    maps: z.array(MapEditionSchema).optional(),
    hands: z.array(HandSchema).optional(),
    songs: z.array(SongSchema).optional(),
    personalities: z.array(PersonalitySchema).optional(),
    reactions: ReactionsSchema.optional(),
    incidents: IncidentsSchema.optional(),
    vignettes: z.array(VignetteSchema).optional(),
    coinLines: CoinLinesSchema.optional(),
    surprises: z.array(SurpriseSchema).optional(),
    tutorials: z.array(TutorialSchema).optional(),
    thoughts: z.array(ThoughtSchema).optional(),
    journal: z.array(JournalDaySchema).optional(),
    journalNotes: z.array(JournalNoteSchema).optional(),
    memories: z.array(MemorySchema).optional(),
    dreams: z.array(DreamSchema).optional(),
    letterParts: LetterPartsSchema.optional(),
    arcs: z.array(ArcSchema).optional(),
    streetLines: z.array(StreetLineSchema).optional(),
    broadcasts: z.array(BroadcastSchema).optional(),
    night: NightSchema.optional(),
    asides: z.array(AsideSchema).optional(),
    kiosk: z.array(KioskLineSchema).optional(),
    homeObjects: z.array(HomeObjectSchema).optional(),
    circulars: z.array(CircularSchema).optional(),
    help: z.array(HelpHintSchema).optional(),
    trayLetters: z.array(TrayLetterSchema).optional(),
    doomsayers: z.array(DoomsayerSchema).optional(),
  })
  .strict();

export type FamilyNames = z.infer<typeof FamilyNamesSchema>;
export type PopulationNames = z.infer<typeof PopulationNamesSchema>;
export type District = z.infer<typeof DistrictSchema>;
export type ContentFile = z.infer<typeof ContentFileSchema>;
export type CitizenDef = z.infer<typeof CitizenSchema>;
export type LedgerOverride = z.infer<typeof LedgerOverrideSchema>;
export type DocType = z.infer<typeof DocTypeSchema>;
export type DocFieldDef = z.infer<typeof DocFieldSchema>;
export type Rule = z.infer<typeof RuleSchema>;
export type PetitionerLines = z.infer<typeof PetitionerLinesSchema>;
export type Personality = z.infer<typeof PersonalitySchema>;
export type NightContent = z.infer<typeof NightSchema>;
export type NightRoom = z.infer<typeof NightRoomSchema>;
export type NightHotspot = z.infer<typeof NightHotspotSchema>;
export type NightLock = z.infer<typeof NightLockSchema>;
export type Vignette = z.infer<typeof VignetteSchema>;
export type CoinLines = z.infer<typeof CoinLinesSchema>;
export type Surprise = z.infer<typeof SurpriseSchema>;
export type Tutorial = z.infer<typeof TutorialSchema>;
export type Thought = z.infer<typeof ThoughtSchema>;
export type JournalDay = z.infer<typeof JournalDaySchema>;
export type JournalNote = z.infer<typeof JournalNoteSchema>;
export type Memory = z.infer<typeof MemorySchema>;
export type Dream = z.infer<typeof DreamSchema>;
export type LetterParts = z.infer<typeof LetterPartsSchema>;
export type Arc = z.infer<typeof ArcSchema>;
export type StreetLine = z.infer<typeof StreetLineSchema>;
export type Broadcast = z.infer<typeof BroadcastSchema>;
export type Reactions = z.infer<typeof ReactionsSchema>;
export type Incidents = z.infer<typeof IncidentsSchema>;
export type Tone = (typeof TONES)[number];
export type ReactionOutcome = (typeof REACTION_OUTCOMES)[number];
export type Aside = z.infer<typeof AsideSchema>;
export type KioskLine = z.infer<typeof KioskLineSchema>;
export type HomeObject = z.infer<typeof HomeObjectSchema>;
export type Effects = z.infer<typeof EffectsSchema>;
export type Dialogue = z.infer<typeof DialogueSchema>;
export type AuthoredCase = z.infer<typeof AuthoredCaseSchema>;
export type AuthoredDoc = z.infer<typeof AuthoredDocSchema>;
export type DayScript = z.infer<typeof DaySchema>;
export type Call = z.infer<typeof CallSchema>;
export type Speaker = z.infer<typeof SpeakerSchema>;
export type Letter = z.infer<typeof LetterSchema>;
export type Poster = z.infer<typeof PosterSchema>;
export type Headline = z.infer<typeof HeadlineSchema>;
export type GameEvent = z.infer<typeof EventSchema>;
export type FeedGrammar = z.infer<typeof FeedGrammarSchema>;
export type AuthoredPost = z.infer<typeof PostSchema>;
export type Entity = z.infer<typeof EntitySchema>;
export type Chapter = z.infer<typeof ChapterSchema>;
export type Assertion = z.infer<typeof AssertionSchema>;
export type Card = z.infer<typeof CardSchema>;
export type Fiche = z.infer<typeof FicheSchema>;
export type ArchiveSection = z.infer<typeof ArchiveSectionSchema>;
export type TubeItem = z.infer<typeof TubeItemSchema>;
export type MapEdition = z.infer<typeof MapEditionSchema>;
export type MapFeature = z.infer<typeof MapFeatureSchema>;
export type Hand = z.infer<typeof HandSchema>;
export type Song = z.infer<typeof SongSchema>;
