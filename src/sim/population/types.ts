import type { GameDate } from '../calendar/calendar';
import type { Sex } from '../state';

export type Clearance = 'grey' | 'amber' | 'crimson' | 'heron';
export const CLEARANCE_ORDER: Clearance[] = ['grey', 'amber', 'crimson', 'heron'];

/** Staged Quieting events used to record the selected as dead. */
export type StagedEvent = 'wren' | 'stides' | 'lottery' | 'train' | 'corrow';

export interface Citizen {
  id: string;
  given: string;
  surname: string;
  sex: Sex;
  birth: GameDate;
  district: string;
  street: string;
  houseNo: number;
  flat: number | null;
  postal: string;
  occupation: string;
  householdId: string;
  spouseId: string | null;
  parentIds: string[];
  childIds: string[];
  /** Married women: surname before marriage. */
  maiden: string | null;
  feverIndex: number; // 0 (resistant, "Pure") … 4
  /** What is actually true. */
  truth: 'alive' | 'dead' | 'upper';
  trueDeath: GameDate | null;
  trueDeathCause: string | null;
  /** Murmur kiosk handle. */
  handle: string;
  /** Seed for the portrait compositor. */
  portrait: number;
  /** Authored role id (story characters). */
  story: string | null;
  selection: { event: StagedEvent; reason: 'pure' | 'guardian' | 'trade' | 'corrupt' } | null;
}

export interface LedgerRecord {
  key: string;
  register: 'civic' | 'heron';
  citizenId: string;
  ledgerNo: string;
  given: string;
  surname: string;
  sex: Sex;
  birth: GameDate;
  district: string;
  address: string;
  postal: string;
  occupation: string;
  status: 'alive' | 'dead';
  deathDate: GameDate | null;
  deathCause: string | null;
  deathPlace: string | null;
  /** Remembrance (Closed Records) file. */
  qclass: boolean;
  clearance: Clearance;
  maiden: string | null;
  spouseNo: string | null;
  feverIndex: number | null;
  notes: string[];
}

export interface Household {
  id: string;
  district: string;
  street: string;
  houseNo: number;
  postal: string;
  memberIds: string[];
}

export interface Population {
  seed: string;
  citizens: Citizen[];
  byId: Map<string, Citizen>;
  households: Household[];
  records: LedgerRecord[];
  recordsByCitizen: Map<string, LedgerRecord[]>;
  recordsByNo: Map<string, LedgerRecord[]>;
}
