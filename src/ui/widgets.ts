/**
 * Small widgets: keyboard text input, toasts.
 */
import Phaser from 'phaser';
import type { BaseScene } from '../scenes/BaseScene';
import { PAL } from './palette';
import type { TextOpts } from './fonts';
import { isTouchDevice } from '../app/viewport';

/**
 * One DOM input shared by every TextInput on a touch device: the soft keyboard types into it. While it is
 * open it shows as a bar across the top of the screen (`#soft-input` in index.html), above the keyboard,
 * which on a phone held sideways covers half the game: what is typed can always be seen. At the top, iOS
 * has no reason to scroll the page to show it (at the bottom it used to push the game up).
 */
let domInput: HTMLInputElement | null = null;
function softKeyboardInput(): HTMLInputElement {
  if (domInput) return domInput;
  const el = document.createElement('input');
  el.id = 'soft-input';
  el.type = 'text';
  el.autocomplete = 'off';
  el.setAttribute('autocorrect', 'off');
  el.enterKeyHint = 'go';
  el.spellcheck = false;
  el.addEventListener('blur', () => {
    el.classList.remove('open');
    if (window.scrollX || window.scrollY) window.scrollTo(0, 0);
  });
  document.body.appendChild(el);
  domInput = el;
  return el;
}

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

  /** Typing comes from the soft keyboard (a hidden DOM input), not from Phaser's key events. */
  private soft = false;

  focus(): void {
    this.focused = true;
    this.onFocus?.();
    if (isTouchDevice()) this.openSoftKeyboard();
    this.draw();
  }

  blur(): void {
    this.focused = false;
    if (this.soft) {
      this.soft = false;
      softKeyboardInput().blur();
    }
    this.draw();
  }

  private openSoftKeyboard(): void {
    const el = softKeyboardInput();
    this.soft = true;
    el.value = this.value;
    el.placeholder = this.opts.placeholder ?? '';
    el.maxLength = this.opts.maxLength ?? 40;
    el.autocapitalize = this.opts.uppercase ? 'characters' : 'words';
    el.oninput = () => {
      if (!this.focused) return;
      this.value = (this.opts.uppercase ? el.value.toUpperCase() : el.value).slice(0, this.opts.maxLength ?? 40);
      this.onChange?.(this.value);
      this.draw();
    };
    el.onkeydown = (e) => {
      if (e.key === 'Enter' && this.focused) {
        e.preventDefault();
        el.blur();
        this.onSubmit?.(this.value);
      }
    };
    el.onblur = () => {
      if (this.soft && this.focused) this.soft = false;
    };
    // Shown first: iOS will not focus a hidden input (and only does so inside the tap itself).
    el.classList.add('open');
    el.focus();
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
    if (this.soft && document.activeElement === domInput) return; // the DOM input has it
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
    if (this.soft) softKeyboardInput().blur();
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
  const c = scene.add.container(0, 0, [bg, t]).setDepth(6000).setName('toast');
  c.setAlpha(0);
  scene.tweens.add({ targets: c, alpha: 1, duration: 150, hold: 1800 + text.length * 25, yoyo: true, onComplete: () => c.destroy() });
}
