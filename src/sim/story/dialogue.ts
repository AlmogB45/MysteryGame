/**
 * Headless dialogue resolution: applies a dialogue's effects (and a chosen choice's effects, following
 * `next`) exactly as the DialogueBox does on screen. Used by tests and the automated play-through.
 */
import type { Game } from '../game';

export type ChoicePicker = (dialogueId: string, choices: { text: string }[]) => number;

export const firstChoice: ChoicePicker = () => 0;

export function resolveDialogue(game: Game, id: string, pick: ChoicePicker = firstChoice, depth = 0): void {
  const d = game.content.dialogues.get(id);
  if (!d || depth > 8) return;
  const choices = (d.choices ?? []).filter((c) => !c.if || game.test(c.if));
  if (choices.length) {
    const i = Math.max(0, Math.min(choices.length - 1, pick(id, choices)));
    const ch = choices[i]!;
    game.applyEffects(ch.effects);
    if (ch.next) return resolveDialogue(game, ch.next, pick, depth + 1);
  }
  game.applyEffects(d.effects);
  game.heard(id);
}
