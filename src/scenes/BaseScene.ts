/**
 * Base for every scene: integer-zoom camera, crisp text factory, fades, simple UI helpers,
 * keyboard focus navigation, and settings-aware restyling.
 */
import Phaser from 'phaser';
import { getZoom, isTouchDevice, onZoomChange, VIEW_W, VIEW_H } from '../app/viewport';
import { services } from '../app/services';
import { buildStyle, type TextOpts } from '../ui/fonts';
import { PAL, hex } from '../ui/palette';

export interface ButtonOpts {
  w?: number;
  h?: number;
  size?: number;
  face?: TextOpts['face'];
  color?: number;
  bg?: number;
  bgHover?: number;
  border?: number;
  textColor?: number;
  disabled?: boolean;
  sfx?: boolean;
}

export interface UIButton {
  container: Phaser.GameObjects.Container;
  label: Phaser.GameObjects.Text;
  setLabel(s: string): void;
  setDisabled(d: boolean): void;
  setSelected(s: boolean): void;
  activate(): void;
  focusable: boolean;
}

/**
 * Fit a wrapped text into a box (Round 12, B-142): the whole of `content` is measured, re-wrapped a little
 * smaller each try until its lines fit the box's height, never below `minK`. Leaves the text empty if it was
 * (a line typing itself out) and marks the box for the text audit (`box`, world coordinates). Returns the scale.
 */
export function fitWrapped(t: Phaser.GameObjects.Text, content: string, box: { x: number; y: number; w: number; h: number }, minK = 0.7): number {
  const shown = t.text;
  // The text's own padding is drawn inside its width: wrap short of the box by that much (B-150).
  const pad = (t.padding.left ?? 0) + (t.padding.right ?? 0);
  t.setScale(1).setWordWrapWidth(box.w - pad, true).setText(content);
  let k = 1;
  while (k > minK && t.height * k > box.h) {
    k = Math.max(minK, k - 0.04);
    t.setWordWrapWidth(box.w / k - pad, true).setText(content);
  }
  t.setScale(k).setText(shown);
  t.setData('box', box);
  return k;
}

/** Shrink a label evenly until it fits its box (it is never enlarged). */
export function fitLabel(t: Phaser.GameObjects.Text, w: number, h: number): void {
  t.setScale(1);
  // A text's box carries the font's own leading, so it may stand a little taller than the button.
  const kw = w / Math.max(1, t.width),
    kh = (h + 5) / Math.max(1, t.height);
  const k = Math.min(1, kw, kh);
  if (k >= 1) return;
  const even = Math.max(0.7, k);
  t.setScale(Math.min(even, kw), even);
}

export abstract class BaseScene extends Phaser.Scene {
  protected texts: { obj: Phaser.GameObjects.Text; opts: TextOpts }[] = [];
  protected focusables: UIButton[] = [];
  protected focusIndex = -1;
  private unsubZoom: (() => void) | null = null;
  private unsubSettings: (() => void) | null = null;
  private focusRing: Phaser.GameObjects.Graphics | null = null;

  /** Call at the top of create(). */
  protected setupScene(): void {
    // Scene data outlives a restart; a memory or surprise card left mid-way must not block the next visit.
    this.data.set('surprise', false);
    this.data.set('remembering', false);
    this.texts = [];
    this.focusables = [];
    this.focusIndex = -1;
    this.applyZoom(getZoom());
    this.unsubZoom = onZoomChange((z) => this.applyZoom(z));
    this.unsubSettings = services.onSettings(() => this.restyleTexts());
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.teardown());
    this.focusRing = this.add.graphics().setDepth(10000);
    this.input.keyboard?.on('keydown-TAB', (e: KeyboardEvent) => {
      if (this.wantsTabForFocus()) {
        e.preventDefault();
        this.moveFocus(e.shiftKey ? -1 : 1);
      }
    });
    this.input.keyboard?.on('keydown-ENTER', () => {
      const f = this.focusables[this.focusIndex];
      if (f && this.focusIndex >= 0) f.activate();
    });
  }

  /** Scenes that use TAB themselves (the desk's cross-reference mode) override this. */
  protected wantsTabForFocus(): boolean {
    return true;
  }

  private teardown(): void {
    this.unsubZoom?.();
    this.unsubSettings?.();
    this.texts = [];
    this.focusables = [];
  }

  private applyZoom(z: number): void {
    for (const cam of this.cameras.cameras) {
      cam.setOrigin(0, 0);
      cam.setZoom(z);
      if (cam === this.cameras.main) cam.setSize(VIEW_W * z, VIEW_H * z);
    }
    for (const t of this.texts) if (t.obj.active) t.obj.setResolution(z);
  }

  /** Create crisp text. All player-facing text goes through here. */
  txt(x: number, y: number, text: string, opts: TextOpts = {}): Phaser.GameObjects.Text {
    // Labels are printed capitals (the face used to be caps-only, and much text was written for it).
    const obj = this.add.text(x, y, opts.face === 'label' ? text.toUpperCase() : text, buildStyle(opts, services.settings));
    obj.setResolution(getZoom());
    if (opts.face === 'label') {
      const set = obj.setText.bind(obj);
      obj.setText = (v: string | string[]) => set(Array.isArray(v) ? v.map((l) => l.toUpperCase()) : String(v).toUpperCase());
    }
    // Slanted faces overhang their advance width; pad so the last glyph isn't clipped.
    // Slanted faces overhang their advance width, more the larger they are; the typewriter face's capitals
    // (V, W) start a hair left of it. Padding keeps every stroke on the text's canvas (B-137: the last letter of
    // a large handwritten line was cut by a few pixels in Safari).
    const sz = (opts.size ?? 10) * services.settings.textScale;
    // Every text gets a pixel below and to the right: descenders (g, y, p) lost their last row of pixels in
    // Chromium, where the font's measured descent runs a pixel short.
    const slant = opts.face === 'hand' || !!opts.italic;
    // (Printed capitals, the label face, have no descenders: no pixel below, so a label never crowds its entry.)
    obj.setPadding(slant || opts.face === 'type' || opts.face === 'stone' ? 1 : 0, 0, slant ? Math.max(3, Math.ceil(sz * 0.22)) : 1, opts.face === 'label' ? 0 : 1);
    this.texts.push({ obj, opts });
    return obj;
  }

  /** Re-apply styles after a settings change (text scale, contrast, readable font). */
  protected restyleTexts(): void {
    for (const t of this.texts) {
      if (!t.obj.active) continue;
      t.obj.setStyle(buildStyle(t.opts, services.settings));
      t.obj.setResolution(getZoom());
      const box = t.obj.getData('fitBox') as { w: number; h: number } | undefined;
      if (box) fitLabel(t.obj, box.w, box.h);
    }
  }

  /** Simple panel rectangle with border. */
  panel(x: number, y: number, w: number, h: number, fill: number = PAL.paperLight, border: number = PAL.ink, alpha = 1): Phaser.GameObjects.Graphics {
    const g = this.add.graphics();
    g.fillStyle(fill, alpha).fillRect(x, y, w, h);
    g.lineStyle(1, border, 1).strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    return g;
  }

  /** A keyboard-focusable text button. */
  button(x: number, y: number, label: string, onClick: () => void, o: ButtonOpts = {}): UIButton {
    const w = o.w ?? 120,
      h = o.h ?? 18;
    const container = this.add.container(x, y);
    const bg = this.add.graphics();
    const bgCol = o.bg ?? PAL.paper;
    const hover = o.bgHover ?? PAL.paperLight;
    const border = o.border ?? PAL.ink;
    const text = this.txt(0, 0, label, { size: o.size ?? 10, face: o.face ?? 'ui', color: o.textColor ?? PAL.ink, align: 'center' });
    text.setOrigin(0.5, 0.5);
    text.setPosition(w / 2, h / 2);
    // A label never runs past its button (a long one, or any at a larger text setting, used to).
    text.setData('fitBox', { w: w - 6, h: h - 2 });
    fitLabel(text, w - 6, h - 2);
    let disabled = !!o.disabled;
    let selected = false;
    let hovered = false;
    const draw = () => {
      bg.clear();
      const fill = selected ? PAL.lamp : hovered && !disabled ? hover : bgCol;
      bg.fillStyle(fill, disabled ? 0.5 : 1).fillRect(0, 0, w, h);
      bg.lineStyle(1, border, disabled ? 0.3 : 1).strokeRect(0.5, 0.5, w - 1, h - 1);
      text.setAlpha(disabled ? 0.35 : 1);
    };
    draw();
    container.add([bg, text]);
    container.setSize(w, h);
    const zone = this.add.zone(0, 0, w, h).setOrigin(0, 0).setInteractive({ useHandCursor: true });
    container.add(zone);
    const activate = () => {
      if (disabled) return;
      if (o.sfx !== false) services.audio.sfx('sfx.paper_slide', { ui: true, volume: 0.5 });
      onClick();
    };
    zone.on('pointerover', () => {
      hovered = true;
      draw();
    });
    zone.on('pointerout', () => {
      hovered = false;
      draw();
    });
    zone.on('pointerup', activate);
    const btn: UIButton = {
      container,
      label: text,
      focusable: true,
      setLabel: (s) => {
        text.setText(s);
        fitLabel(text, w - 6, h - 2);
      },
      setDisabled: (d) => {
        disabled = d;
        draw();
      },
      setSelected: (s) => {
        selected = s;
        draw();
      },
      activate,
    };
    this.focusables.push(btn);
    return btn;
  }

  protected moveFocus(dir: number): void {
    const list = this.focusables.filter((f) => f.container.active && f.container.visible && f.focusable);
    if (!list.length) return;
    const cur = this.focusables[this.focusIndex];
    let idx = cur ? list.indexOf(cur) : -1;
    idx = (idx + dir + list.length) % list.length;
    const next = list[idx] as UIButton;
    this.focusIndex = this.focusables.indexOf(next);
    this.drawFocus(next);
  }

  private drawFocus(b: UIButton): void {
    const g = this.focusRing;
    if (!g) return;
    g.clear();
    const m = b.container.getWorldTransformMatrix();
    const w = b.container.width,
      h = b.container.height;
    g.lineStyle(1, PAL.highlight, 1).strokeRect(m.tx - 2.5, m.ty - 2.5, w + 4, h + 4);
  }

  protected clearFocus(): void {
    this.focusIndex = -1;
    this.focusRing?.clear();
  }

  fadeIn(ms = 400, color = 0x000000): void {
    const r = (color >> 16) & 255,
      g = (color >> 8) & 255,
      b = color & 255;
    this.cameras.main.fadeIn(ms, r, g, b);
  }

  /** Fade out then start another scene. */
  /** A finger is (or was, until it lifted) scrolling: taps on what it lifts over don't count. */
  protected touchScrolled = false;

  /**
   * Touch screens have no wheel: a finger dragged mostly up or down from inside `area` scrolls it,
   * like the wheel does (`scroll(dy)`, positive = further down the list). A sideways drag is left alone
   * (a thread being pulled). Mouse and pen are untouched.
   */
  protected touchScroll(area: (p: Phaser.Input.Pointer) => boolean, scroll: (dy: number, p: Phaser.Input.Pointer) => void): void {
    if (!isTouchDevice()) return;
    let start: { x: number; y: number } | null = null;
    let lastY = 0;
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      this.touchScrolled = false;
      start = area(p) ? { x: p.worldX, y: p.worldY } : null;
      lastY = p.worldY;
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (!start || !p.isDown) return;
      if (!this.touchScrolled) {
        const dx = Math.abs(p.worldX - start.x),
          dy = Math.abs(p.worldY - start.y);
        if (dy < 6) return;
        if (dx > dy) {
          start = null;
          return;
        }
        this.touchScrolled = true;
      }
      scroll(lastY - p.worldY, p);
      lastY = p.worldY;
    });
    this.input.on('pointerup', () => (start = null));
  }

  goto(key: string, data?: object, ms = 400, color = 0x000000): void {
    const r = (color >> 16) & 255,
      g = (color >> 8) & 255,
      b = color & 255;
    this.cameras.main.fadeOut(ms, r, g, b);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.start(key, data ?? {}));
  }

  /** Short screen shake unless reduced motion is on. */
  shake(ms = 80, intensity = 0.004): void {
    if (services.settings.reducedMotion) return;
    this.cameras.main.shake(ms, intensity);
  }

  /** Full-screen dark backdrop for overlays. */
  backdrop(alpha = 0.6, color = 0x000000): Phaser.GameObjects.Rectangle {
    return this.add.rectangle(0, 0, VIEW_W, VIEW_H, color, alpha).setOrigin(0, 0).setInteractive();
  }

  get W(): number {
    return VIEW_W;
  }
  get H(): number {
    return VIEW_H;
  }

  colorHex(c: number): string {
    return hex(c);
  }
}
