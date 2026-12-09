/**
 * Notes for a New Clerk (the scene key is still 'Handbook'): every tutorial page, grouped by section, readable at any time from the pause
 * menu. Pages whose `if` isn't met yet (tools not unlocked) stay hidden so nothing is spoiled.
 */
import Phaser from 'phaser';
import { BaseScene } from './BaseScene';
import { services } from '../app/services';
import { shownKey } from '../settings/settings';
import { PAL } from '../ui/palette';
import type { Tutorial } from '../content/schemas';

const SECTIONS: Tutorial['section'][] = ['Basics', 'The desk', 'Tools', 'Evenings', 'Investigation', 'Act V'];

export class HandbookScene extends BaseScene {
  private from = '';
  private pageLayer!: Phaser.GameObjects.Container;
  private listLayer!: Phaser.GameObjects.Container;
  private current = '';

  constructor() {
    super('Handbook');
  }

  create(data: { from: string; page?: string }): void {
    this.setupScene();
    this.scene.bringToTop();
    this.from = data.from;
    this.add.rectangle(0, 0, 640, 360, 0x000000, 0.65).setOrigin(0, 0).setInteractive();
    const g = this.add.graphics();
    // A clothbound binder, open.
    g.fillStyle(PAL.stampBlue, 1).fillRect(30, 20, 580, 320);
    g.fillStyle(PAL.paperLight, 1).fillRect(38, 26, 280, 308);
    g.fillStyle(0xf2ead4, 1).fillRect(322, 26, 280, 308);
    g.fillStyle(PAL.paperShadow, 1).fillRect(318, 26, 4, 308);
    for (let y = 40; y < 330; y += 36) g.fillStyle(PAL.steel, 1).fillCircle(320, y, 3);
    this.txt(48, 32, 'NOTES FOR A NEW CLERK', { face: 'label', size: 7, color: PAL.stampRed });
    this.txt(48, 42, 'Office of Closed Records · for internal use', { face: 'type', size: 5, color: PAL.inkFaded });
    this.listLayer = this.add.container(0, 0);
    this.pageLayer = this.add.container(0, 0);
    const pages = this.pages();
    this.current = data.page && pages.some((p) => p.id === data.page) ? data.page : (pages[0]?.id ?? '');
    this.renderList();
    this.renderPage();
    this.button(540, 314, 'Close', () => this.close(), { w: 56, h: 14, size: 7, face: 'label', bg: PAL.paper, bgHover: PAL.paperLight, border: PAL.ink });
    this.input.keyboard?.on('keydown-ESC', () => this.close());
    this.input.keyboard?.on('keydown-DOWN', () => this.step(1));
    this.input.keyboard?.on('keydown-UP', () => this.step(-1));
  }

  private pages(): Tutorial[] {
    const s = services.session;
    return [...services.content.tutorials.values()].filter((t) => !t.if || !s || s.test(t.if)).sort((a, b) => SECTIONS.indexOf(a.section) - SECTIONS.indexOf(b.section) || a.order - b.order);
  }

  private step(d: number): void {
    const pages = this.pages();
    const i = pages.findIndex((p) => p.id === this.current);
    const next = pages[Phaser.Math.Clamp(i + d, 0, pages.length - 1)];
    if (next) {
      this.current = next.id;
      this.renderList();
      this.renderPage();
    }
  }

  private renderList(): void {
    this.listLayer.removeAll(true);
    let y = 56;
    let x = 48;
    let section = '';
    for (const p of this.pages()) {
      // Two columns on the left page.
      if (y > 312) {
        x += 134;
        y = 56;
        section = '';
      }
      if (p.section !== section) {
        section = p.section;
        y += 3;
        this.listLayer.add(this.txt(x, y, section.toUpperCase(), { face: 'label', size: 5, color: PAL.inkFaded }));
        y += 9;
      }
      const on = p.id === this.current;
      const t = this.txt(x + 6, y, `${on ? '▸ ' : ''}${p.title}`, { face: 'ui', size: 6.5, color: on ? PAL.stampRed : PAL.ink, wrap: 124 });
      t.setInteractive({ useHandCursor: true }).on('pointerup', () => {
        this.current = p.id;
        services.audio.sfx('sfx.page_turn', { volume: 0.5 });
        this.renderList();
        this.renderPage();
      });
      this.listLayer.add(t);
      y += Math.max(10, t.height + 1);
    }
  }

  private renderPage(): void {
    this.pageLayer.removeAll(true);
    const p = services.content.tutorials.get(this.current);
    if (!p) return;
    const s = services.session;
    const K = services.settings.keys as unknown as Record<string, string>;
    const text = p.page.trim().replace(/\[key:(\w+)\]/g, (_, k: string) => shownKey(K[k] ?? k));
    this.pageLayer.add(this.txt(334, 34, p.title.toUpperCase(), { face: 'label', size: 7, color: PAL.stampRed, wrap: 256 }));
    this.pageLayer.add(this.txt(334, 50, s ? s.text(text) : text, { face: 'ui', size: 7, color: PAL.ink, wrap: 258, lineSpacing: 3 }));
  }

  private close(): void {
    this.scene.stop();
    if (this.from && this.scene.isPaused(this.from)) this.scene.resume(this.from);
  }
}
