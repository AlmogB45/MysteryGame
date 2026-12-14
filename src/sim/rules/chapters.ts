/** The clerk's booklet (Round 16): which chapter each page is filed under. Pure, so tests and tools can ask. */
import type { Rule } from '../../content/schemas';

/** Round 16: the clerk's booklet — the Map, the eight Laws, the day's Notices, the Forms, and the Office's own pages. */
export type Chapter = 'Map' | 'Laws' | 'Notices' | 'Forms' | 'Office';
export const CHAPTERS: Chapter[] = ['Map', 'Laws', 'Notices', 'Forms', 'Office'];

export function chapterOf(r: Rule): Chapter {
  // The map and the prefix table are the Map spread; everything numbered to a law is in the Lawbook.
  if (r.check === 'map' || r.check === 'prefix') return 'Map';
  if (r.law) return 'Laws';
  // For a day or two (or a season): a notice, a memo, a sanction, an exception.
  if (r.until !== undefined || r.pin || r.bar || r.graceExpiry || r.check === 'closed' || r.id.startsWith('memo.') || r.id.startsWith('notice.') || r.id.startsWith('herring.')) return 'Notices';
  if (r.lore) return 'Office';
  return 'Forms';
}
