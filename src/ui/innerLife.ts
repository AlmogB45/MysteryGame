/**
 * Presentation of the protagonist's inner life (src/sim/story/innerLife.ts): memory vignettes in a warm
 * palette, the evening journal, unsent letters, dreams over the sleep fade, and thoughts in the margin
 * at the desk.
 */
import Phaser from 'phaser';
import type { BaseScene } from '../scenes/BaseScene';
import type { RoomScene } from '../scenes/RoomScene';
import type { Dream, Memory } from '../content/schemas';
import type { MarginThought } from '../sim/story/innerLife';
import { letterChoices, writeJournal, writeLetter } from '../sim/story/innerLife';
import { services } from '../app/services';
import { PAL } from './palette';
import { dayToDate, formatOfficial } from '../sim/calendar/calendar';
import { toast } from './widgets';

/** "~~struck~~" in journal text: drawn with a combining long stroke. */
function strike(s: string): string {
  return s.replace(/~~(.+?)~~/g, (_m, x: string) => [...x].map((ch) => `${ch}̶`).join(''));
}

/**
 * A memory: the room goes warm. The only warm colour in Ostrel before the Garden; it fades back to grey
 * when the dialogue ends.
 */
export function playMemory(scene: RoomScene, m: Memory, done?: () => void): void {
  // One thing at a time: wait for a surprise card to be answered.
  if (scene.data.get('surprise')) return void scene.time.delayedCall(600, () => playMemory(scene, m, done));
  scene.data.set('remembering', true);
  const c = scene.add.container(0, 0).setDepth(1500);
  const img = scene.add.image(0, 0, m.bg).setOrigin(0, 0).setTint(0xffd8a0, 0xffd090, 0xf0b878, 0xe8b070);
  const wash = scene.add.rectangle(0, 0, 640, 360, PAL.sepiaLight, 0.22).setOrigin(0, 0).setBlendMode(Phaser.BlendModes.MULTIPLY);
  const vignette = scene.add.graphics();
  for (let i = 0; i < 10; i++) vignette.lineStyle(14, PAL.sepiaDark, 0.06 * (10 - i)).strokeRect(-7 + i * 6, -7 + i * 6, 654 - i * 12, 374 - i * 12);
  const title = scene.txt(320, 20, services.session!.text(m.title), { face: 'hand', size: 10, color: PAL.sepiaHighlight, align: 'center' }).setOrigin(0.5, 0);
  c.add([img, wash, vignette, title]);
  c.setAlpha(0);
  services.audio.sfx('sfx.music_box_wind', { volume: 0.25, rate: 0.9 });
  scene.tweens.add({ targets: c, alpha: 1, duration: services.settings.reducedMotion ? 1 : 900 });
  scene.time.delayedCall(700, () =>
    scene.playDialogue(m.dialogue, () => {
      scene.data.set('remembering', false);
      scene.tweens.add({ targets: c, alpha: 0, duration: services.settings.reducedMotion ? 1 : 1200, onComplete: () => c.destroy() });
      done?.();
    }),
  );
}

/** The journal: tonight's page on the right, earlier ones turned back on the left. */
export function openJournal(scene: RoomScene): void {
  const sim = services.session!;
  writeJournal(sim);
  const entries = [...sim.state.journal].sort((a, b) => a.day - b.day);
  let page = entries.length - 1;
  const m = scene.modalPanel(70, 24, 500, 312, 0xe8dcc0);
  const c = m.container;
  const g = scene.add.graphics();
  g.lineStyle(1, PAL.paperDark, 1).lineBetween(320, 30, 320, 330);
  for (let y = 56; y < 320; y += 13) g.lineStyle(1, 0x8aa0c0, 0.2).lineBetween(80, y, 312, y).lineBetween(328, y, 560, y);
  c.add(g);
  const layer = scene.add.container(0, 0);
  c.add(layer);
  const draw = () => {
    layer.removeAll(true);
    const one = (e: { day: number; text: string } | undefined, x: number) => {
      if (!e) return;
      layer.add(scene.txt(x, 36, formatOfficial(dayToDate(e.day)), { face: 'label', size: 6, color: PAL.stampRed }));
      const t = scene.txt(x, 52, strike(e.text) || '…', { face: 'hand', size: 8, color: PAL.inkBlue, wrap: 228, lineSpacing: 2 });
      if (t.height > 268) t.setScale(Math.max(0.7, 268 / t.height));
      layer.add(t);
    };
    one(entries[page - 1], 84);
    one(entries[page], 332);
    const prev = scene.button(84, 316, '‹ earlier', () => {
      page = Math.max(1, page - 1);
      draw();
    }, { w: 56, h: 13, size: 6 });
    const next = scene.button(500, 316, 'later ›', () => {
      page = Math.min(entries.length - 1, page + 1);
      draw();
    }, { w: 56, h: 13, size: 6 });
    prev.setDisabled(page <= 1);
    next.setDisabled(page >= entries.length - 1);
    layer.add([prev.container, next.container]);
  };
  draw();
  services.audio.sfx('sfx.page_turn', { volume: 0.5 });
}

/** Write to her: an opening, a middle, a closing; then into the biscuit tin. */
export function openLetterDesk(scene: RoomScene): void {
  const sim = services.session!;
  const ch = letterChoices(sim);
  const pick = [ch.openings.length - 1, ch.middles.length - 1, ch.closings.length - 1].map((n) => Math.max(0, n));
  const m = scene.modalPanel(130, 40, 380, 280, 0xeee4cc);
  const c = m.container;
  c.add(scene.txt(146, 50, 'A LETTER I CAN’T SEND', { face: 'label', size: 7, color: PAL.stampRed }));
  c.add(scene.txt(494, 50, `${sim.state.unsent.length} in the tin`, { face: 'hand', size: 7, color: PAL.inkSoft, align: 'right' }).setOrigin(1, 0));
  const layer = scene.add.container(0, 0);
  c.add(layer);
  const lists = [ch.openings, ch.middles, ch.closings];
  const draw = () => {
    layer.removeAll(true);
    let y = 70;
    lists.forEach((list, i) => {
      const t = scene.txt(160, y, list[pick[i]!] ?? '', { face: 'hand', size: 8, color: PAL.inkBlue, wrap: 300 });
      layer.add(t);
      if (list.length > 1) {
        const b = scene.button(470, y, '↻', () => {
          pick[i] = ((pick[i] ?? 0) + 1) % list.length;
          draw();
        }, { w: 20, h: 13, size: 7 });
        layer.add(b.container);
      }
      y += Math.max(24, t.height + 14);
    });
  };
  draw();
  const done = scene.button(380, 296, 'Fold it into the tin', () => {
    writeLetter(sim, lists.map((l, i) => l[pick[i]!] ?? '').filter(Boolean));
    services.audio.sfx('sfx.paper', { volume: 0.5 });
    m.close();
    toast(scene, 'Into the tin, with hers.', 'info', 40);
  }, { w: 120, h: 15, size: 7 });
  c.add(done.container);
  if (sim.state.flags[`letterWritten:${sim.state.day}`]) done.setDisabled(true);
  services.audio.sfx('sfx.page_turn', { volume: 0.4 });
}

/** A dream over the black of the sleep fade. */
export function playDream(scene: BaseScene, d: Dream, depth: number, done: () => void): void {
  const sim = services.session!;
  const c = scene.add.container(0, 0).setDepth(depth);
  const tint = parseInt(d.tint.slice(1), 16);
  const img = scene.add.image(320, 180, d.bg).setTint(tint).setAlpha(0);
  img.setScale(1.08);
  c.add(img);
  const reduced = services.settings.reducedMotion;
  scene.tweens.add({ targets: img, alpha: 0.55, duration: reduced ? 1 : 1600 });
  if (!reduced) scene.tweens.add({ targets: img, scale: 1.16, x: 312, duration: 9000 });
  let i = 0;
  let auto: Phaser.Time.TimerEvent | null = null;
  const line = scene.txt(320, 290, '', { face: 'hand', size: 9, color: PAL.paperLight, align: 'center', wrap: 460 }).setOrigin(0.5, 0.5).setAlpha(0);
  c.add(line);
  const shade = scene.add.rectangle(0, 0, 640, 360, 0, 0.001).setOrigin(0, 0).setInteractive();
  c.add(shade);
  let ended = false;
  const show = () => {
    if (ended) return;
    auto?.remove();
    const s = d.lines[i];
    if (s === undefined) {
      ended = true;
      scene.input.keyboard?.off('keydown-SPACE', show);
      scene.input.keyboard?.off('keydown-ENTER', show);
      scene.tweens.add({ targets: c, alpha: 0, duration: reduced ? 1 : 1200, onComplete: () => (c.destroy(), done()) });
      return;
    }
    const text = sim.text(s);
    line.setText(text).setAlpha(0);
    scene.tweens.add({ targets: line, alpha: 1, duration: reduced ? 1 : 900 });
    i++;
    // A dream moves on by itself; a click or a key only hurries it.
    auto = scene.time.delayedCall(Math.max(3200, text.length * 55), show);
  };
  shade.on('pointerup', show);
  scene.input.keyboard?.on('keydown-SPACE', show);
  scene.input.keyboard?.on('keydown-ENTER', show);
  scene.time.delayedCall(reduced ? 10 : 1400, show);
}

/**
 * A thought, pencilled on a scrap of paper tucked into the corner of the window glass. Hover (or click)
 * to linger: the rest of it comes, slowly. Fades by itself after a while.
 */
export function showMargin(scene: BaseScene, t: MarginThought, x: number, y: number, maxH = Infinity): Phaser.GameObjects.Container {
  const W = 116;
  const c = scene.add.container(x, y).setDepth(1300).setRotation(-0.025);
  const bg = scene.add.graphics();
  const text = scene.txt(6, 8, t.text, { face: 'hand', size: 7, color: PAL.ink, wrap: W - 12 });
  const more = t.linger ? scene.txt(6, text.y + text.height + 3, '', { face: 'hand', size: 6, color: PAL.inkSoft, wrap: W - 12 }) : null;
  const paint = () => {
    // Kept within maxH (on the desk it must stop above the request tag, B-136): the writing shrinks a little
    // rather than the note growing over what lies below it.
    const natural = text.height + (more && more.text ? 3 + more.height : 0);
    const k = Math.max(0.72, Math.min(1, (maxH - 14) / Math.max(1, natural)));
    text.setScale(k);
    if (more) {
      more.setScale(k);
      more.setY(text.y + text.height * k + 3);
    }
    const h = Math.max(24, (more && more.text ? more.y + more.height * k : text.y + text.height * k) + 6);
    bg.clear();
    bg.fillStyle(0x000000, 0.18).fillRect(2, 2, W, h);
    bg.fillStyle(0xeee4cc, 0.97).fillRect(0, 0, W, h);
    // A torn bottom edge and a bit of tape.
    bg.fillStyle(0xeee4cc, 0.97);
    for (let i = 0; i < W; i += 6) bg.fillTriangle(i, h, i + 6, h, i + 3, h + 2);
    bg.fillStyle(0xd8d0a0, 0.75).fillRect(W / 2 - 14, -3, 28, 7);
  };
  c.add([bg, text]);
  if (more) c.add(more);
  paint();
  c.setAlpha(0);
  scene.tweens.add({ targets: c, alpha: 1, duration: 1400 });
  let typed = 0;
  let typing: Phaser.Time.TimerEvent | null = null;
  const linger = () => {
    if (!more || !t.linger || typing) return;
    typing = scene.time.addEvent({
      delay: 45,
      loop: true,
      callback: () => {
        typed++;
        more.setText(t.linger!.slice(0, typed));
        paint();
        if (typed >= t.linger!.length) typing?.remove();
      },
    });
    services.audio.sfx('sfx.paper', { volume: 0.15, rate: 1.4 });
  };
  const hit = scene.add.zone(0, 0, W, text.y + text.height + 8).setOrigin(0, 0).setInteractive({ useHandCursor: !!t.linger });
  c.add(hit);
  hit.on('pointerover', () => scene.time.delayedCall(600, () => hit.input && linger()));
  hit.on('pointerdown', linger);
  // He doesn't hold on to it forever.
  scene.time.delayedCall(t.linger ? 45000 : 20000, () => c.active && scene.tweens.add({ targets: c, alpha: 0, duration: 3000, onComplete: () => c.destroy() }));
  return c;
}
