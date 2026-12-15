/**
 * Round 17 (docs/ROUND17.md, D-087): the office wall. A cork strip on the wainscot beside Oske's door where the
 * clerk pins what he wants in sight — the day's notices, the circular, a memo — by dragging the paper up onto the
 * wall. Click the strip and the wall comes close: every pinned paper large enough to read, a notice ready to be
 * one end of a thread, and each one can be taken down again.
 */
import Phaser from 'phaser';
import type { BaseScene } from '../scenes/BaseScene';
import { fitWrapped } from '../scenes/BaseScene';
import { PAL } from './palette';
import { services } from '../app/services';

export interface WallItem {
  id: string;
  title: string;
  body: string;
  /** A notice whose page a thread can be tied to. */
  ruleId?: string;
  notice: boolean;
  /** Round 18: the notice's stamped word (ASK, CONTEST, TRAY, LOOK UP, ALLOWED). */
  verb?: string;
}

/** Round 18 (D-093): each verb its own ink, so the wall reads at a glance. */
export const VERB_INK: Record<string, number> = { ASK: 0x2a5a9a, CONTEST: 0xa8302a, TRAY: 0x7a5a2a, 'LOOK UP': 0x2a7a5a, ALLOWED: 0x3a7a3a };

/** A rubber-stamped word in a ruled box, a little askew, its ink a little uneven. */
export function verbStamp(s: BaseScene, x: number, y: number, verb: string, size: number, angle = -0.08): Phaser.GameObjects.Container {
  const ink = VERB_INK[verb] ?? PAL.stampRed;
  const c = s.add.container(x, y);
  const t = s.txt(0, 0, verb, { face: 'label', size, color: ink, bold: true }).setOrigin(0.5);
  const w = Math.ceil(t.width) + size * 1.4,
    h = Math.ceil(t.height) + size * 0.6;
  const g = s.add.graphics();
  g.lineStyle(Math.max(1, size / 5), ink, 0.85).strokeRect(-w / 2, -h / 2, w, h);
  g.lineStyle(1, ink, 0.35).strokeRect(-w / 2 + 1.5, -h / 2 + 1.5, w - 3, h - 3);
  c.add([g, t]);
  c.setRotation(angle).setAlpha(0.88);
  return c;
}

/** The strip on the wall, in screen coordinates (clear of Oske's door, the clock, and Mr Fell's hatch). */
export const WALL_STRIP = new Phaser.Geom.Rectangle(396, 90, 120, 46);

/** Is a paper let go here being put on the wall? Anywhere on the office wall, right of the window. */
export function overWall(x: number, y: number): boolean {
  return x > 345 && x < 600 && y < 140;
}

export class WallStrip {
  private layer: Phaser.GameObjects.Container;
  private items: WallItem[] = [];

  constructor(
    private s: BaseScene,
    private onOpen: () => void,
  ) {
    const g = s.add.graphics().setDepth(18);
    const r = WALL_STRIP;
    // A cork strip in a thin oak frame, screwed to the wainscot.
    g.fillStyle(0x000000, 0.28).fillRect(r.x + 2, r.y + 2, r.width, r.height);
    g.fillStyle(0x5a3e28, 1).fillRect(r.x - 2, r.y - 2, r.width + 4, r.height + 4);
    g.fillStyle(0xa47a4c, 1).fillRect(r.x, r.y, r.width, r.height);
    for (let k = 0; k < 90; k++) g.fillStyle(k % 3 ? 0x8a6238 : 0xc09060, 0.55).fillRect(r.x + ((k * 37) % r.width), r.y + ((k * 53) % r.height), 1, 1);
    for (const [sx, sy] of [[r.x - 1, r.y - 1], [r.right, r.y - 1], [r.x - 1, r.bottom], [r.right, r.bottom]]) g.fillStyle(PAL.brass, 1).fillCircle(sx! + 0.5, sy! + 0.5, 1);
    this.layer = s.add.container(0, 0).setDepth(19);
    const z = s.add.zone(r.x, r.y, r.width, r.height).setOrigin(0, 0).setInteractive({ useHandCursor: true }).setDepth(21);
    z.on('pointerup', () => this.onOpen());
  }

  set(items: WallItem[]): void {
    this.items = items;
    this.render();
  }

  private render(): void {
    const s = this.s;
    this.layer.removeAll(true);
    const r = WALL_STRIP;
    if (!this.items.length) {
      const t = s.txt(r.centerX, r.centerY, 'pin notices here', { face: 'hand', size: 6, color: 0x5a3e28, align: 'center' }).setOrigin(0.5).setAlpha(0.7);
      this.layer.add(t);
      return;
    }
    const w = 34,
      h = 38;
    const n = this.items.length;
    const step = n > 1 ? Math.min(w + 4, (r.width - 8 - w) / (n - 1)) : 0;
    this.items.forEach((it, i) => {
      const x = Math.round(r.x + 4 + i * step),
        y = r.y + 4 + (i % 2);
      const g = s.add.graphics();
      g.fillStyle(0x000000, 0.25).fillRect(x + 2, y + 2, w, h);
      g.fillStyle(it.notice ? 0xf2e6d0 : PAL.paperLight, 1).fillRect(x, y, w, h);
      g.lineStyle(1, it.notice ? PAL.stampRed : PAL.paperShadow, 1).strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
      g.fillStyle(it.notice ? PAL.stampRed : PAL.stampBlue, 1).fillCircle(x + w / 2, y + 1, 1.8);
      const label = it.title.replace(/^NOTICE · /, '');
      // A long word ("REMEMBRANCE") is set smaller rather than broken in two.
      const probe = s.txt(0, 0, label.split(/\s+/).reduce((a, b) => (b.length > a.length ? b : a), ''), { face: 'label', size: 4.5 });
      const size = Math.max(3.4, Math.min(4.5, (4.5 * (w - 5)) / Math.max(1, probe.width)));
      probe.destroy();
      const t = s.txt(x + 2, y + 3, '', { face: 'label', size, color: it.notice ? PAL.stampRed : PAL.ink, lineSpacing: 0 });
      fitWrapped(t, label, { x: x + 2, y: y + 3, w: w - 4, h: it.verb ? h - 18 : h - 6 }, 0.6);
      t.setText(label);
      this.layer.add([g, t]);
      // Round 18: the verb, stamped across the foot of the card, readable from the desk.
      if (it.verb) this.layer.add(verbStamp(s, x + w / 2, y + h - 7, it.verb, it.verb.length > 5 ? 3.6 : 4.2));
    });
  }
}

export interface WallViewOpts {
  canCrossRef: boolean;
  onCrossRef(ruleId: string): void;
  onTakeDown(id: string): void;
  onClose(): void;
}

/** The wall seen close: every pinned paper, large. */
export class WallView {
  readonly container: Phaser.GameObjects.Container;
  private closed = false;
  /** Where each card's buttons are (tests). */
  readonly buttons = new Map<string, { x: number; y: number }>();

  constructor(
    s: BaseScene,
    items: WallItem[],
    private o: WallViewOpts,
  ) {
    const c = s.add.container(0, 0).setDepth(3000);
    const shade = s.add.rectangle(0, 0, 640, 360, 0x000000, 0.55).setOrigin(0, 0).setInteractive();
    shade.on('pointerup', () => this.close());
    c.add(shade);
    const B = { x: 70, y: 28, w: 500, h: 304 };
    const g = s.add.graphics();
    g.fillStyle(0x000000, 0.35).fillRect(B.x + 4, B.y + 5, B.w, B.h);
    g.fillStyle(0x4a3220, 1).fillRect(B.x - 6, B.y - 6, B.w + 12, B.h + 12);
    g.fillStyle(0xa47a4c, 1).fillRect(B.x, B.y, B.w, B.h);
    for (let k = 0; k < 700; k++) g.fillStyle(k % 3 ? 0x8a6238 : 0xc09060, 0.5).fillRect(B.x + ((k * 37) % B.w), B.y + ((k * 53 + k * k) % B.h), 1, 1);
    // (The board itself swallows clicks: only the shade round it closes the view.)
    const hit = s.add.zone(B.x, B.y, B.w, B.h).setOrigin(0, 0).setInteractive();
    c.add([g, hit]);
    c.add(s.txt(320, B.y + 4, 'THE OFFICE WALL', { face: 'label', size: 6, color: 0xf2e6d0, align: 'center' }).setOrigin(0.5, 0));
    const close = s.button(B.x + B.w - 16, B.y + 3, '✕', () => this.close(), { w: 14, h: 13, size: 7, bg: PAL.paperLight, border: PAL.ink });
    c.add(close.container);
    if (!items.length) {
      const t = s.txt(320, 180, 'Nothing pinned yet.\nDrag a notice, the circular or a memo up onto the wall to pin it here.', { face: 'hand', size: 8, color: 0xf2e6d0, align: 'center', wrap: 360 });
      t.setOrigin(0.5);
      c.add(t);
    }
    const cw = 150,
      ch = 132,
      gap = 12;
    items.slice(0, 6).forEach((it, i) => {
      const col = i % 3,
        row = Math.floor(i / 3);
      const x = B.x + 13 + col * (cw + gap),
        y = B.y + 20 + row * (ch + gap);
      const cg = s.add.graphics();
      cg.fillStyle(0x000000, 0.3).fillRect(x + 3, y + 3, cw, ch);
      cg.fillStyle(it.notice ? 0xf2e6d0 : PAL.paperLight, 1).fillRect(x, y, cw, ch);
      cg.lineStyle(1, it.notice ? PAL.stampRed : PAL.paperShadow, 1).strokeRect(x + 0.5, y + 0.5, cw - 1, ch - 1);
      cg.fillStyle(it.notice ? PAL.stampRed : PAL.stampBlue, 1).fillCircle(x + cw / 2, y + 2, 2.5);
      c.add(cg);
      const title = s.txt(x + 6, y + 7, '', { face: 'label', size: 5.5, color: it.notice ? PAL.stampRed : PAL.ink, lineSpacing: 0 });
      fitWrapped(title, it.title, { x: x + 6, y: y + 7, w: it.verb ? cw - 58 : cw - 12, h: 16 }, 0.7);
      if (it.verb) c.add(verbStamp(s, x + cw - 26, y + 14, it.verb, 6));
      title.setText(it.title);
      const body = s.txt(x + 6, y + 25, '', { face: 'type', size: 6, color: PAL.ink, lineSpacing: 1 });
      fitWrapped(body, it.body, { x: x + 6, y: y + 25, w: cw - 12, h: ch - 25 - 20 }, 0.6);
      body.setText(it.body);
      c.add([title, body]);
      const by = y + ch - 16;
      if (it.ruleId) {
        const b = s.button(x + 6, by, '⇄ CROSS-REFERENCE', () => this.crossRef(it.ruleId!), { w: 84, h: 12, size: 5, face: 'label', bg: PAL.stampRed, bgHover: 0xb04a40, border: 0x6a2a22, textColor: PAL.paperLight, disabled: !o.canCrossRef });
        c.add(b.container);
        this.buttons.set(`xref:${it.id}`, { x: x + 48, y: by + 6 });
      }
      const down = s.button(x + cw - 50, by, 'TAKE DOWN', () => this.takeDown(it.id), { w: 44, h: 12, size: 5, face: 'label', bg: PAL.paper, bgHover: PAL.paperLight, border: PAL.inkSoft });
      c.add(down.container);
      this.buttons.set(`down:${it.id}`, { x: x + cw - 28, y: by + 6 });
    });
    this.container = c;
    services.audio.sfx('sfx.paper', { volume: 0.4, rate: 0.85 });
  }

  private crossRef(ruleId: string): void {
    if (!this.o.canCrossRef) return;
    this.close();
    this.o.onCrossRef(ruleId);
  }

  private takeDown(id: string): void {
    this.close();
    this.o.onTakeDown(id);
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.container.destroy();
    this.o.onClose();
  }
}
