/**
 * Round 11 (docs/ROUND11.md) on screen: his thought as it happens (a quiet line across the top), and a small
 * card of choices (the stove, the kiosk) or reading (the notebook of what he knows).
 */
import Phaser from 'phaser';
import type { BaseScene } from '../scenes/BaseScene';
import type { RoomScene } from '../scenes/RoomScene';
import { services } from '../app/services';
import { PAL } from './palette';
import { asideFor, markAside, type AsidePlace } from '../sim/world/errands';

/**
 * (Under a card or a lesson, over the room: depth 1950, below the modal slot's 2000.)
 * A thought, shown across the top of the screen in warm italic: no box to close, no "he thinks" — it comes,
 * stays long enough to be read, and goes. A tap sends it away sooner.
 */
export function showThought(scene: BaseScene, text: string, depth = 1950, top = 10): Phaser.GameObjects.Container {
  const W = 500;
  const c = scene.add.container(320, top).setDepth(depth);
  const t = scene.txt(0, 8, text, { face: 'ui', size: 8.5, color: 0xeee2c4, italic: true, align: 'center', wrap: W - 40, lineSpacing: 3 }).setOrigin(0.5, 0);
  const h = t.height + 16;
  const w = Math.min(W, t.width + 44);
  const bg = scene.add.graphics();
  bg.fillStyle(0x0e0c0a, 0.82).fillRoundedRect(-w / 2, 0, w, h, 4);
  bg.lineStyle(1, 0x8a7a5a, 0.6).strokeRoundedRect(-w / 2 + 0.5, 0.5, w - 1, h - 1, 4);
  const mark = scene.txt(-w / 2 + 10, 7, '✎', { size: 8, color: 0x8a7a5a });
  const hit = scene.add.zone(-w / 2, 0, w, h).setOrigin(0, 0).setInteractive({ useHandCursor: true });
  c.add([bg, mark, t, hit]);
  c.setAlpha(0);
  const reduced = services.settings.reducedMotion;
  const hold = 4200 + text.length * 45;
  const out = () => {
    if (!c.active) return;
    scene.tweens.killTweensOf(c);
    scene.tweens.add({ targets: c, alpha: 0, duration: reduced ? 150 : 700, onComplete: () => c.destroy() });
  };
  scene.tweens.add({ targets: c, alpha: 1, y: reduced ? top : { from: top - 6, to: top }, duration: reduced ? 150 : 600, ease: 'Sine.easeOut' });
  const timer = scene.time.delayedCall(hold, out);
  hit.on('pointerup', () => {
    timer.remove();
    out();
  });
  return c;
}

/**
 * Offer today's thought for a place, once the scene is quiet (no dialogue, card or calendar leaf); gives up
 * after a while rather than interrupt something long.
 */
export function offerThought(scene: RoomScene, where: AsidePlace, busy: () => boolean, delay = 1800, top = 10): void {
  const g = scene.sim;
  const a = asideFor(g, where);
  if (!a) return;
  let tries = 0;
  const attempt = (): void => {
    if (!scene.scene.isActive()) return;
    if (busy()) {
      if (++tries < 40) scene.time.delayedCall(700, attempt);
      return;
    }
    markAside(g, a);
    showThought(scene, g.text(a.text), 1950, top);
  };
  scene.time.delayedCall(delay, attempt);
}

export interface Choice {
  label: string;
  /** A small grey line under the label (what it costs, what it does). */
  note?: string;
  disabled?: boolean;
  fn: () => void;
}

/** A card with a title, a paragraph and a few choices, in the room's modal slot. Choosing closes it. */
export function choiceCard(scene: RoomScene, title: string, body: string, choices: Choice[], fill = 0xece4d0): { close(): void } {
  const W = 300;
  // Measure first, then build at the right height.
  const probe = scene.txt(0, 0, body, { face: 'ui', size: 8, wrap: W - 28, lineSpacing: 3 });
  const bodyH = probe.height;
  probe.destroy();
  const rowH = 24;
  const h = 34 + bodyH + 10 + choices.length * rowH + 8;
  const x = 320 - W / 2,
    y = Math.max(8, 170 - h / 2);
  const m = scene.modalPanel(x, y, W, h, fill);
  const c = m.container;
  c.add(scene.txt(x + 14, y + 10, title.toUpperCase(), { face: 'label', size: 6.5, color: PAL.stampRed }));
  c.add(scene.txt(x + 14, y + 26, body, { face: 'ui', size: 8, color: 0x1c1a16, wrap: W - 28, lineSpacing: 3 }));
  let by = y + 34 + bodyH + 10;
  for (const ch of choices) {
    const b = scene.button(x + 14, by, ch.label, () => {
      m.close();
      ch.fn();
    }, { w: ch.note ? 130 : W - 28, h: 18, size: 7.5, face: 'label', bg: PAL.paper, bgHover: PAL.paperLight, border: PAL.ink, disabled: ch.disabled });
    c.add(b.container);
    if (ch.note) c.add(scene.txt(x + 152, by + 4, ch.note, { face: 'ui', size: 7, color: PAL.inkSoft, wrap: W - 166 }));
    by += rowH;
  }
  return m;
}

/**
 * A card that reads a list a page at a time (the notebook of what he knows grows long by Act III): it opens
 * on the last page, the newest, with Earlier / Later to turn back and forth.
 */
export function pagedCard(scene: RoomScene, title: string, items: string[], empty: string, fill = 0xf2ecdc, maxBody = 210): void {
  const W = 340;
  const wrap = W - 28;
  const style = { face: 'ui' as const, size: 8, wrap, lineSpacing: 3 };
  // Pages by measured height, so nothing ever runs off the card.
  const pages: string[][] = [];
  let cur: string[] = [];
  let used = 0;
  for (const it of items) {
    const probe = scene.txt(0, 0, it, style);
    const hh = probe.height + 6;
    probe.destroy();
    if (cur.length && used + hh > maxBody) {
      pages.push(cur);
      cur = [];
      used = 0;
    }
    cur.push(it);
    used += hh;
  }
  if (cur.length || !pages.length) pages.push(cur);
  const show = (p: number): void => {
    const lines = pages[p]!.length ? pages[p]! : [empty];
    const h = 34 + maxBody + 40;
    const x = 320 - W / 2,
      y = 180 - h / 2;
    const m = scene.modalPanel(x, y, W, h, fill);
    const c = m.container;
    c.add(scene.txt(x + 14, y + 10, title.toUpperCase(), { face: 'label', size: 6.5, color: PAL.stampRed }));
    if (pages.length > 1) c.add(scene.txt(x + W - 26, y + 11, `page ${p + 1} of ${pages.length}`, { face: 'label', size: 5.5, color: PAL.inkFaded }).setOrigin(1, 0));
    let ty = y + 28;
    for (const l of lines) {
      const t = scene.txt(x + 14, ty, l, { ...style, color: 0x1c1a16 });
      c.add(t);
      ty += t.height + 6;
    }
    const by = y + h - 26;
    const btn = (bx: number, w: number, label: string, fn: () => void, disabled = false) =>
      c.add(scene.button(bx, by, label, fn, { w, h: 18, size: 7.5, face: 'label', bg: PAL.paper, bgHover: PAL.paperLight, border: PAL.ink, disabled }).container);
    btn(x + 14, 90, '‹ Earlier', () => {
      m.close();
      show(p - 1);
    }, p === 0);
    btn(x + 108, 90, 'Later ›', () => {
      m.close();
      show(p + 1);
    }, p >= pages.length - 1);
    btn(x + W - 104, 90, 'Close', () => m.close());
  };
  show(pages.length - 1);
}
