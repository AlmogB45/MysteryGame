/** The clerk's booklet (Round 16): which chapter each page is filed under. Pure, so tests and tools can ask. */
import type { Rule } from '../../content/schemas';

/** Round 16: the clerk's booklet — the Map, the eight Laws, the day's Notices, the Forms, and the Office's own pages. */
export type Chapter = 'Map' | 'Laws' | 'Notices' | 'Forms' | 'Office';
export const CHAPTERS: Chapter[] = ['Map', 'Laws', 'Notices', 'Forms', 'Office'];

export function chapterOf(r: Rule): Chapter {
  // The map and the prefix table are the Map spread; everything numbered to a law is in the Lawbook.
  if (r.check === 'map' || r.check === 'prefix') return 'Map';
  // Round 17: each permit's page (its condition and its specimen) is a form; the Lawbook ties to it from Law 6.
  if (r.permit) return 'Forms';
  if (r.law) return 'Laws';
  // For a day or two (or a season): a notice, a memo, a sanction, an exception.
  if (r.until !== undefined || r.pin || r.bar || r.graceExpiry || r.check === 'closed' || r.id.startsWith('memo.') || r.id.startsWith('notice.') || r.id.startsWith('herring.')) return 'Notices';
  if (r.lore) return 'Office';
  return 'Forms';
}

/**
 * Round 17 (D-087): how the one-page Lawbook shows a clause. `chip` — a ⇄ button under its law (a thread can be tied
 * to it); `exception` — a "not a fault" line under its law; `hidden` — said by the law's own sentence (the thread
 * compares those entries directly, or they are the tray's business).
 */
export function lawRole(r: Rule): 'heading' | 'chip' | 'exception' | 'hidden' {
  if (r.id.startsWith('law.')) return 'heading';
  if (r.id.startsWith('herring.')) return 'exception';
  if (r.chip) return 'chip';
  return 'hidden';
}
