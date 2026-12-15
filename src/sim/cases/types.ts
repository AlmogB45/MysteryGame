/**
 * Case & document model shared by generation, analysis, cross-reference and the desk UI.
 */
import type { PortraitSpec } from '../../ui/portraitLayout';

export type Stamp = 'APPROVE' | 'AMEND' | 'REJECT' | 'REFER' | 'SEAL' | 'HERON';
export const BASIC_STAMPS: Stamp[] = ['APPROVE', 'AMEND', 'REJECT', 'REFER'];

/** Request forms (the story's papers) and, from Round 7, the four permits of everyday business. */
export type FormCode =
  'L-12' | 'R-3' | 'D-1' | 'P-4' | 'Q-9' | 'M-7' | 'RR-1' | 'STORY' | 'RP' | 'WP' | 'VP' | 'PP' | 'DR' | 'DL';

export interface StampMark {
  stamp: Stamp;
  /** Round 2: the clerk's stamp that made it (SO RECORDED / CONTESTED / the Heron Seal). */
  action?: 'RECORD' | 'CONTEST' | 'TRAY' | 'HERON';
  /** How hard it came down (0.7 … 1.15): bigger, darker spread. */
  pressure?: number;
  x: number;
  y: number;
  rot: number;
  /** Ink load of the impression (0.5 faint … 1 full). */
  ink?: number;
  /** Seed for the impression's speckle/gaps. */
  seed?: number;
}

/** A document instance on the desk. Field values are display strings (possibly erroneous). */
export interface Doc {
  /** Something he might put in his coat (the pocket day): the flag it sets (`pocketed:<key>`). */
  pocket?: string;
  id: string;
  type: string;
  title?: string;
  /** role → citizen id (whose attributes the fields describe). */
  roles: Record<string, string>;
  values: Record<string, string>;
  /** Form revision for forms (printed in the header). */
  revision?: number;
  /** Seal present (certificates, permits). */
  sealed?: boolean;
  /** Portrait on ID booklets. */
  photo?: PortraitSpec & { hair: number; clothes: number };
  /** Whose face the photograph actually shows (when it is not the subject's). */
  photoOf?: string;
  /**
   * Round 18 (D-092): the photograph torn out of the booklet (`missing`), or taken out and put back (`resealed`: the
   * Hall's dry-stamp ring, which runs from the photograph onto the page, no longer meets).
   */
  photoState?: 'missing' | 'resealed';
  /** Round 18 (D-093): a paper the bearer keeps in their pocket until the clerk ASKs for it (a notice's demand). */
  held?: boolean;
  /** Round 18: a notice's one word, rubber-stamped on its slip (ASK, CONTEST, TRAY, LOOK UP, ALLOWED). */
  verb?: string;
  /** Drawn portrait art for the photograph (a story character whose face at the window is drawn, not assembled). */
  photoKey?: string;
  /** A counterfeit seal (wrong lettering, one ring). */
  sealForged?: boolean;
  /**
   * Round 17 (D-086): the paper itself is false. Crude kinds anyone can see (a crayon drawing, VERY OFFICIAL, a beer
   * mat, a duck for an emblem); careful kinds only a comparison with the specimen shows (a letter wrong in the
   * heading, the band a shade off, another permit's emblem, the wrong typewriter); invisible kinds only an instrument
   * shows (the loupe's microprint, the reagent's ink).
   */
  forgery?: {
    kind: ForgeryKind;
    header?: string;
    /** The entry washed out and written again (the reagent's kind). */ field?: string;
  };
  /** Free-text body (letters, memos, statements). */
  body?: string;
  /** Hidden layers. */
  uv?: { text: string; x: number; y: number; size?: number; angle?: number }[];
  watermark?: 'heron';
  /** Overwritten digits revealed by the magnifier: field → what was underneath. */
  overwritten?: Record<string, string>;
  /** Cancelled by its office: VOID in UV ink (Round 14). */
  voided?: boolean;
  /** Round 16: a deed's seller, as the Ledger has them (set when the deed is drawn up; shown once looked up). */
  sellerStatus?: 'owner' | 'elsewhere' | 'unknown';
  /** Round 16: what the clerk has looked up at the terminal for this paper this case (`seller`). */
  checked?: string[];
  /** Which lights the clerk has held this paper under, this case (Round 14; not saved). */
  lit?: ('lamp' | 'uv' | 'loupe')[];
  /** Round 17: entries the reagent has been dropped on (the ink test answers only for them). */
  tested?: string[];
  /** Carbon impression recoverable by scrubbing. */
  carbon?: string;
  ink?: 'pilcher' | 'verdigris' | 'pencil';
  typeface?: 'imperial' | 'vale';
  signature?: { name: string; hand: string };
  stamps: StampMark[];
  /** Story/collection metadata. */
  entities?: string[];
  noteTitle?: string;
  /** Not part of the request (e.g. ledger extract printed by the player). */
  reference?: boolean;
  /** Stays on the desk across cases (tube deliveries, story papers). */
  persistent?: boolean;
  /** An image clipped to the paper. */
  image?: string;
  beat?: string;
  beatOn?: 'arrive' | 'hand';
  imageOverlay?: { text: string; x: number; y: number; size: number; face: string; color: string }[];
}

export type ForgeryKind =
  | 'crayon'
  | 'very-official'
  | 'beermat'
  | 'duck'
  | 'header-typo'
  | 'band-shade'
  | 'wrong-emblem'
  | 'typeface'
  | 'microprint'
  | 'ink';
export const CRUDE_FORGERIES: ForgeryKind[] = ['crayon', 'very-official', 'beermat', 'duck'];
export const CAREFUL_FORGERIES: ForgeryKind[] = ['header-typo', 'band-shade', 'wrong-emblem', 'typeface'];

export type IssueKind =
  | 'demand-missing'
  | 'notice-tray'
  | 'clerical'
  | 'identity'
  | 'expired'
  | 'revision'
  | 'unsealed'
  | 'missing-doc'
  | 'permit'
  | 'unsupported'
  | 'double-death'
  | 'death-before-birth'
  | 'ledger-dead'
  | 'qclass'
  | 'already-married'
  | 'underage'
  | 'backdated'
  | 'address'
  | 'not-kin'
  | 'heron-paper'
  | 'photo'
  | 'forged-seal'
  /** A place on a paper that is on no map of Anselbury (the Handbook's map). */
  | 'unknown-place'
  /** A request a sanction in the Handbook forbids (born in the barred years, of the barred district). */
  | 'barred'
  /** A Visitation Permit for longer than a visit may last. */
  | 'visit-long'
  /** The Closing Act (day 5): the booklet carries a number the Ledger closed in the Quieting (a dead person's). */
  | 'host-dead'
  /** The census drive (days 22–27): a Provision Permit for more people than the census counted. */
  | 'census'
  /** Round 14: a figure on a permit written over (raking light shows it): void if altered. */
  | 'altered'
  /** Round 14: a permit its office cancelled, VOID in violet ink only the UV bulb shows. */
  | 'void'
  /** Round 14: a permit dated to run past the bearer's booklet. */
  | 'outlasts'
  /** Round 14: a permit into a district a notice has closed (the Varrow quarantine). */
  | 'quarantine'
  /** Round 16: a deed whose seller the Ledger does not know, or shows living elsewhere; unwitnessed; dated after today. */
  | 'deed-unknown'
  | 'deed-not-owner'
  | 'deed-unwitnessed'
  | 'deed-postdated'
  | 'forged'
  | 'dog-banned';

export type Severity = 'clerical' | 'substantive' | 'restricted';

export interface Issue {
  kind: IssueKind;
  severity: Severity;
  /** Field references involved: `${docId}.${fieldKey}`, `ledger:${recordKey}.${field}`, `rule:${ruleId}`, `calendar`. */
  refs: string[];
  text: string;
  /** Restriction category (for REFER rules). */
  category?: string;
  /** The field a correction slip must circle: `${docId}.${fieldKey}` or `face`. */
  wrong?: string;
  /** Other fields that are equally at fault (e.g. either side of a mismatched date). */
  alsoWrong?: string[];
  /** The true value (null: a fault with no value, like a missing seal). */
  truth?: string | null;
  /** Attribute used to compare a chosen value with the truth. */
  truthAttr?: string;
  /** Answering "— none" (no such thing) is as true as `truth`. */
  orNone?: boolean;
  /** What proves it: doc ids, `ledger:<citizenId>`, `calendar`, `rule:<id>`, `face`, `notice`, `note:<entityId>`. */
  sources?: string[];
}

export interface Petitioner {
  citizenId: string;
  portrait: PortraitSpec & { hair: number; clothes: number };
  /** Named portrait asset (portrait.oske …) for story characters. */
  portraitKey?: string;
  name: string;
  greet: string;
  purpose: string;
  ask: string[];
  after: Partial<Record<Stamp, string>>;
  /** Lines written for this person and this fault (Round 13): said whatever the tone of the day. */
  own?: Partial<Record<Stamp, string>>;
  /** Personality id (procedural petitioners). */
  personality?: string;
  /** Crowns left on the counter after a correct, favourable verdict. */
  tip?: number;
  /** Crowns offered under the papers. */
  bribe?: number;
  /** What they say when the bribe is offered. */
  bribeLine?: string;
}

export interface CaseEffects {
  flags?: Record<string, boolean | number | string>;
  standing?: number;
  scrutiny?: number;
  money?: number;
  relationship?: Record<string, number>;
  call?: string;
  toast?: string;
  learn?: string[];
  note?: string;
}

export interface Case {
  id: string;
  day: number;
  form: FormCode;
  subjectId: string;
  /** Role → citizen id for the people in the case. */
  people: Record<string, string>;
  docs: Doc[];
  petitioner: Petitioner | null;
  /** Expected verdicts (any is correct) and the analysis behind them. */
  expected: Stamp[];
  issues: Issue[];
  /** Narrative tags per acceptable verdict (contradicting memos). */
  tags: Partial<Record<Stamp, string>>;
  authored: string | null;
  tutorial: string[];
  onStamp: Partial<Record<Stamp | 'any', CaseEffects>>;
  /** Ledger records involved (for the terminal and analysis). */
  ledgerKeys: string[];
  anyFindingCounts?: boolean;
  learn?: string[];
  /** Innocent mismatches planted on purpose (married name, the 380 boundary…), for tests and debug. */
  herrings?: string[];
  /** Debug: what the generator intended. */
  intent: { outcome: Stamp; error: string | null };
  /**
   * Round 18 (D-093): a notice demands a paper of this bearer. `has`: they carry it (a `held` doc until ASKed);
   * `asked`: the clerk has asked for it this visit.
   */
  demand?: { ruleId: string; paper: string; has: boolean; asked: boolean };
  /** A petitioner with a story of their own (content/dialogue/vignettes.yaml). */
  vignette?: string;
  /** His pencil in the margin once it is decided, by ruling (or `any`). */
  thought?: Partial<Record<Stamp | 'any', string>>;
  /** A card for the evening board, left whatever is decided. */
  note?: { title: string; text: string };
}

export interface Finding {
  id: string;
  caseId: string;
  refs: string[];
  text: string;
  kind: IssueKind | 'mismatch';
  /** Matches an issue the verdict depends on. */
  relevant: boolean;
}

export interface Verdict {
  caseId: string;
  /** What the clerk did. */
  action: import('./verdict').Action;
  /** The correction slip attached to a contest. */
  slip: import('./slip').CorrectionSlip | null;
  /** How the slip scored (contests only). */
  slipResult: import('./slip').SlipResult | null;
  /** The ruling the action stands for (story effects, tags). */
  stamp: Stamp;
  correct: boolean;
  cited: number;
  expected: Stamp[];
  tag: string | null;
}
