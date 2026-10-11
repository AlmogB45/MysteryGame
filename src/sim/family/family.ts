/**
 * The player-named family: derived ages/dates and the template context.
 * Ages are deterministic from the seed so a save reproduces the same headstone.
 */
import { Rng } from '../rng/rng';
import { GAME_START, type GameDate, yearsBetween } from '../calendar/calendar';
import type { FamilyConfig } from '../state';
import type { PersonCtx, TemplateContext } from '../../content/template';
import { worldTemplateVars } from '../world/worldvars';

export interface FamilyDates {
  protagonistBirth: GameDate;
  spouseBirth: GameDate;
  marriage: GameDate;
  childBirths: GameDate[];
  /** Date the Ostrel Ledger records the wife and children dead (St. Ide's fire). */
  recordedDeath: GameDate;
  /** Date the Heron Register records the protagonist dead. */
  protagonistRecordedDeath: GameDate;
}

/** Eldest-first birth years for 1–3 children, all young at the Quieting (372). */
const CHILD_YEAR_PLANS: Record<number, number[][]> = {
  1: [[364], [365], [364]],
  2: [
    [364, 367],
    [365, 368],
    [364, 368],
  ],
  3: [
    [364, 367, 370],
    [365, 367, 370],
    [364, 366, 369],
  ],
};

export function familyDates(seed: string, family: FamilyConfig): FamilyDates {
  const rng = new Rng(seed).fork('family');
  const n = Math.max(1, Math.min(3, family.children.length));
  const plan = rng.pick(CHILD_YEAR_PLANS[n] as number[][]);
  const day = () => ({ m: rng.int(1, 12), d: rng.int(1, 28) });
  const protagonistBirth = { y: rng.int(342, 344), ...day() };
  const spouseBirth = { y: rng.int(344, 346), ...day() };
  const marriage = { y: 363, m: rng.int(4, 9), d: rng.int(1, 28) };
  const childBirths = family.children.map((_, i) => ({ y: plan[i] ?? 364 + i * 3, ...day() }));
  return {
    protagonistBirth,
    spouseBirth,
    marriage,
    childBirths,
    recordedDeath: { y: 372, m: 12, d: 3 },
    protagonistRecordedDeath: { y: 372, m: 11, d: 30 },
  };
}

export function buildTemplateContext(
  seed: string,
  family: FamilyConfig,
  flags?: Record<string, unknown>,
  vars?: Record<string, string | number>,
): TemplateContext {
  const dates = familyDates(seed, family);
  const person = (given: string, sex: 'm' | 'f', birth: GameDate): PersonCtx => ({
    given,
    sex,
    born: birth.y,
    age: yearsBetween(birth, GAME_START),
  });
  return {
    protagonist: person(family.protagonist, 'm', dates.protagonistBirth),
    spouse: person(family.spouse, 'f', dates.spouseBirth),
    surname: family.surname,
    maiden: family.maiden,
    children: family.children.map((c, i) => person(c.given, c.sex, dates.childBirths[i] as GameDate)),
    flags,
    vars: { ...worldTemplateVars(seed), ...vars },
  };
}
