/**
 * Small widgets: keyboard text input, toasts.
 */
import Phaser from 'phaser';
import type { BaseScene } from '../scenes/BaseScene';
import { PAL } from './palette';
import type { TextOpts } from './fonts';

export class TextInput {
  value = '';
  private text: Phaser.GameObjects.Text;
  private caret: Phaser.GameObjects.Rectangle;
  private bg: Phaser.GameObjects.Graphics;
  private focused = false;
  private handler: (e: KeyboardEvent) => void;
  readonly container: Phaser.GameObjects.Container;
  onSubmit: ((v: string) => void) | null = null;
  onChange: ((v: string) => void) | null = null;
  onFocus: (() => void) | null = null;

  constructor(
    private scene: BaseScene,
    x: number,
    y: number,
    private w: number,
    private opts: TextOpts & { maxLength?: number; placeholder?: string; bgColor?: number; borderColor?: number; caretColor?: number; uppercase?: boolean } = {},
  ) {
    this.container = scene.add.container(x, y);
    this.bg = scene.add.graphics();
    this.text = scene.txt(3, 2, '', { face: 'terminal', size: 9, color: PAL.terminalGreen, ...opts });
    this.caret = scene.add.rectangle(4, 3, 4, 9, opts.caretColor ?? PAL.terminalGreen).setOrigin(0, 0);
    scene.tweens.add({ targets: this.caret, alpha: 0, duration: 450, yoyo: true, repeat: -1 });
    const zone = scene.add.zone(0, 0, w, 14).setOrigin(0, 0).setInteractive({ useHandCursor: true });
    zone.on('pointerup', () => this.focus());
    this.container.add([this.bg, this.text, this.caret, zone]);
    // Ignore the key that opened us (pressing T for the terminal used to type a "t" into it): Phaser
    // hands that same event to listeners added while it is being dispatched.
    const born = performance.now();
    this.handler = (e: KeyboardEvent) => {
      if (e.timeStamp <= born) return;
      this.onKey(e);
    };
    scene.input.keyboard?.on('keydown', this.handler);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => scene.input.keyboard?.off('keydown', this.handler));
    this.draw();
  }

  private draw(): void {
    this.bg.clear();
    this.bg.fillStyle(this.opts.bgColor ?? 0x0a100a, 1).fillRect(0, 0, this.w, 14);
    this.bg.lineStyle(1, this.focused ? (this.opts.borderColor ?? PAL.terminalGreen) : PAL.sootLight, 1).strokeRect(0.5, 0.5, this.w - 1, 13);
    const shown = this.value || (this.focused ? '' : (this.opts.placeholder ?? ''));
    this.text.setText(shown);
    this.text.setAlpha(this.value ? 1 : 0.45);
    this.caret.setVisible(this.focused);
    this.caret.setX(4 + (this.value ? this.text.width : 0));
  }

  focus(): void {
    this.focused = true;
    this.onFocus?.();
    this.draw();
  }

  blur(): void {
    this.focused = false;
    this.draw();
  }

  get isFocused(): boolean {
    return this.focused;
  }

  set(v: string): void {
    this.value = v;
    this.draw();
  }

  private onKey(e: KeyboardEvent): void {
    if (!this.focused || !this.container.visible) return;
    if (e.key === 'Enter') {
      e.preventDefault();
      this.onSubmit?.(this.value);
      return;
    }
    if (e.key === 'Backspace') {
      e.preventDefault();
      this.value = this.value.slice(0, -1);
    } else if (e.key === 'Escape') {
      this.blur();
      return;
    } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      e.stopPropagation();
      if (this.value.length < (this.opts.maxLength ?? 40)) this.value += this.opts.uppercase ? e.key.toUpperCase() : e.key;
    } else return;
    this.onChange?.(this.value);
    this.draw();
  }

  destroy(): void {
    this.scene.input.keyboard?.off('keydown', this.handler);
    this.container.destroy();
  }
}

/** Brief message near the top of the screen. */
export function toast(scene: BaseScene, text: string, kind: 'info' | 'good' | 'bad' = 'info', y = 150): void {
  const color = kind === 'good' ? PAL.good : kind === 'bad' ? PAL.bad : PAL.soot;
  const t = scene.txt(320, y, text, { size: 8, color: PAL.paperLight, align: 'center', wrap: 380 });
  t.setOrigin(0.5, 0.5);
  const pad = 6;
  const bg = scene.add.rectangle(320, y, t.width + pad * 2, t.height + pad, color, 0.92).setStrokeStyle(1, PAL.paperDark);
  const c = scene.add.container(0, 0, [bg, t]).setDepth(6000);
  c.setAlpha(0);
  scene.tweens.add({ targets: c, alpha: 1, duration: 150, hold: 1800 + text.length * 25, yoyo: true, onComplete: () => c.destroy() });
}
