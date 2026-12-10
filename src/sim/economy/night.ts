/**
 * The night: paying for rent, coal, rations, medicine and extras; warmth, hunger, sleep and health;
 * debt and the conditions that end a run (reassignment, collapse, eviction).
 */
import { TUNING } from '../tuning';
import type { BudgetChoice, GameState } from '../state';

export interface Extra {
  id: string;
  label: string;
  cost: number;
  /** Shown only when this condition holds (evaluated by the caller). */
  if?: string;
  /** The evening's question, and its two answers (Round 8: asked once, as a choice). */
  ask?: string;
  yes?: string;
  no?: string;
  effects: { relationship?: Record<string, number>; health?: number; flags?: Record<string, boolean | number | string> };
}

/** Optional purchases offered on the budget screen (some appear only with story conditions). */
export const EXTRAS: Extra[] = [
  {
    id: 'linctus.teo',
    label: "Sallow's Linctus for Teo",
    ask: "Through the wall, Teo Harrowgate's cough, the deep kind. Sallow's Linctus is five crowns at the chemist on Coalgate, and Wynn has asked once already and will not ask again.",
    yes: 'Buy it for Teo',
    no: 'Not tonight',
    cost: TUNING.costs.linctus,
    if: 'flag:wynnAskedLinctus',
    effects: { relationship: { wynn: 2, teo: 1 }, flags: { helpedTeo: true } },
  },
  {
    id: 'coal.wynn',
    label: 'Half a hundredweight of coal for Wynn',
    ask: "Wynn's stove has been cold three nights; he can tell by the frost on her side of the landing window. The coalman will leave half a hundredweight at her door for three crowns, and not say who paid.",
    yes: 'Pay the coalman',
    no: 'Leave it',
    cost: 3,
    if: 'flag:metWynn&day>=9',
    effects: { relationship: { wynn: 1 } },
  },
  {
    id: 'choir',
    label: "Widowers' Choir collection",
    ask: "Osmund Tale's choir passes a cap round the Long Hall for the Remembrance lanterns. Three crowns is what the others put in.",
    yes: 'Put three in the cap',
    no: 'Pass the cap on',
    cost: TUNING.costs.choirDonation,
    if: 'flag:metTale',
    effects: { relationship: { tale: 1 } },
  },
  {
    id: 'lantern',
    label: 'A Remembrance lantern',
    ask: "Paper lanterns at the corner shop for Remembrance, two crowns, with a candle stub. Fifteen years he has bought one, and fifteen years he has carried it to the canal.",
    yes: 'Buy a lantern',
    no: 'Not this year',
    cost: 2,
    if: 'day>=17&day<=20',
    effects: { flags: { boughtLantern: true } },
  },
];

export interface NightReport {
  day: number;
  costs: Record<string, number>;
  total: number;
  notes: string[];
  warm: boolean;
  fed: boolean;
  gameOver: GameOverReason | null;
}

export type GameOverReason = 'reassigned' | 'collapse' | 'evicted';

export function coalPrice(state: GameState): number {
  const p = state.flags.coalPrice;
  return typeof p === 'number' ? p : TUNING.costs.coal;
}

export function nightCosts(state: GameState, budget: BudgetChoice): Record<string, number> {
  const c: Record<string, number> = { rent: TUNING.costs.rent };
  if (budget.coal) c.coal = coalPrice(state);
  if (budget.rations) c.rations = TUNING.costs.rations;
  if (budget.medicine) c.medicine = TUNING.costs.medicine;
  for (const id of budget.extras) {
    const x = EXTRAS.find((e) => e.id === id);
    if (x) c[x.id] = x.cost;
  }
  return c;
}

/**
 * The household runs itself (Round 8: the evening is for thinking, not sums). Rent always; bread, then
 * coal, while the purse allows; the linctus when his health is poor. The extras are the evening's own
 * choices (a story asks; he says yes or no), passed in.
 */
export function householdBudget(state: GameState, extras: string[]): BudgetChoice {
  let purse = state.meters.money - TUNING.costs.rent - extras.reduce((s, id) => s + (EXTRAS.find((e) => e.id === id)?.cost ?? 0), 0);
  const rations = purse >= TUNING.costs.rations;
  if (rations) purse -= TUNING.costs.rations;
  const coal = purse >= coalPrice(state);
  if (coal) purse -= coalPrice(state);
  const medicine = state.meters.health < 60 && purse >= TUNING.costs.medicine;
  return { coal, rations, medicine, extras: [...extras] };
}

/** An extra the evening can offer tonight (its story condition holds, and it hasn't been offered before). */
export function extraOnOffer(state: GameState, test: (cond: string) => boolean): Extra | null {
  return EXTRAS.find((x) => (!x.if || test(x.if)) && !state.flags[`offered:${x.id}`] && !state.budget.extras.includes(x.id)) ?? null;
}

export function gameOverReason(state: GameState): GameOverReason | null {
  if (state.meters.scrutiny >= TUNING.scrutiny.thresholds.max) return 'reassigned';
  if (state.meters.health <= 0) return 'collapse';
  if (state.daysInDebt >= TUNING.money.evictionDays) return 'evicted';
  return null;
}

/** Applies the night to the state (mutates). Returns what happened. Does not advance the day. */
export function applyNight(state: GameState, budget: BudgetChoice, adjust: (m: keyof GameState['meters'], d: number, why: string) => void): NightReport {
  const costs = nightCosts(state, budget);
  const total = Object.values(costs).reduce((a, b) => a + b, 0);
  const notes: string[] = [];
  adjust('money', -total, 'night costs');
  for (const id of budget.extras) {
    const x = EXTRAS.find((e) => e.id === id);
    if (!x) continue;
    for (const [who, d] of Object.entries(x.effects.relationship ?? {})) state.relationships[who] = (state.relationships[who] ?? 0) + d;
    for (const [k, v] of Object.entries(x.effects.flags ?? {})) state.flags[k] = v;
    if (x.effects.health) adjust('health', x.effects.health, x.label);
  }
  const warm = budget.coal;
  const fed = budget.rations;
  if (!warm) {
    adjust('health', TUNING.health.cold, 'cold flat');
    notes.push('The flat was cold. He slept in his coat.');
  }
  if (!fed) {
    adjust('health', TUNING.health.hungry, 'hungry');
    notes.push('Bread and tea for supper. Not much bread.');
  }
  if (budget.medicine) {
    adjust('health', TUNING.health.medicine, 'medicine');
    notes.push('The linctus eased the cough.');
  }
  if (state.meters.fatigue >= TUNING.health.exhaustedThreshold) {
    adjust('health', TUNING.health.exhausted, 'exhausted');
    notes.push('He was too tired to sleep properly.');
  }
  if (state.meters.fatigue >= TUNING.fatigue.collapseThreshold) {
    adjust('health', -TUNING.fatigue.collapseHealthLoss, 'collapse');
    notes.push('He woke on the floor by the table, the lamp still lit.');
  }
  if (warm && fed && state.meters.health < 100) adjust('health', TUNING.health.naturalRecovery, 'rest');
  adjust('fatigue', -(warm ? TUNING.fatigue.sleepRecovery : TUNING.fatigue.coldSleepRecovery), 'sleep');
  adjust('scrutiny', -TUNING.scrutiny.dailyDecay, 'time passes');
  if (state.meters.money < 0) {
    state.daysInDebt++;
    notes.push(state.daysInDebt >= 2 ? 'Mr Gorse knocked twice tonight.' : 'The purse is empty. Rent is owed.');
  } else state.daysInDebt = 0;
  if (state.meters.money < TUNING.money.debtFloor) state.daysInDebt = Math.max(state.daysInDebt, TUNING.money.evictionDays);
  return { day: state.day, costs, total, notes, warm, fed, gameOver: gameOverReason(state) };
}
