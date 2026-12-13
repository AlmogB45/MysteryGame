/**
 * Dialogue overlay: speaker name, optional portrait, typed-out text, click/SPACE to advance, choices.
 * Lines and choices honour `if:` conditions; text is rendered with the player's family names.
 */
import Phaser from 'phaser';
import { fitWrapped, type BaseScene } from '../scenes/BaseScene';
import type { Dialogue, Effects } from '../content/schemas';
import { services } from '../app/services';
import { PAL } from './palette';
import { makePortrait } from './portrait';
import { Mutter, voiceForSpeaker } from '../audio/voice';

export interface DialogueOpts {
  /** Where the box sits: bottom of the screen (default) or top. */
  position?: 'bottom' | 'top';
  /** Label shown before the speaker (e.g. "Telephone"). */
  channel?: string;
  onDone?: () => void;
  onChoice?: (index: number, effects: Effects | undefined) => void;
}

export class DialogueBox {
  private container: Phaser.GameObjects.Container;
  private lines: { who: string; text: string }[] = [];
  private idx = 0;
  private body!: Phaser.GameObjects.Text;
  private nameText!: Phaser.GameObjects.Text;
  private portraitHolder!: Phaser.GameObjects.Container;
  private typing: Phaser.Time.TimerEvent | null = null;
  private full = '';
  private choiceButtons: Phaser.GameObjects.Container[] = [];
  private done = false;
  private keyHandler: (e: KeyboardEvent) => void;
  readonly active = true;

  constructor(
    private scene: BaseScene,
    private dialogue: Dialogue,
    private opts: DialogueOpts = {},
  ) {
    const game = services.session;
    this.lines = dialogue.lines.filter((l) => !l.if || game?.test(l.if)).map((l) => ({ who: l.who, text: game ? game.text(l.text) : l.text }));
    const top = opts.position === 'top';
    const y = top ? 6 : 268;
    this.container = scene.add.container(0, 0).setDepth(5000);
    const shade = scene.add.rectangle(0, 0, 640, 360, 0x000000, 0.001).setOrigin(0, 0).setInteractive();
    shade.on('pointerup', () => this.advance());
    const g = scene.add.graphics();
    g.fillStyle(PAL.sootDark, 0.94).fillRect(70, y, 500, 86);
    g.lineStyle(1, PAL.paperDark, 1).strokeRect(70.5, y + 0.5, 499, 85);
    this.container.add([shade, g]);
    this.portraitHolder = scene.add.container(78, y + 3);
    this.nameText = scene.txt(150, y + 6, '', { face: 'label', size: 7, color: PAL.lamp });
    this.body = scene.txt(150, y + 20, '', { face: 'ui', size: 9, color: PAL.paperLight, wrap: 410, lineSpacing: 3 });
    const hint = scene.txt(562, y + 76, '▸', { size: 8, color: PAL.paperShadow }).setOrigin(1, 1);
    scene.tweens.add({ targets: hint, alpha: 0.2, duration: 700, yoyo: true, repeat: -1 });
    this.container.add([this.portraitHolder, this.nameText, this.body, hint]);
    this.keyHandler = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        this.advance();
      } else if (/^Digit[1-4]$/.test(e.code) && this.choiceButtons.length) {
        const i = Number(e.code.slice(5)) - 1;
        this.choose(i);
      }
    };
    scene.input.keyboard?.on('keydown', this.keyHandler);
    services.audio.setDuck(0.6);
    if (!this.lines.length) this.finishLines();
    else this.show(0);
  }

  private speaker(who: string): { name: string; portrait?: string; color: number; face: string } {
    const sp = services.content.speakers.get(who);
    const game = services.session;
    const name = sp ? (game ? game.text(sp.name) : sp.name) : who;
    return { name, portrait: sp?.portrait, color: sp ? parseInt(sp.color.slice(1), 16) : PAL.paperLight, face: sp?.face ?? 'ui' };
  }

  private show(i: number): void {
    this.idx = i;
    const line = this.lines[i];
    if (!line) return;
    const sp = this.speaker(line.who);
    const channel = this.opts.channel ? `${this.opts.channel} — ` : '';
    this.nameText.setText(line.who === 'narrator' ? '' : `${channel}${sp.name}`.toUpperCase());
    this.portraitHolder.removeAll(true);
    if (sp.portrait) this.portraitHolder.add(makePortrait(this.scene, 0, 0, null, sp.portrait));
    this.body.setColor('#' + sp.color.toString(16).padStart(6, '0'));
    this.body.setFontStyle(line.who === 'narrator' ? 'italic' : 'normal');
    // Italic leans past its last letter: room on the right, or the final stroke is cut (B-137).
    this.body.setPadding(1, 0, line.who === 'narrator' ? 5 : 1, 1);
    // A long line fits the box (B-142): re-wrapped a little smaller rather than running out of the bottom.
    fitWrapped(this.body, line.text, { x: this.body.x, y: this.body.y, w: 410, h: 58 });
    this.full = line.text;
    this.body.setText('');
    this.typing?.remove();
    // They mutter as the line types out (the narrator doesn't; a telephone voice is quieter).
    const mutter = new Mutter(voiceForSpeaker(line.who), { volume: this.opts.channel ? 0.26 : 0.4, now: () => this.scene.time.now });
    let n = 0;
    const speed = services.settings.reducedMotion ? 1 : 18;
    if (speed <= 1) {
      this.body.setText(this.full);
      this.typing = null;
      return;
    }
    this.typing = this.scene.time.addEvent({
      delay: speed,
      repeat: this.full.length - 1,
      callback: () => {
        n++;
        this.body.setText(this.full.slice(0, n));
        mutter.char(this.full[n - 1] ?? '');
        if (n >= this.full.length) this.typing = null;
      },
    });
  }

  advance(): void {
    if (this.done || this.choiceButtons.length) return;
    if (this.typing) {
      this.typing.remove();
      this.typing = null;
      this.body.setText(this.full);
      return;
    }
    if (this.idx + 1 < this.lines.length) this.show(this.idx + 1);
    else this.finishLines();
  }

  private finishLines(): void {
    const game = services.session;
    const choices = (this.dialogue.choices ?? []).filter((c) => !c.if || game?.test(c.if));
    if (choices.length) {
      choices.forEach((ch, i) => {
        const b = this.scene.button(150, 210 - (choices.length - 1 - i) * 22, `${i + 1}. ${game ? game.text(ch.text) : ch.text}`, () => this.choose(i), {
          w: 410,
          h: 18,
          bg: PAL.soot,
          bgHover: PAL.sootLight,
          border: PAL.paperDark,
          textColor: PAL.paperLight,
          size: 8,
        });
        b.label.setOrigin(0, 0.5).setX(6);
        b.container.setDepth(5001);
        this.choiceButtons.push(b.container);
      });
      return;
    }
    this.close();
  }

  private choose(i: number): void {
    const game = services.session;
    const choices = (this.dialogue.choices ?? []).filter((c) => !c.if || game?.test(c.if));
    const ch = choices[i];
    if (!ch) return;
    for (const b of this.choiceButtons) b.destroy();
    this.choiceButtons = [];
    game?.applyEffects(ch.effects);
    this.opts.onChoice?.(i, ch.effects);
    if (ch.next) {
      const next = services.content.dialogues.get(ch.next);
      if (next) {
        this.dialogue = next;
        this.lines = next.lines.filter((l) => !l.if || game?.test(l.if)).map((l) => ({ who: l.who, text: game ? game.text(l.text) : l.text }));
        if (this.lines.length) {
          this.show(0);
          return;
        }
        this.finishLines();
        return;
      }
    }
    this.close();
  }

  close(): void {
    if (this.done) return;
    this.done = true;
    services.session?.applyEffects(this.dialogue.effects);
    services.session?.heard(this.dialogue.id);
    this.typing?.remove();
    this.scene.input.keyboard?.off('keydown', this.keyHandler);
    services.audio.setDuck(1);
    this.container.destroy();
    for (const b of this.choiceButtons) b.destroy();
    this.opts.onDone?.();
  }

  get isDone(): boolean {
    return this.done;
  }
}

/** Promise helper: play a dialogue by id and resolve when it closes. */
export function playDialogue(scene: BaseScene, id: string, opts: DialogueOpts = {}): Promise<void> {
  const d = services.content.dialogues.get(id);
  if (!d) return Promise.resolve();
  return new Promise((resolve) => {
    new DialogueBox(scene, d, {
      ...opts,
      onDone: () => {
        opts.onDone?.();
        resolve();
      },
    });
  });
}
