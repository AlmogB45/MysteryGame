/**
 * Field comparison semantics, shared by the analyzer (truth), cross-reference (player findings)
 * and the error injector (generation), so all three agree on what "clerical" means.
 */
import { Rng } from '../rng/rng';
import {
  parseOfficial,
  compareDates,
  type GameDate,
  formatOfficial,
  daysInMonth,
} from '../calendar/calendar';

export function normalize(v: string): string {
  return v.trim().replace(/\s+/g, ' ').toLowerCase();
}

export function levenshtein(a: string, b: string): number {
  const m = a.length,
    n = b.length;
  const dp = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)] as number[]);
  for (let j = 0; j <= n; j++) (dp[0] as number[])[j] = j;
  for (let i = 1; i <= m; i++)
    for (let j = 1; j <= n; j++) {
      const row = dp[i] as number[],
        prev = dp[i - 1] as number[];
      row[j] = Math.min(
        (prev[j] as number) + 1,
        (row[j - 1] as number) + 1,
        (prev[j - 1] as number) + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
  return (dp[m] as number[])[n] as number;
}

/** True if b is a with exactly one pair of adjacent characters swapped. */
export function isAdjacentSwap(a: string, b: string): boolean {
  if (a.length !== b.length || a === b) return false;
  const diffs: number[] = [];
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) diffs.push(i);
  return (
    diffs.length === 2 &&
    diffs[1] === (diffs[0] as number) + 1 &&
    a[diffs[0] as number] === b[diffs[1] as number] &&
    a[diffs[1] as number] === b[diffs[0] as number]
  );
}

export type Difference = 'same' | 'clerical' | 'substantive';

// (Round 17: a deed's seller and witness are names; a slip in one is a slip of the pen like any other.)
const NAME_ATTRS = new Set([
  'name',
  'fatherName',
  'motherName',
  'recordedAs',
  'correctValue',
  'seller',
  'witness',
]);
const DATE_ATTRS = new Set(['birth', 'deathDate', 'expiry', 'issued', 'formDate', 'ceremonyDate']);

/** How two values of the same attribute differ. */
export function difference(attr: string, a: string, b: string): Difference {
  if (normalize(a) === normalize(b)) return 'same';
  if (NAME_ATTRS.has(attr)) {
    const na = normalize(a),
      nb = normalize(b);
    // Same first letter, small edit distance → a spelling slip.
    if (na[0] === nb[0] && levenshtein(na, nb) <= 2 && Math.abs(na.length - nb.length) <= 1)
      return 'clerical';
    return 'substantive';
  }
  if (attr === 'ledgerNo' || attr === 'cardNo') {
    // The right digits under the wrong district's letters is a copying slip (the Handbook's prefix table).
    const digits = (v: string) => v.trim().replace(/^[A-Z]{2}\s+/, '');
    if (
      attr === 'ledgerNo' &&
      /^[A-Z]{2}\s/.test(a.trim()) &&
      /^[A-Z]{2}\s/.test(b.trim()) &&
      digits(a) === digits(b)
    )
      return 'clerical';
    return isAdjacentSwap(a.trim(), b.trim()) ? 'clerical' : 'substantive';
  }
  if (DATE_ATTRS.has(attr)) {
    const da = parseOfficial(a),
      db = parseOfficial(b);
    if (!da || !db) return 'substantive';
    if (da.y === db.y && da.m === db.m) {
      const sa = String(da.d).padStart(2, '0'),
        sb = String(db.d).padStart(2, '0');
      if (isAdjacentSwap(sa, sb) || Math.abs(da.d - db.d) === 1) return 'clerical';
    }
    if (da.d === db.d && da.m === db.m && isAdjacentSwap(String(da.y), String(db.y))) return 'clerical';
    return 'substantive';
  }
  if (attr === 'address' || attr === 'newAddress' || attr === 'propertyAddress') {
    return levenshtein(normalize(a), normalize(b)) <= 1 ? 'clerical' : 'substantive';
  }
  return 'substantive';
}

export function dateValue(s: string): GameDate | null {
  return parseOfficial(s);
}

export function isBefore(a: string, b: GameDate): boolean {
  const d = parseOfficial(a);
  return !!d && compareDates(d, b) < 0;
}

// ---------------- error injection (generation side) ----------------

const VOWELS = 'aeiou';

/** A plausible misspelling: double/undouble a letter, swap two adjacent letters, change a vowel, or drop a letter. */
export function misspell(rng: Rng, name: string): string {
  const parts = name.split(' ');
  const idx = parts.length > 1 ? rng.int(0, parts.length - 1) : 0;
  let w = parts[idx] as string;
  if (w.length < 3) w = w + w[w.length - 1];
  else {
    const op = rng.int(0, 3);
    const i = rng.int(1, w.length - 2);
    if (op === 0 && w[i] === w[i + 1]) w = w.slice(0, i) + w.slice(i + 1);
    else if (op === 0) w = w.slice(0, i) + w[i] + w.slice(i);
    else if (op === 1) w = w.slice(0, i) + w[i + 1] + w[i] + w.slice(i + 2);
    else if (op === 3) w = w.slice(0, i) + w.slice(i + 1);
    else {
      const vi = [...w].findIndex((ch, k) => k > 0 && VOWELS.includes(ch));
      if (vi > 0) {
        const nv = VOWELS[(VOWELS.indexOf(w[vi] as string) + rng.int(1, 4)) % 5] as string;
        w = w.slice(0, vi) + nv + w.slice(vi + 1);
      } else w = w + 'e';
    }
  }
  parts[idx] = w;
  const out = parts.join(' ');
  return out === name ? name + 'e' : out;
}

/** Swap two adjacent differing digits in a ledger number (clerical transposition). */
export function transposeDigits(rng: Rng, no: string): string {
  const chars = [...no];
  const candidates: number[] = [];
  for (let i = 0; i < chars.length - 1; i++) {
    if (/\d/.test(chars[i] as string) && /\d/.test(chars[i + 1] as string) && chars[i] !== chars[i + 1])
      candidates.push(i);
  }
  if (!candidates.length) return no.replace(/\d$/, (d) => String((Number(d) + 1) % 10));
  const i = rng.pick(candidates);
  [chars[i], chars[i + 1]] = [chars[i + 1] as string, chars[i] as string];
  return chars.join('');
}

/** A date one day out (clerical). */
export function nudgeDate(rng: Rng, d: GameDate): GameDate {
  // Round 17: now and then the year's last two figures change places (358 → 385), also a slip of the pen.
  const ys = String(d.y);
  if (rng.chance(0.25) && ys.length === 3 && ys[1] !== ys[2])
    return { ...d, y: Number(ys[0]! + ys[2]! + ys[1]!) };
  const delta = rng.chance(0.5) ? 1 : -1;
  let day = d.d + delta;
  if (day < 1) day = 2;
  if (day > daysInMonth(d.y, d.m)) day = d.d - 1;
  return { ...d, d: day };
}

/** A clearly different date (substantive): years apart. */
export function farDate(rng: Rng, d: GameDate): GameDate {
  return { y: d.y + rng.pick([-9, -7, -5, 5, 6, 8]), m: rng.int(1, 12), d: rng.int(1, 28) };
}

export { formatOfficial };
