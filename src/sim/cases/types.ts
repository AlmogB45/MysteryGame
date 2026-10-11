/**
 * Case & document model shared by generation, analysis, cross-reference and the desk UI.
 */
import type { PortraitSpec } from '../../ui/portraitLayout';

export type Stamp = 'APPROVE' | 'AMEND' | 'REJECT' | 'REFER' | 'SEAL' | 'HERON';
export const BASIC_STAMPS: Stamp[] = ['APPROVE', 'AMEND', 'REJECT', 'REFER'];

export type FormCode = 'L-12' | 'R-3' | 'D-1' | 'P-4' | 'Q-9' | 'M-7' | 'RR-1' | 'STORY';

export interface StampMark {
  stamp: Stamp;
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
  /** A counterfeit seal (wrong lettering, one ring). */
  sealForged?: boolean;
  /** Free-text body (letters, memos, statements). */
  body?: string;
  /** Hidden layers. */
  uv?: { text: string; x: number; y: number }[];
  watermark?: 'heron';
  /** Overwritten digits revealed by the magnifier: field → what was underneath. */
  overwritten?: Record<string, string>;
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

export type IssueKind =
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
  | 'forged-seal';

export type Severity = 'clerical' | 'substantive' | 'restricted';

export interface Issue {
  kind: IssueKind;
  severity: Severity;
  /** Field references involved: `${docId}.${fieldKey}`, `ledger:${recordKey}.${field}`, `rule:${ruleId}`, `calendar`. */
  refs: string[];
  text: string;
  /** Restriction category (for REFER rules). */
  category?: string;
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
  /** Debug: what the generator intended. */
  intent: { outcome: Stamp; error: string | null };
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
  stamp: Stamp;
  correct: boolean;
  cited: number;
  expected: Stamp[];
  tag: string | null;
}
