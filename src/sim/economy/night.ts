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
  effects: { relationship?: Record<string, number>; health?: number; flags?: Record<string, boolean | number | string> };
}

/** Optional purchases offered on the budget screen (some appear only with story conditions). */
export const EXTRAS: Extra[] = [
  { id: 'linctus.teo', label: "Sallow's Linctus for Teo", cost: TUNING.costs.linctus, if: 'flag:wynnAskedLinctus', effects: { relationship: { wynn: 2, teo: 1 }, flags: { helpedTeo: true } } },
  { id: 'coal.wynn', label: 'Half a hundredweight of coal for Wynn', cost: 3, if: 'flag:metWynn', effects: { relationship: { wynn: 1 } } },
  { id: 'choir', label: "Widowers' Choir collection", cost: TUNING.costs.choirDonation, if: 'flag:metTale', effects: { relationship: { tale: 1 } } },
  { id: 'lantern', label: 'A Remembrance lantern', cost: 2, if: 'day>=17&day<=20', effects: { flags: { boughtLantern: true } } },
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
