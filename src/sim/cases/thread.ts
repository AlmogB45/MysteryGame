/**
 * The red thread (docs/DESK_REDESIGN.md §5): one gesture for every comparison. Drag from one thing to
 * another and the thread says only match, mismatch or can't compare. It never says whether a mismatch
 * matters — a married name or a redrawn boundary is a mismatch too.
 */
import type { Content } from '../../content/loader';
import type { GameDate } from '../calendar/calendar';
import { crossReference, type XRef } from './crossref';
import type { Case, Doc } from './types';

export type ThreadResult = 'match' | 'mismatch' | 'cannot';

export interface Thread {
  id: string;
  /** Endpoints as refs: `${docId}.${field}`, `calendar`, `rule:<id>`, `face`. */
  a: string;
  b: string;
  result: ThreadResult;
  text: string;
  /** A mismatch that explains itself (an L-12's "recorded as" against its "correct entry"). */
  explained?: boolean;
}

export function refKey(r: XRef): string {
  switch (r.kind) {
    case 'field':
      return `${r.docId}.${r.field}`;
    case 'rule':
      return `rule:${r.ruleId}`;
    case 'calendar':
      return 'calendar';
    case 'face':
      return 'face';
    case 'hand':
      return `hand:${r.handId}`;
  }
}

export function refFromKey(k: string): XRef {
  if (k === 'calendar') return { kind: 'calendar' };
  if (k === 'face') return { kind: 'face' };
  if (k.startsWith('hand:')) return { kind: 'hand', handId: k.slice(5) };
  if (k.startsWith('rule:')) return { kind: 'rule', ruleId: k.slice(5) };
  const i = k.indexOf('.');
  return { kind: 'field', docId: k.slice(0, i), field: k.slice(i + 1) };
}

let threadSeq = 0;

/** Compare two things. Neutral: the thread reports agreement, not significance. */
export function pullThread(
  content: Content,
  c: Case,
  desk: Doc[],
  a: XRef,
  b: XRef,
  today: GameDate,
): Thread {
  const res = crossReference(content, c, desk, [a, b], today);
  const result: ThreadResult =
    res.result === 'finding' || res.result === 'explained'
      ? 'mismatch'
      : res.result === 'consistent'
        ? 'match'
        : 'cannot';
  const text =
    result === 'cannot'
      ? (res.hint ?? 'These can’t be compared.')
      : res.text.replace(/^Consistent: /, 'They agree: ');
  return {
    id: `t${++threadSeq}`,
    a: refKey(a),
    b: refKey(b),
    result,
    text,
    ...(res.result === 'explained' ? { explained: true } : {}),
  };
}
