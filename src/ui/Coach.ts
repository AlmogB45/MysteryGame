/**
 * Coach marks: short, step-by-step lessons the first time a part of the game comes up. A step can
 * spotlight a named anchor (scenes register screen rectangles) and either wait for the player to do
 * the thing (a UI event) or wait for "Next". Lessons come from content/tutorials/*.yaml and are
 * remembered in settings (per machine, not per save). Every lesson is also a Handbook page.
 */
import Phaser from 'phaser';
import type { BaseScene } from '../scenes/BaseScene';
import { services } from '../app/services';
import { shownKey } from '../settings/settings';
import type { Tutorial } from '../content/schemas';
import { PAL } from './palette';

const CARD_W = 214;

export class Coach {
  private anchors = new Map<string, Phaser.Geom.Rectangle>();
  private lesson: Tutorial | null = null;
  private step = 0;
  private queue: string[] = [];
  private layer: Phaser.GameObjects.Container | null = null;
  private pulse: Phaser.Tweens.Tween | null = null;

  /** `keys`: SPACE / ENTER press "Next" (the desk routes its own SPACE, so it passes false). */
  constructor(
    private scene: BaseScene,
    keys = true,
  ) {
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.clear());
    if (keys) {
      const press = (e: KeyboardEvent) => {
        if ((e.key === ' ' || e.key === 'Enter') && this.blocking) this.advance();
      };
      scene.input.keyboard?.on('keydown', press);
      scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => scene.input.keyboard?.off('keydown', press));
    }
  }

  /** Register a screen rectangle a lesson can point at. */
  anchor(name: string, x: number, y: number, w: number, h: number): void {
    this.anchors.set(name, new Phaser.Geom.Rectangle(x, y, w, h));
  }

  /** Is a lesson on screen? (The desk pauses its clock while one is.) */
  get active(): boolean {
    return !!this.lesson;
  }

  /** Is the lesson waiting for "Next" (rather than for the player to act)? Keys are held back then. */
  get blocking(): boolean {
    return !!this.lesson && !this.lesson.steps[this.step]?.wait;
  }

  seen(id: string): boolean {
    return services.settings.tutorialsSeen.includes(id);
  }

  private markSeen(id: string): void {
    if (this.seen(id)) return;
    services.updateSettings({ tutorialsSeen: [...services.settings.tutorialsSeen, id] });
  }

  /** Start a lesson if hints are on and it hasn't been shown before. */
  offer(id: string): void {
    if (!id || !services.settings.tutorials || this.seen(id)) return;
    const t = services.content.tutorials.get(id);
    if (!t) return;
    const s = services.session;
    if (t.if && s && !s.test(t.if)) return;
    if (this.lesson) {
      if (this.lesson.id !== id && !this.queue.includes(id)) this.queue.push(id);
      return;
    }
    this.lesson = t;
    this.step = 0;
    this.render();
  }

  /** A UI event happened (bell, inspect-on, finding, stamped…). Advances a waiting step. */
  event(name: string): void {
    const steps = this.lesson?.steps ?? [];
    const st = steps[this.step];
    if (st?.wait === name) return this.next();
    // A clerk who does the next thing while still reading this card ("Read the request first", then
    // clicks an entry): take it, rather than wait later for something already done.
    const ahead = steps[this.step + 1];
    if (st && !st.wait && ahead?.wait === name) {
      this.step++;
      this.next();
    }
  }

  /** Close the current lesson (and mark it seen). */
  dismiss(): void {
    if (this.lesson) this.markSeen(this.lesson.id);
    this.lesson = null;
    this.queue = [];
    this.clear();
  }

  /** Move on (test hook / keyboard). */
  advance(): void {
    this.next();
  }

  private next(): void {
    if (!this.lesson) return;
    this.step++;
    if (this.step >= Math.max(1, this.lesson.steps.length)) {
      this.markSeen(this.lesson.id);
      this.lesson = null;
      this.clear();
      const q = this.queue.shift();
      if (q) this.scene.time.delayedCall(400, () => this.offer(q));
      return;
    }
    this.render();
  }

  private clear(): void {
    this.pulse?.stop();
    this.pulse = null;
    this.layer?.destroy();
    this.layer = null;
  }

  private text(s: string): string {
    const g = services.session;
    const K = services.settings.keys;
    const keyed = s.replace(/\[key:(\w+)\]/g, (_, k: string) => shownKey((K as unknown as Record<string, string>)[k] ?? k));
    return g ? g.text(keyed) : keyed;
  }

  private render(): void {
    this.clear();
    const t = this.lesson;
    if (!t) return;
    const sc = this.scene;
    const steps = t.steps.length ? t.steps : [{ text: t.page, target: undefined, wait: undefined }];
    const st = steps[this.step]!;
    const target = st.target ? this.anchors.get(st.target) : undefined;
    const layer = sc.add.container(0, 0).setDepth(9500);
    this.layer = layer;
    // Spotlight: dim everything but the target. Not interactive: the player can act through it.
    const dim = sc.add.graphics();
    const a = 0.42;
    if (target) {
      const r = target;
      dim.fillStyle(0x000000, a);
      dim.fillRect(0, 0, 640, r.y);
      dim.fillRect(0, r.bottom, 640, 360 - r.bottom);
      dim.fillRect(0, r.y, r.x, r.height);
      dim.fillRect(r.right, r.y, 640 - r.right, r.height);
      const ring = sc.add.graphics();
      ring.lineStyle(1.5, PAL.highlight, 1).strokeRect(r.x - 1.5, r.y - 1.5, r.width + 3, r.height + 3);
      layer.add([dim, ring]);
      if (!services.settings.reducedMotion) this.pulse = sc.tweens.add({ targets: ring, alpha: 0.3, duration: 550, yoyo: true, repeat: -1 });
    } else {
      dim.fillStyle(0x000000, 0.25).fillRect(0, 0, 640, 360);
      layer.add(dim);
    }
    // The card: beside the target, never on top of it.
    const body = sc.txt(10, 22, this.text(st.text), { face: 'ui', size: 7, color: PAL.ink, wrap: CARD_W - 20, lineSpacing: 2 });
    const h = body.height + 46;
    let cx = 320 - CARD_W / 2,
      cy = 180 - h / 2;
    if (target) {
      const below = target.bottom + 8 + h < 356;
      const above = target.y - 8 - h > 4;
      cy = below ? target.bottom + 8 : above ? target.y - 8 - h : 180 - h / 2;
      cx = Phaser.Math.Clamp(target.centerX - CARD_W / 2, 4, 636 - CARD_W);
      if (!below && !above) cx = target.centerX < 320 ? Math.min(636 - CARD_W, target.right + 8) : Math.max(4, target.x - 8 - CARD_W);
    }
    const card = sc.add.container(Math.round(cx), Math.round(cy));
    const bg = sc.add.graphics();
    bg.fillStyle(0x000000, 0.35).fillRect(3, 3, CARD_W, h);
    bg.fillStyle(0xf4ecd0, 1).fillRect(0, 0, CARD_W, h);
    bg.lineStyle(1, PAL.ink, 1).strokeRect(0.5, 0.5, CARD_W - 1, h - 1);
    bg.fillStyle(PAL.stampRed, 1).fillRect(0, 0, 3, h);
    const head = sc.txt(10, 6, `${t.title.toUpperCase()}${steps.length > 1 ? `  ·  ${this.step + 1}/${steps.length}` : ''}`, { face: 'label', size: 5.5, color: PAL.stampRed });
    card.add([bg, head, body]);
    const by = h - 20;
    if (st.wait) {
      card.add(sc.txt(10, by + 3, '(go on — do it)', { face: 'hand', size: 6.5, color: PAL.inkSoft }));
    } else {
      const nb = sc.button(CARD_W - 64, by, this.step + 1 >= steps.length ? 'Got it' : 'Next ▸', () => this.next(), { w: 56, h: 14, size: 7, face: 'label', bg: PAL.lamp, bgHover: PAL.highlight, border: PAL.ink });
      card.add(nb.container);
    }
    const skip = sc.txt(st.wait ? CARD_W - 40 : CARD_W - 104, by + 3, 'skip', { face: 'label', size: 5, color: PAL.inkFaded }).setInteractive({ useHandCursor: true });
    skip.on('pointerup', () => this.dismiss());
    card.add(skip);
    layer.add(card);
    card.setAlpha(0);
    sc.tweens.add({ targets: card, alpha: 1, duration: 180 });
  }
}
