/**
 * Handwriting comparison: a questioned paper's hand against a reference sample.
 * Hands are content (content/world/hands.yaml); each has a set of traits.
 */
import type { Content } from '../../content/loader';

export interface HandComparison {
  same: boolean;
  shared: string[];
  onlyQuestioned: string[];
  onlyReference: string[];
  verdict: string;
}

export function compareHands(content: Content, questioned: string, reference: string): HandComparison {
  const q = content.hands.get(questioned);
  const r = content.hands.get(reference);
  const qt = q?.traits ?? [];
  const rt = r?.traits ?? [];
  const shared = qt.filter((t) => rt.includes(t));
  const onlyQuestioned = qt.filter((t) => !rt.includes(t));
  const onlyReference = rt.filter((t) => !qt.includes(t));
  const same = !!q && questioned === reference;
  const verdict = same
    ? 'The same hand. Every habit is there.'
    : shared.length >= 2
      ? 'Some habits in common, but not the same hand.'
      : 'Not the same hand.';
  return { same, shared, onlyQuestioned, onlyReference, verdict };
}
