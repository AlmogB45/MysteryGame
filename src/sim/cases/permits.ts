/**
 * Round 7: the window's everyday business is two papers — the bearer's Identity Booklet and one Permit.
 * Four kinds of permit, each on its own colour of card, each carrying its own condition printed along
 * its foot (docs/DESK_REDESIGN.md §13). The conditions as functions, shared by the thread (what a thread
 * from a permit's CONDITIONS says) and the analyzer (what is really wrong), so the two always agree.
 */
import { compareDates, diffDays, parseOfficial, type GameDate } from '../calendar/calendar';

export const PERMIT_FORMS = ['RP', 'WP', 'VP', 'PP', 'DR', 'DL'] as const;
export type PermitForm = (typeof PERMIT_FORMS)[number];

export function isPermitForm(form: string): form is PermitForm {
  return (PERMIT_FORMS as readonly string[]).includes(form);
}

/** The doc type of each permit. */
export const PERMIT_DOC: Record<PermitForm, string> = {
  RP: 'permit_residence',
  WP: 'permit_work',
  VP: 'permit_visit',
  PP: 'permit_provision',
  // Round 16: a property sale, recorded on a deed (Law 7).
  DR: 'permit_property',
  // Round 17 (D-089): a dog, registered to its owner; the breed must not be on the Board's list.
  DL: 'permit_dog',
};

/** The day each kind first comes to the window (one new paper at a time). */
export const PERMIT_FROM_DAY: Record<PermitForm, number> = { RP: 1, WP: 2, VP: 3, PP: 4, DR: 10, DL: 6 };

/** Work: the bearer must be this old on the day of issue. */
export const WORK_MIN_AGE = 16;
/** Visitation: a visit may last this many days at most (from the first day to the last, inclusive). */
export const VISIT_MAX_DAYS = 14;

/** What a permit's printed condition checks. */
export type ConditionCheck = 'from-district' | 'own-district' | 'min-age' | 'visit-length' | 'breed';

/** Round 17: the Board of Health's list of dangerous dogs (no licence), and breeds it has no quarrel with. */
export const BANNED_BREEDS = [
  'Kessmoor Pit Hound',
  'Saltmere Ratter',
  'Ostrel Bull-Terrier',
  'Fennick Marsh Wolf',
];
export const LAWFUL_BREEDS = [
  'Corrow Spaniel',
  'Hallow Collie',
  'Varrow Lurcher',
  'Whippet',
  'Mongrel',
  'Dachshund',
  'Terrier (other)',
  'Sheepdog',
];

/** Is a breed on the Board's list? Spelling as printed, case aside. */
export function bannedBreed(breed: string): boolean {
  const b = breed.trim().toLowerCase();
  return BANNED_BREEDS.some((x) => x.toLowerCase() === b);
}

/** The permit entry a condition governs: the one a contest from a thread to CONDITIONS is about. */
export function governedKey(check: ConditionCheck): string | null {
  return check === 'from-district'
    ? 'from'
    : check === 'own-district'
      ? 'district'
      : check === 'visit-length'
        ? 'expiry'
        : check === 'breed'
          ? 'breed'
          : null;
}

/** Whole years of age on a day. */
export function ageOn(birth: GameDate, on: GameDate): number {
  let age = on.y - birth.y;
  if (on.m < birth.m || (on.m === birth.m && on.d < birth.d)) age--;
  return age;
}

/** Days from one date to another, counting both (1.III to 14.III is 14 days). */
export function visitDays(from: GameDate, until: GameDate): number {
  return diffDays(until, from) + 1;
}

/** Is a visit too long? Null when either date can't be read. */
export function visitTooLong(
  fromText: string,
  untilText: string,
  max = VISIT_MAX_DAYS,
): { days: number; tooLong: boolean } | null {
  const a = parseOfficial(fromText);
  const b = parseOfficial(untilText);
  if (!a || !b) return null;
  const days = compareDates(b, a) < 0 ? 0 : visitDays(a, b);
  return { days, tooLong: days > max };
}

/** Streets moved from Ostrel to Hallow Junction in the redraw of 380 (a booklet from before says Ostrel). */
const BOUNDARY_STREETS = ['Sallow Street', 'Towpath'];

/**
 * The redraw of 380: a booklet issued before it says Ostrel for Sallow Street and the Towpath; a permit
 * issued since says Hallow Junction. The same place (the Handbook's Exceptions say so).
 */
export function boundaryExplained(a: string, b: string, address: string): boolean {
  const pair = [a.trim().toLowerCase(), b.trim().toLowerCase()].sort().join('|');
  return pair === 'hallow junction|ostrel' && BOUNDARY_STREETS.some((s) => address.includes(s));
}

/** Is the bearer under age? Null when the date can't be read. */
export function underAge(
  birthText: string,
  today: GameDate,
  min = WORK_MIN_AGE,
): { age: number; under: boolean } | null {
  const b = parseOfficial(birthText);
  if (!b) return null;
  const age = ageOn(b, today);
  return { age, under: age < min };
}

/**
 * What a petitioner is asking for, in one plain line (the ticket on the counter): the permit's purpose
 * from its own entries, so the clerk knows what is wanted before he reads a word of the papers.
 */
/**
 * Round 16: the same request as the person at the window says it, after their greeting (the tag on the counter
 * is gone): plain enough to act on, in their own voice.
 */
export function requestSpeech(form: string, v: Record<string, string>): string {
  switch (form) {
    case 'RP':
      return `So: I'm moving from ${v.from ?? '?'} to ${v.newAddress ? `${v.newAddress}, ` : ''}${v.to ?? '?'}.`;
    case 'WP':
      return `So: work, as ${/^[aeiou]/i.test(v.trade ?? '') ? 'an' : 'a'} ${(v.trade ?? 'worker').toLowerCase()}, for ${v.employer ?? '?'}.`;
    case 'VP':
      return `So: a visit to ${v.host ? `${v.host}, in ` : ''}${v.visiting ?? '?'}, from ${v.from ?? '?'} to ${v.expiry ?? '?'}.`;
    case 'PP':
      return `So: rations, drawn in ${v.district ?? '?'}, for a household of ${v.household ?? '?'}.`;
    case 'DR':
      return `So: the house at ${v.propertyAddress ?? '?'}, ${v.district ?? '?'}. Bought from ${v.seller ?? '?'}.`;
    case 'DL':
      return `So: a licence for my dog, ${v.dogName ?? '?'}. ${/^[aeiou]/i.test(v.breed ?? '') ? 'An' : 'A'} ${v.breed ?? '?'}.`;
    // The authored forms (story cases): the form's own entries, said plainly, after whatever story they tell.
    case 'L-12':
      return `So: a correction, to the entry for ${v.name ?? '?'}. ${v.field ?? 'The entry'}: the book has ${v.recordedAs ?? '?'}; it should be ${v.correctValue ?? '?'}.`;
    case 'R-3':
      return `So: I'm moving from ${v.address ?? '?'} to ${v.newAddress ?? '?'}, ${v.newDistrict ?? '?'}.`;
    case 'D-1':
      return `So: a death to register. ${v.name ?? '?'}, on ${v.deathDate ?? '?'}, at ${v.deathPlace ?? '?'}.`;
    case 'P-4':
      return `So: my Provision Card, ${v.cardNo ?? '?'}. I'd like it made good.`;
    case 'Q-9':
      return `So: an inquiry, for ${v.lostName ?? '?'}. ${sentence((v.request ?? '?').replace(/^Place\b/, 'The place'))}`;
    case 'M-7':
      return `So: a marriage to register. ${v.nameA ?? '?'} and ${v.nameB ?? '?'}, on ${v.ceremony ?? '?'}.`;
    case 'RR-1':
      return `So: ${v.name ?? '?'}, on the Wall, is ${v.given ?? '?'}. Claimed by ${v.claimant ?? '?'}.`;
    default:
      return '';
  }
}

/** A form's entry said aloud: ends with a full stop. */
function sentence(s: string): string {
  const x = s.trim();
  return /[.!?]$/.test(x) ? x : `${x}.`;
}

export function requestLine(form: string, v: Record<string, string>): string {
  switch (form) {
    case 'RP':
      return `To move from ${v.from ?? '?'} to ${v.newAddress ? `${v.newAddress}, ` : ''}${v.to ?? '?'}.`;
    case 'WP':
      return `To work as ${/^[aeiou]/i.test(v.trade ?? '') ? 'an' : 'a'} ${(v.trade ?? 'worker').toLowerCase()} for ${v.employer ?? '?'}.`;
    case 'VP':
      return `To visit ${v.host ? `${v.host} in ` : ''}${v.visiting ?? '?'}, ${v.from ?? '?'} to ${v.expiry ?? '?'}.`;
    case 'PP':
      return `To draw rations in ${v.district ?? '?'} for a household of ${v.household ?? '?'}.`;
    case 'DR':
      return `To register the purchase of ${v.propertyAddress ?? '?'}, ${v.district ?? '?'}, from ${v.seller ?? '?'}.`;
    case 'DL':
      return `To license a dog, ${v.dogName ?? '?'} (${v.breed ?? '?'}).`;
    default:
      return '';
  }
}
