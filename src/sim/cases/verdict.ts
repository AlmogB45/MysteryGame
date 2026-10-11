/**
 * The clerk's two powers (docs/DESK_REDESIGN.md §3): affirm a record (SO RECORDED) or contest it
 * (CONTESTED, with a correction slip). Restricted matters go in Oske's tray. The Heron Seal is the
 * stolen third. Internally a case keeps a *ruling* (the old verdict names) so that story effects and
 * petitioner reactions keyed by APPROVE/AMEND/REJECT/REFER/SEAL keep working.
 */
import type { Case, Stamp } from './types';

export type Action = 'RECORD' | 'CONTEST' | 'TRAY' | 'HERON';

export const ACTION_LABEL: Record<Action, string> = {
  RECORD: 'SO RECORDED',
  CONTEST: 'CONTESTED',
  TRAY: "Oske's tray",
  HERON: 'THE HERON SEAL',
};

/** The action a ruling requires. */
export function actionFor(ruling: Stamp): Action {
  switch (ruling) {
    case 'APPROVE':
    case 'SEAL':
      return 'RECORD';
    case 'AMEND':
    case 'REJECT':
      return 'CONTEST';
    case 'REFER':
      return 'TRAY';
    case 'HERON':
      return 'HERON';
  }
}

/** Every action that is correct for a case (contradicting memos can allow two). */
export function acceptedActions(c: Pick<Case, 'expected'>): Action[] {
  if (!c.expected.length) return ['RECORD', 'CONTEST', 'TRAY'];
  return [...new Set(c.expected.map(actionFor))];
}

/** The ruling an action stands for on this case (for story effects, tags and reactions). */
export function legacyRuling(action: Action, c: Pick<Case, 'expected' | 'onStamp'>): Stamp {
  const ex = c.expected;
  switch (action) {
    case 'RECORD':
      return ex.includes('SEAL') && !ex.includes('APPROVE') ? 'SEAL' : 'APPROVE';
    case 'TRAY':
      return 'REFER';
    case 'HERON':
      return 'HERON';
    case 'CONTEST':
      if (ex.includes('AMEND')) return 'AMEND';
      if (ex.includes('REJECT')) return 'REJECT';
      // A contest nobody asked for: the story may still have an AMEND branch (Mrs Marrow's Pela).
      return c.onStamp.AMEND ? 'AMEND' : 'REJECT';
  }
}

/** Old stamp names (saves, day records) → actions. */
export function migrateStampName(s: string): Action | string {
  switch (s) {
    case 'APPROVE':
    case 'SEAL':
      return 'RECORD';
    case 'AMEND':
    case 'REJECT':
      return 'CONTEST';
    case 'REFER':
      return 'TRAY';
    default:
      return s;
  }
}
