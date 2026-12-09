/**
 * The rulebook binder, opened: today's active clauses grouped by section, newest amendments marked.
 * At the desk every clause can be an end of a thread: click one and the book closes on it.
 */
import Phaser from 'phaser';
import type { BaseScene } from '../scenes/BaseScene';
import type { Rule } from '../content/schemas';
import { PAL } from './palette';
import { services } from '../app/services';

/** Room for clauses on one side of the binder (from y 60 to the page foot). */
const PAGE_H = 232;

export class RulebookPanel {
  readonly container: Phaser.GameObjects.Container;
  private page = 0;
  private pages: Rule[][] = [];
  private pageLayer: Phaser.GameObjects.Container;

  constructor(
    private scene: BaseScene,
    rules: Rule[],
    private day: number,
    private opts: { selecting: boolean; tying?: boolean; onSelect: (ruleId: string) => void; onClose: () => void; selected: string[] },
  ) {
    const c = scene.add.container(0, 0).setDepth(3000);
    const shade = scene.add.rectangle(0, 0, 640, 360, 0x000000, 0.45).setOrigin(0, 0).setInteractive();
    shade.on('pointerup', () => this.close());
    c.add(shade);
    c.add(scene.add.image(110, 46, 'desk.binder_open').setOrigin(0, 0).setInteractive());
    this.pageLayer = scene.add.container(0, 0);
    c.add(this.pageLayer);
    // Paginate: ~5 clauses per side, two sides per spread.
    const sorted = [...rules].sort((a, b) => a.section.localeCompare(b.section) || a.from - b.from);
    const newest = [...rules].filter((r) => r.from === day && day > 1);
    const ordered = [...newest, ...sorted.filter((r) => !newest.includes(r))];
    // Each side holds as many clauses as fit (measured at the current text size), not a fixed four.
    let side: Rule[] = [];
    let used = 0;
    for (const r of ordered) {
      const h = this.measure(r);
      if (side.length && used + h > PAGE_H) {
        this.pages.push(side);
        side = [];
        used = 0;
      }
      side.push(r);
      used += h + 4;
    }
    if (side.length) this.pages.push(side);
    const prev = scene.button(118, 300, '‹ Prev', () => this.turn(-1), { w: 50, h: 14, size: 7, bg: PAL.inkBlue, bgHover: PAL.ink, border: PAL.paperDark, textColor: PAL.paperLight });
    const next = scene.button(472, 300, 'Next ›', () => this.turn(1), { w: 50, h: 14, size: 7, bg: PAL.inkBlue, bgHover: PAL.ink, border: PAL.paperDark, textColor: PAL.paperLight });
    const close = scene.button(512, 50, '✕', () => this.close(), { w: 14, h: 14, size: 8, bg: PAL.paperLight, border: PAL.ink });
    c.add([prev.container, next.container, close.container]);
    if (opts.selecting) {
      const hint = scene.txt(320, 38, opts.tying ? 'Click the clause to tie your thread to.' : 'Click a clause to tie a thread to it, then the entry it governs.', { size: 7, color: PAL.highlight, align: 'center' });
      hint.setOrigin(0.5);
      // On a dark strip: over the booth window behind it, it couldn't be read.
      c.add(scene.add.rectangle(320, 38, hint.width + 14, hint.height + 4, 0x000000, 0.7));
      c.add(hint);
    }
    this.container = c;
    this.render();
    services.audio.sfx('sfx.page_turn', { volume: 0.6 });
  }

  /** How tall a clause stands on the page (title, text and its gap). */
  private measure(r: Rule): number {
    const s = this.scene;
    const title = s.txt(0, 0, `${r.section.toUpperCase()} · ${r.title}`, { face: 'label', size: 5, wrap: 180 });
    const body = s.txt(0, 0, services.session ? services.session.text(r.text.trim()) : r.text.trim(), { face: 'type', size: 6, wrap: 180, lineSpacing: 1 });
    const h = title.height + 1 + body.height + 4;
    title.destroy();
    body.destroy();
    return h;
  }

  private turn(d: number): void {
    const n = Math.ceil(this.pages.length / 2);
    this.page = Math.max(0, Math.min(n - 1, this.page + d));
    services.audio.sfx('sfx.page_turn', { volume: 0.5, rate: 1.1 });
    this.render();
  }

  private render(): void {
    const s = this.scene;
    this.pageLayer.removeAll(true);
    const sides = [this.pages[this.page * 2], this.pages[this.page * 2 + 1]];
    sides.forEach((rules, side) => {
      const x0 = side === 0 ? 126 : 330;
      let y = 60;
      for (const r of rules ?? []) {
        const isNew = r.from === this.day && this.day > 1;
        const sel = this.opts.selected.includes(r.id);
        const title = s.txt(x0, y, `${r.section.toUpperCase()} · ${r.title}`, { face: 'label', size: 5, color: isNew ? PAL.stampRed : PAL.inkSoft, wrap: 180 });
        const body = s.txt(x0, y + title.height + 1, services.session ? services.session.text(r.text.trim()) : r.text.trim(), { face: 'type', size: 6, color: PAL.ink, wrap: 180, lineSpacing: 1 });
        const h = title.height + 1 + body.height + 4;
        const bg = s.add.graphics();
        if (sel) bg.fillStyle(PAL.highlight, 0.3).fillRect(x0 - 3, y - 2, 186, h);
        this.pageLayer.add([bg, title, body]);
        if (r.memo) {
          const m = s.txt(x0 + 180, y + h - 9, `AMENDED ${r.memo.date} · ${r.memo.author}`, { face: 'label', size: 4, color: PAL.stampRed, align: 'right' });
          m.setOrigin(1, 0).setAlpha(0.8);
          this.pageLayer.add(m);
        }
        if (isNew) {
          const tab = s.add.rectangle(x0 - 6, y + 2, 3, 8, PAL.stampRed).setOrigin(0, 0);
          this.pageLayer.add(tab);
        }
        if (r.steer) body.setFontStyle('italic');
        const zone = s.add.zone(x0 - 3, y - 2, 186, h).setOrigin(0, 0).setInteractive({ useHandCursor: this.opts.selecting });
        zone.on('pointerover', () => this.opts.selecting && bg.fillStyle(PAL.highlight, 0.15).fillRect(x0 - 3, y - 2, 186, h));
        zone.on('pointerout', () => {
          bg.clear();
          if (sel) bg.fillStyle(PAL.highlight, 0.3).fillRect(x0 - 3, y - 2, 186, h);
        });
        zone.on('pointerup', () => {
          if (!this.opts.selecting) return;
          this.opts.onSelect(r.id);
          this.close();
        });
        this.pageLayer.add(zone);
        y += h + 4;
      }
    });
    const n = Math.max(1, Math.ceil(this.pages.length / 2));
    const pn = s.txt(320, 320, `page ${this.page + 1} of ${n}`, { size: 7, color: PAL.paperLight, align: 'center' });
    pn.setOrigin(0.5, 0);
    this.pageLayer.add(pn);
  }

  close(): void {
    this.container.destroy();
    this.opts.onClose();
  }
}
