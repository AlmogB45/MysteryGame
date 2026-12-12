/**
 * Per-run story details, derived from the save seed. Content reads them as `{@name}` template vars
 * (every template context includes them), so a replay can't be solved from memory: the Amber
 * mnemonic on Pim's blotter, the panel and row where Oske grieves (the Crimson code), the panel that
 * carries the family's names.
 */
import { Rng } from '../rng/rng';

export interface AmberRule {
  id: string;
  /** What Pim wrote on his blotter. */
  hint: string;
  /** The date entity the hint points at (must be known to work the code out). */
  dateEntity: string;
  code: string;
}

/** The Grey archive holds all three of these dates. */
export const AMBER_RULES: AmberRule[] = [
  { id: 'wren-dm', hint: 'AMB = bridge day, d then m', dateEntity: 'date.wren', code: '1411' },
  { id: 'wren-md', hint: 'AMB = bridge day, m then d', dateEntity: 'date.wren', code: '1114' },
  { id: 'fire-dm', hint: 'AMB = the fire, d then m', dateEntity: 'date.stides', code: '0312' },
  { id: 'lottery-dm', hint: 'AMB = Lottery day, d then m', dateEntity: 'date.lottery', code: '1801' },
];

const DIGIT_WORDS = ['nought', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
const NUMBER_WORDS = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty'];

export function numberWord(n: number): string {
  if (n < 20) return NUMBER_WORDS[n] ?? String(n);
  const t = TENS[Math.floor(n / 10)] ?? String(n);
  return n % 10 ? `${t}-${NUMBER_WORDS[n % 10]}` : t;
}

export interface WorldVars {
  amberRule: AmberRule;
  oskePanel: number;
  oskeRow: number;
  familyPanel: number;
  crimsonCode: string;
  /** After hours (Round 9): the number of Pim's last capsule (his drawer's three wheels). */
  pimCapsule: string;
  /** The number on the Deputy Registrar's door (and on the hook his key hangs from in the Lodge). */
  oskeRoom: string;
}

const cache = new Map<string, WorldVars>();

export function worldVars(seed: string): WorldVars {
  const hit = cache.get(seed);
  if (hit) return hit;
  const rng = new Rng(seed).fork('world-details');
  const amberRule = rng.pick(AMBER_RULES);
  // The Wall scene shows Panels 5–12 and 19–26.
  const oskePanel = rng.int(5, 12);
  const oskeRow = rng.int(11, 48);
  const familyPanel = rng.int(19, 26);
  // A fork of their own, so the codes above stay what they were for saves begun before Round 9.
  const night = new Rng(seed).fork('night-details');
  const pimCapsule = String(night.int(203, 896));
  const oskeRoom = String(night.int(11, 38));
  const v: WorldVars = { amberRule, oskePanel, oskeRow, familyPanel, crimsonCode: `${String(oskePanel).padStart(2, '0')}${String(oskeRow).padStart(2, '0')}`, pimCapsule, oskeRoom };
  cache.set(seed, v);
  return v;
}

function capitalise(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** The `{@…}` template vars for a seed. */
export function worldTemplateVars(seed: string): Record<string, string | number> {
  const w = worldVars(seed);
  return {
    amberHint: w.amberRule.hint,
    amberCode: w.amberRule.code,
    oskePanel: w.oskePanel,
    oskeRow: w.oskeRow,
    oskePanelWord: numberWord(w.oskePanel),
    oskeRowWord: numberWord(w.oskeRow),
    crimsonCode: w.crimsonCode,
    crimsonSpoken: capitalise(w.crimsonCode.split('').map((d) => DIGIT_WORDS[Number(d)]).join(', ')),
    oskePanelWordCap: capitalise(numberWord(w.oskePanel)),
    familyPanel: w.familyPanel,
    pimCapsule: w.pimCapsule,
    pimCapsuleSpaced: w.pimCapsule.split('').join(' · '),
    oskeRoom: w.oskeRoom,
  };
}

/** The real code for an archive section ('{@crimsonCode}' in content resolves per seed). */
export function sectionCode(seed: string, code: string | null): string | null {
  if (code === null) return null;
  const m = /^\{@(\w+)\}$/.exec(code.trim());
  if (!m) return code;
  return String(worldTemplateVars(seed)[m[1] as string] ?? code);
}
