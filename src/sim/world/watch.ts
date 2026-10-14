/**
 * Being watched: the man in the grey coat on the commute. He is there while Scrutiny is high, and also
 * the morning after the clerk left an unretyped line in the archive's access log (the log goes upstairs
 * on Fridays) — so the danger of the cabinets is felt when it is earned, not only once a hidden number
 * has climbed. Retyping the log (Mother Brannock's trick) sends him away.
 */
import { TUNING } from '../tuning';
import type { GameState } from '../state';

export function greyCoatToday(state: Pick<GameState, 'meters' | 'archive' | 'day'>): 'watching' | 'first' | null {
  if (state.meters.scrutiny >= TUNING.scrutiny.thresholds.greyCoat) return 'watching';
  const fresh = state.archive.accessLog.some((e) => !e.authorized && !e.falsified && state.day - e.day >= 1 && state.day - e.day <= 2);
  return fresh ? 'first' : null;
}
