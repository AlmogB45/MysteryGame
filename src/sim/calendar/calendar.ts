/**
 * Anselbury calendar: years A.L. (Anno Ledgeri). Ordinary months and weekdays.
 * Official format `2.III.388`; Upper Ostrel ("Garden") format `2 March, G.15`, where the Garden
 * year turns on the Quiet Morning (21 March) and G.1 began on 21.III.380.
 */

export interface GameDate {
  y: number;
  m: number; // 1-12
  d: number; // 1-31
}

export const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

export const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as const;

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'] as const;

/** Day 1 of the game. */
export const GAME_START: GameDate = { y: 388, m: 3, d: 2 };
/** The Quiet Morning: Remembrance Day and the turn of the Garden year. */
export const QUIET_MORNING = { m: 3, d: 21 } as const;
/** Upper Ostrel counts its years from its first spring (21.III.380 began G.1): March 388 is G.8 until the Quiet Morning. */
export const GARDEN_EPOCH_YEAR = 380;

export function isLeap(y: number): boolean {
  return y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0);
}

export function daysInMonth(y: number, m: number): number {
  if (m === 2) return isLeap(y) ? 29 : 28;
  return [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1] as number;
}

/** Days since 1.I.1 (ordinal 0). */
export function toOrdinal(date: GameDate): number {
  const y = date.y - 1;
  let n = y * 365 + Math.floor(y / 4) - Math.floor(y / 100) + Math.floor(y / 400);
  for (let m = 1; m < date.m; m++) n += daysInMonth(date.y, m);
  return n + date.d - 1;
}

export function fromOrdinal(n: number): GameDate {
  // Estimate year, then correct.
  let y = Math.floor(n / 365.2425) + 1;
  while (toOrdinal({ y, m: 1, d: 1 }) > n) y--;
  while (toOrdinal({ y: y + 1, m: 1, d: 1 }) <= n) y++;
  let rem = n - toOrdinal({ y, m: 1, d: 1 });
  let m = 1;
  while (rem >= daysInMonth(y, m)) {
    rem -= daysInMonth(y, m);
    m++;
  }
  return { y, m, d: rem + 1 };
}

export function addDays(date: GameDate, days: number): GameDate {
  return fromOrdinal(toOrdinal(date) + days);
}

export function diffDays(a: GameDate, b: GameDate): number {
  return toOrdinal(a) - toOrdinal(b);
}

export function compareDates(a: GameDate, b: GameDate): number {
  return toOrdinal(a) - toOrdinal(b);
}

export function sameDate(a: GameDate, b: GameDate): boolean {
  return a.y === b.y && a.m === b.m && a.d === b.d;
}

const START_ORD = toOrdinal(GAME_START);
// 2.III.388 is a Monday by fiat; weekday index 0 = Monday.
export function weekdayIndex(date: GameDate): number {
  return (((toOrdinal(date) - START_ORD) % 7) + 7) % 7;
}

export function weekday(date: GameDate): (typeof WEEKDAYS)[number] {
  return WEEKDAYS[weekdayIndex(date)] as (typeof WEEKDAYS)[number];
}

export function isSunday(date: GameDate): boolean {
  return weekdayIndex(date) === 6;
}

/** The epilogue is set a year later, on the next Remembrance Day. */
export const EPILOGUE_DATE: GameDate = { y: 389, m: 3, d: 21 };

/** Game day number (1-based) → date. Day 37 is the epilogue (21.III.389). */
export function dayToDate(day: number): GameDate {
  if (day >= 37) return EPILOGUE_DATE;
  return addDays(GAME_START, day - 1);
}

export function dateToDay(date: GameDate): number {
  return diffDays(date, GAME_START) + 1;
}

/** Whole years from `birth` to `on` (age). */
export function yearsBetween(birth: GameDate, on: GameDate): number {
  let years = on.y - birth.y;
  if (on.m < birth.m || (on.m === birth.m && on.d < birth.d)) years--;
  return years;
}

export function roman(m: number): string {
  return ROMAN[m - 1] as string;
}

export function formatOfficial(date: GameDate): string {
  return `${date.d}.${roman(date.m)}.${date.y}`;
}

/** Zero-padded official form used on printed slips: 02.III.388 */
export function formatOfficialPadded(date: GameDate): string {
  return `${String(date.d).padStart(2, '0')}.${roman(date.m)}.${date.y}`;
}

export function parseOfficial(text: string): GameDate | null {
  const m = /^\s*(\d{1,2})\.([IVX]+)\.(\d{1,4})\s*$/.exec(text);
  if (!m) return null;
  const month = ROMAN.indexOf(m[2] as (typeof ROMAN)[number]) + 1;
  if (month <= 0) return null;
  const d = Number(m[1]);
  const y = Number(m[3]);
  if (d < 1 || d > daysInMonth(y, month)) return null;
  return { y, m: month, d };
}

export function gardenYear(date: GameDate): number {
  const turned = date.m > QUIET_MORNING.m || (date.m === QUIET_MORNING.m && date.d >= QUIET_MORNING.d);
  return date.y - GARDEN_EPOCH_YEAR + (turned ? 1 : 0);
}

/** Upper Ostrel convention: `2 March, G.15`. */
export function formatGarden(date: GameDate): string {
  return `${date.d} ${MONTHS[date.m - 1]}, G.${gardenYear(date)}`;
}

export function formatLong(date: GameDate): string {
  return `${weekday(date)}, ${date.d} ${MONTHS[date.m - 1]} ${date.y}`;
}

export function formatShort(date: GameDate): string {
  return `${date.d} ${MONTHS[date.m - 1]}`;
}

const ORDINAL_WORDS = [
  'first',
  'second',
  'third',
  'fourth',
  'fifth',
  'sixth',
  'seventh',
  'eighth',
  'ninth',
  'tenth',
  'eleventh',
  'twelfth',
  'thirteenth',
  'fourteenth',
  'fifteenth',
  'sixteenth',
  'seventeenth',
  'eighteenth',
  'nineteenth',
  'twentieth',
  'twenty-first',
  'twenty-second',
  'twenty-third',
  'twenty-fourth',
  'twenty-fifth',
  'twenty-sixth',
  'twenty-seventh',
  'twenty-eighth',
  'twenty-ninth',
  'thirtieth',
  'thirty-first',
] as const;

/** The wife's habit: dates in words. "the second of March". */
export function formatWords(date: GameDate): string {
  return `the ${ORDINAL_WORDS[date.d - 1]} of ${MONTHS[date.m - 1]}`;
}

/** Game clock: minutes since midnight → "08:05". */
export function formatClock(minutes: number): string {
  const h = Math.floor(minutes / 60) % 24;
  const m = Math.floor(minutes % 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}
