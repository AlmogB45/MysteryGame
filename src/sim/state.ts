/**
 * Serializable game state. Everything the save file stores lives here.
 * The population is NOT stored: it is regenerated from `seed`, then `amendments` are re-applied.
 */
import { TUNING } from './tuning';

export type Sex = 'm' | 'f';

export interface FamilyConfig {
  surname: string;
  maiden: string;
  protagonist: string;
  spouse: string;
  children: { given: string; sex: Sex }[];
}

export type Phase =
  | 'prologue'
  | 'morning'
  | 'shift'
  | 'evening'
  | 'resolution'
  | 'reunion'
  | 'epilogue'
  | 'credits';

export interface Meters {
  standing: number;
  scrutiny: number;
  money: number;
  fatigue: number;
  health: number;
}
export type MeterName = keyof Meters;

export type FlagValue = boolean | number | string;

export interface NotebookItem {
  /** Stable id: `doc:<caseId>:<docId>`, `post:<id>`, `fiche:<id>`, `letter:<id>`, `song:<id>`, `finding:<id>`, `map:<id>`. */
  id: string;
  kind: 'document' | 'post' | 'fiche' | 'letter' | 'song' | 'finding' | 'map' | 'photo' | 'note';
  title: string;
  /** Short text shown on the pinned card. */
  summary: string;
  day: number;
  /** Entity ids this item teaches (knowledge graph). */
  entities: string[];
}

export interface PinboardState {
  pins: Record<string, { x: number; y: number }>;
  strings: [string, string][];
}

export interface AssertionFill {
  fills: Record<string, string>; // slot key -> entity id
  confirmed: boolean;
  confirmedDay?: number;
  /** Supplied by an "assist" beat rather than deduced. */
  assisted?: boolean;
}

export interface QueryLogEntry {
  day: number;
  minute: number;
  query: string;
  restricted: boolean;
  qclass: boolean;
}

export interface AccessLogEntry {
  day: number;
  section: 'grey' | 'amber' | 'crimson' | 'heron';
  drawer: string;
  authorized: boolean;
  falsified: boolean;
}

export interface TubeRequest {
  itemId: string;
  requestedDay: number;
  requestedMinute: number;
  /** Absolute game minute (day*1440 + minute) when it lands in the tube basket. */
  arrivesAt: number;
  delivered: boolean;
}

export interface LedgerAmendment {
  day: number;
  citizenId: string;
  field: string;
  from: string;
  to: string;
  by: 'player' | 'story';
  /** 'plan:<day>' for Ledger slips introduced while planning a day (re-planning replaces them). */
  source?: string;
}

export interface CaseRecord {
  caseId: string;
  stamp: string;
  correct: boolean;
  findings: string[];
  tags: string[];
}

export interface DayReport {
  day: number;
  processed: number;
  correct: number;
  wrong: number;
  quota: number;
  pay: number;
  penalties: number;
  standingDelta: number;
  cases: CaseRecord[];
  expenses: Record<string, number>;
  notes: string[];
  /** Coins left by petitioners, bribes pocketed, clean-run bonuses. */
  tips?: number;
  bribes?: number;
  streakBonus?: number;
  bestStreak?: number;
}

export interface FeedState {
  deleted: string[];
  /** Day each deletion happened (for tombstone dates). */
  deletedOn?: Record<string, number>;
  recovered: string[];
  viewedAuthors: string[];
  viewedPosts: string[];
  pinned: string[];
  leaked: string[];
}

export interface ArchiveState {
  codesKnown: string[]; // sections the player has successfully opened
  officialClearance: 'grey' | 'amber' | 'crimson' | 'heron';
  accessLog: AccessLogEntry[];
  tube: TubeRequest[];
  canFalsifyLog: boolean;
  fichesViewed: string[];
}

export interface BudgetChoice {
  coal: boolean;
  rations: boolean;
  medicine: boolean;
  extras: string[];
}

export interface Act5State {
  routes: ('paper' | 'cart' | 'exposure')[];
  heronStamp: boolean;
  forgery: { attempted: boolean; score: number; passed: boolean; checks: Record<string, boolean> } | null;
  cart: { day: number; cart: string; crate: string; paid: boolean } | null;
  leak: { day: number; items: string[]; posted: boolean; deleted: boolean } | null;
  results: Record<string, 'success' | 'failure' | 'pending'>;
}

export interface GameState {
  version: number;
  seed: string;
  family: FamilyConfig;
  day: number;
  phase: Phase;
  meters: Meters;
  flags: Record<string, FlagValue>;
  unlockedTools: string[];
  knowledge: string[];
  notebook: NotebookItem[];
  pinboard: PinboardState;
  assertions: Record<string, AssertionFill>;
  feed: FeedState;
  archive: ArchiveState;
  queryLog: QueryLogEntry[];
  relationships: Record<string, number>;
  allies: string[];
  collections: string[];
  amendments: LedgerAmendment[];
  history: DayReport[];
  lettersRead: string[];
  choices: Record<string, string>;
  budget: BudgetChoice;
  daysInDebt: number;
  /** Items pocketed from the desk today (can be lost in a search). */
  pocketed: string[];
  act5: Act5State;
  /** Count of game-overs (for flavour + stats). */
  setbacks: number;
  /** The evening journal, one entry a night (state v2). */
  journal: { day: number; text: string }[];
  /** Letters he wrote and couldn't send; one may go up the hill in Act V (state v2). */
  unsent: { day: number; text: string; delivered: boolean }[];
}

export const STATE_VERSION = 2;

export function defaultFamily(): FamilyConfig {
  return {
    surname: 'Halloran',
    maiden: 'Vey',
    protagonist: 'Edmund',
    spouse: 'Margit',
    children: [
      { given: 'Ada', sex: 'f' },
      { given: 'Tomas', sex: 'm' },
    ],
  };
}

export function createInitialState(seed: string, family: FamilyConfig): GameState {
  return {
    version: STATE_VERSION,
    seed,
    family,
    day: 1,
    phase: 'prologue',
    meters: { ...TUNING.start },
    flags: {},
    unlockedTools: [],
    knowledge: [],
    notebook: [],
    pinboard: { pins: {}, strings: [] },
    assertions: {},
    feed: { deleted: [], recovered: [], viewedAuthors: [], viewedPosts: [], pinned: [], leaked: [] },
    archive: {
      codesKnown: ['grey'],
      officialClearance: 'grey',
      accessLog: [],
      tube: [],
      canFalsifyLog: false,
      fichesViewed: [],
    },
    queryLog: [],
    relationships: {},
    allies: [],
    collections: [],
    amendments: [],
    history: [],
    lettersRead: [],
    choices: {},
    budget: { coal: true, rations: true, medicine: false, extras: [] },
    daysInDebt: 0,
    pocketed: [],
    act5: { routes: [], heronStamp: false, forgery: null, cart: null, leak: null, results: {} },
    setbacks: 0,
    journal: [],
    unsent: [],
  };
}
