/**
 * Round 17 (docs/ROUND17.md, D-085): the correction slip as a small card beside the circled entry — the entry, a
 * few proofs that bear on it, a few true values the other papers give — instead of a full-screen list of every
 * paper and page. Each list ends in "more…" for the rest (the old full picker).
 */
import Phaser from 'phaser';
import type { BaseScene } from '../scenes/BaseScene';
import { PAL } from './palette';
import { services } from '../app/services';
import type { Choice } from './slipChoices';

export interface SlipCardOpts {
  /** The circled entry, in screen coordinates (the card sits beside it). */
  at: { x: number; y: number };
  entry: string;
  sources: Choice[];
  /** Null: the fault has no value of its own (a seal, a face, the paper). */
  values: Choice[] | null;
  source: string | null;
  value: string | null | undefined;
  onSource(v: string | null): void;
  onValue(v: string | null): void;
  onMore(which: 'source' | 'value'): void;
  onClose(): void;
}

const W = 184;
const RED = 0xa8302a;

export class SlipCard {
  readonly container: Phaser.GameObjects.Container;
  private body: Phaser.GameObjects.Container;
  private closed = false;
  private o: SlipCardOpts;

  constructor(
    private s: BaseScene,
    o: SlipCardOpts,
  ) {
    this.o = o;
    const c = s.add.container(0, 0).setDepth(7800);
    // A click anywhere off the card puts it aside (the slip stays clipped to the form, as filled so far).
    const away = s.add.rectangle(0, 0, 640, 360, 0x000000, 0.12).setOrigin(0, 0).setInteractive();
    away.on('pointerup', () => this.close());
    this.body = s.add.container(0, 0);
    c.add([away, this.body]);
    this.container = c;
    this.render(true);
  }

  update(source: string | null, value: string | null | undefined): void {
    this.o = { ...this.o, source, value };
    this.render(false);
  }

  /** Where each row is (tests): `source:<value>`, `value:<value>`, `more:source`… */
  rows = new Map<string, { x: number; y: number }>();

  private render(first: boolean): void {
    const s = this.s;
    const o = this.o;
    this.body.removeAll(true);
    this.rows.clear();
    const items: Phaser.GameObjects.GameObject[] = [];
    const g = s.add.graphics();
    items.push(g);
    let y = 4;
    const title = s.txt(6, y, 'CORRECTION SLIP', { face: 'label', size: 5, color: RED });
    items.push(title);
    y += title.height + 2;
    const entryLabel = s.txt(6, y, 'ENTRY', { face: 'label', size: 4.5, color: PAL.inkFaded });
    const entry = s.txt(38, y - 1, o.entry, { face: 'hand', size: 6.5, color: PAL.inkBlue });
    clip(entry, W - 44);
    items.push(entryLabel, entry);
    y += Math.max(entryLabel.height, entry.displayHeight) + 4;
    const section = (head: string, list: Choice[], chosen: string | null | undefined, which: 'source' | 'value') => {
      const h = s.txt(6, y, head, { face: 'label', size: 4.5, color: chosen !== undefined && (which === 'value' || chosen !== null) ? PAL.stampGreen : RED });
      items.push(h);
      y += h.height + 1;
      for (const choice of [...list, { label: 'more…', value: '\u0000more' }]) {
        const more = choice.value === '\u0000more';
        const on = !more && chosen !== undefined && chosen === choice.value;
        const t = s.txt(16, y, choice.label, { face: 'ui', size: 6, color: more ? PAL.inkFaded : on ? PAL.ink : PAL.inkSoft, bold: on });
        clip(t, W - 22);
        const rowH = Math.max(9, Math.ceil(t.displayHeight) + 1);
        const box = s.add.graphics();
        if (!more) {
          box.lineStyle(1, on ? RED : PAL.inkFaded, 1).strokeRect(7.5, y + 1.5, 5, 5);
          if (on) box.lineStyle(1.25, RED, 1).lineBetween(8, y + 4, 10, y + 6.5).lineBetween(10, y + 6.5, 13.5, y);
        }
        const zone = s.add.zone(4, y, W - 8, rowH).setOrigin(0, 0).setInteractive({ useHandCursor: true });
        const rowY = y;
        zone.on('pointerover', () => box.fillStyle(PAL.highlight, 0.18).fillRect(4, rowY, W - 8, rowH));
        zone.on('pointerout', () => {
          box.clear();
          if (!more) {
            box.lineStyle(1, on ? RED : PAL.inkFaded, 1).strokeRect(7.5, rowY + 1.5, 5, 5);
            if (on) box.lineStyle(1.25, RED, 1).lineBetween(8, rowY + 4, 10, rowY + 6.5).lineBetween(10, rowY + 6.5, 13.5, rowY);
          }
        });
        zone.on('pointerup', () => {
          services.audio.sfx('sfx.paper', { volume: 0.3, rate: 1.7 });
          if (more) return o.onMore(which);
          if (which === 'source') o.onSource(choice.value);
          else o.onValue(choice.value);
        });
        items.push(box, t, zone);
        this.rows.set(more ? `more:${which}` : `${which}:${choice.value ?? 'none'}`, { x: 0, y: rowY + rowH / 2 });
        y += rowH;
      }
      y += 3;
    };
    section('HOW DO YOU KNOW?', o.sources, o.source, 'source');
    if (o.values) section('WHAT IS TRUE?', [...o.values, { label: '— none of these: it has no value', value: null }], o.value, 'value');
    const done = !!o.source && (o.values === null || o.value !== undefined);
    if (done) {
      const r = s.txt(W / 2, y, 'Ready. Now the CONTESTED stamp.', { face: 'label', size: 4.5, color: PAL.stampGreen, align: 'center' }).setOrigin(0.5, 0);
      items.push(r);
      y += r.height + 3;
    }
    const H = y + 2;
    g.fillStyle(0x000000, 0.28).fillRect(3, 3, W, H);
    g.fillStyle(0xf2d8d0, 1).fillRect(0, 0, W, H);
    g.lineStyle(1, RED, 1).strokeRect(0.5, 0.5, W - 1, H - 1);
    // a carbon's torn top edge
    for (let x = 0; x < W; x += 4) g.fillStyle(0xe2c4bc, 1).fillTriangle(x, 0, x + 2, 2, x + 4, 0);
    this.body.add(items);
    // Beside the entry: to its right if there is room, else to its left; on the desk, never off the screen.
    const left = o.at.x + 30 + W > 636 ? o.at.x - 30 - W : o.at.x + 30;
    const bx = Phaser.Math.Clamp(left, 4, 636 - W);
    const by = Phaser.Math.Clamp(o.at.y - 20, 4, 356 - H);
    this.body.setPosition(Math.round(bx), Math.round(by));
    for (const [k, v] of this.rows) this.rows.set(k, { x: bx + W / 2, y: by + v.y });
    if (first && !services.settings.reducedMotion) {
      this.body.setAlpha(0).setScale(0.92);
      s.tweens.add({ targets: this.body, alpha: 1, scale: 1, duration: 130, ease: 'Back.easeOut' });
    }
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.container.destroy();
    this.o.onClose();
  }

  get active(): boolean {
    return !this.closed;
  }
}

/** One line: shrunk a little if it must be, then cut with an ellipsis. */
function clip(t: Phaser.GameObjects.Text, w: number): void {
  if (t.width > w) t.setScale(Math.max(0.8, w / t.width));
  while (t.displayWidth > w && t.text.length > 4) t.setText(`${t.text.slice(0, -2)}…`);
}
