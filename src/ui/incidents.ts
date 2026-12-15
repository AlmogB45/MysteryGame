/**
 * Round 17 (docs/ROUND17.md, D-089): trouble at the window, played at the desk. The sim decides who does what
 * (src/sim/story/incidents.ts) and what each response costs; this plays it: the gun and the shutter, the alarm bell,
 * the constables and the porter walking in behind the glass, ink on the pane, a crack, a torn permit, a faint.
 *
 * Every incident ends in exactly one call to `host.resolve(response)`, which applies the cost and gives the words,
 * then `done()` lets the desk carry on (the papers go back, the next is called).
 */
import Phaser from 'phaser';
import type { BaseScene } from '../scenes/BaseScene';
import type { Incident } from '../sim/story/incidents';
import { makeWalker, type WalkerSpec } from './walker';
import { PAL } from './palette';
import { services } from '../app/services';
import { keyHint } from './keys';

/** The window's glass, in screen coordinates. */
export const GLASS = new Phaser.Geom.Rectangle(10, 4, 324, 119);
/** The counter's fixtures: the shutter lever and the alarm push, left of the speaking grille. */
export const LEVER = { x: 26, y: 131 };
export const ALARM = { x: 52, y: 132 };

/** A Hall constable (dark blue, a helmet's shadow) and the porter (brown coat), side-on. */
const CONSTABLE: WalkerSpec = { clothes: 0, head: 2, eyes: 0, mouth: 0, hair: 1, extra: 0, clothesTint: 0x26304a, hairTint: 0x1e1e22 };
const PORTER: WalkerSpec = { clothes: 0, head: 1, eyes: 0, mouth: 0, hair: 4, extra: 0, clothesTint: 0x5a4632, hairTint: 0xb8b0a0 };

export interface IncidentHost {
  scene: BaseScene;
  /** The person at the window (their front portrait), or null when they have gone. */
  portraitNow(): Phaser.GameObjects.Container | null;
  /** Take the portrait off the desk's hands (the incident will see them out). */
  releasePortrait(): Phaser.GameObjects.Container | null;
  /** The side-on figure of this person. */
  walkerOf(): WalkerSpec | null;
  windowMask: Phaser.Display.Masks.GeometryMask;
  face: { x: number; y: number };
  say(text: string, aside?: boolean, tone?: string): void;
  /** Their papers grabbed back off the desk (the snatch, the gun ignored). */
  papersSnatched(): void;
  /** Pay for it (the sim), and get the words for how it ended. */
  resolve(response: string): string;
  /** Leaves a mark on the glass for the rest of the day (ink, a crack). */
  markGlass(kind: 'ink' | 'crack', x: number, y: number): void;
  wipeGlass(): void;
  oskeNote(text: string): void;
}

interface Choice {
  label: string;
  key?: string;
  run: () => void;
}

export class IncidentPlayer {
  private card: Phaser.GameObjects.Container | null = null;
  private timer: Phaser.Time.TimerEvent | null = null;
  private vignette: Phaser.GameObjects.Graphics | null = null;
  private shutter: Phaser.GameObjects.Container | null = null;
  private ended = false;
  private keys: { key: string; fn: () => void }[] = [];

  constructor(
    private h: IncidentHost,
    private inc: Incident,
    private done: () => void,
  ) {}

  /** Test hook: answer the open prompt (by its index), as a click would. */
  choose = (_i: number): void => undefined;

  play(): void {
    const h = this.h;
    h.say(this.inc.line, false, this.inc.kind === 'faint' ? 'sad' : 'angry');
    switch (this.inc.kind) {
      case 'gun':
        return this.gun();
      case 'ink':
        return this.ink();
      case 'fist':
        return this.fist();
      case 'tear':
        return this.tear();
      case 'snatch':
        return this.snatch();
      case 'faint':
        return this.faint();
      case 'sitdown':
        return this.sitdown();
    }
  }

  // ------------------------------------------------------------------ the gun

  private gun(): void {
    const h = this.h;
    services.audio.sfx('sfx.revolver_cock', { volume: 0.9 });
    const reduced = services.settings.reducedMotion;
    // The room closes in: a dark-red ring round the edges, pulsing like a pulse.
    const v = h.scene.add.graphics().setDepth(7400);
    this.vignette = v;
    const draw = (k: number) => {
      v.clear();
      for (let i = 0; i < 10; i++) v.lineStyle(8, 0x5a0a0a, (0.06 + 0.04 * k) * (1 - i / 10)).strokeRect(i * 7, i * 7, 640 - i * 14, 360 - i * 14);
    };
    draw(1);
    if (!reduced) {
      h.scene.cameras.main.shake(160, 0.004);
      h.scene.tweens.add({ targets: { k: 0 }, k: 1, duration: 420, yoyo: true, repeat: -1, onUpdate: (tw) => draw(tw.getValue() ?? 0) });
    }
    const relaxed = services.settings.timer === 'relaxed' || services.settings.timer === 'off';
    let shut = false;
    const ringed = () => {
      this.clearPrompt();
      services.audio.sfx('sfx.alarm_bell', { volume: 0.8 });
      if (shut) {
        // Behind the steel: the bell, boots, a scuffle; then the shutter goes up on two constables holding him.
        h.scene.time.delayedCall(1300, () => {
          this.escort(() => this.finish('shutter-alarm'), true);
          this.raiseShutter();
        });
      } else {
        // The bell before the steel: he turns at it, and they have him on the floor of the hall.
        const p = h.portraitNow();
        if (p && !reduced) h.scene.tweens.add({ targets: p, y: p.y + 40, angle: -6, duration: 380, ease: 'Quad.easeIn', delay: 700 });
        h.scene.time.delayedCall(800, () => this.escort(() => this.finish('alarm'), false));
      }
    };
    const pull = () => {
      if (shut) return;
      shut = true;
      this.clearPrompt();
      this.dropShutter();
      // Steel between you: now ring for the guard (or don't).
      h.scene.time.delayedCall(350, () =>
        this.prompt('Ring for the guard.', [{ label: 'RING THE ALARM', key: 'alarm', run: ringed }], relaxed ? 9000 : 6000, () => {
          // Nobody rang: fists on the steel, then the street door. The shutter goes up on nobody.
          services.audio.sfx('sfx.glass_thud', { volume: 0.5, rate: 0.7 });
          this.releaseSilently();
          h.scene.time.delayedCall(900, () => {
            this.raiseShutter();
            this.finish('shutter');
          });
        }),
      );
    };
    this.prompt('A gun. PULL THE SHUTTER.', [
      { label: 'PULL THE SHUTTER', key: 'shutter', run: pull },
      { label: 'RING THE ALARM', key: 'alarm', run: ringed },
    ], relaxed ? 6500 : 4200, () => {
      // Frozen: he reaches through the grille for his papers and walks out.
      h.papersSnatched();
      this.walkAway(() => this.finish('none'), false);
    });
  }

  // ------------------------------------------------------------------ the others

  private ink(): void {
    const h = this.h;
    services.audio.sfx('sfx.ink_splash', { volume: 0.8 });
    if (!services.settings.reducedMotion) h.scene.cameras.main.shake(90, 0.002);
    h.markGlass('ink', h.face.x + Phaser.Math.Between(-30, 30), h.face.y + Phaser.Math.Between(10, 50));
    h.scene.time.delayedCall(700, () =>
      this.walkAway(
        () =>
          this.prompt('Ink all over the glass.', [
            { label: 'WIPE IT (2 MIN)', run: () => (h.wipeGlass(), this.finish('wipe')) },
            { label: 'LEAVE IT', run: () => this.finish('none') },
          ], 0),
        true,
      ),
    );
  }

  private fist(): void {
    const h = this.h;
    services.audio.sfx('sfx.glass_thud', { volume: 0.9 });
    const reduced = services.settings.reducedMotion;
    if (!reduced) h.scene.cameras.main.shake(120, 0.005);
    h.scene.time.delayedCall(260, () => {
      services.audio.sfx('sfx.glass_thud', { volume: 1, rate: 0.9 });
      if (!reduced) h.scene.cameras.main.shake(140, 0.006);
      h.markGlass('crack', h.face.x + Phaser.Math.Between(-60, 60), h.face.y + Phaser.Math.Between(30, 70));
    });
    h.scene.time.delayedCall(900, () => this.walkAway(() => this.finish('none'), true));
  }

  private tear(): void {
    const h = this.h;
    services.audio.sfx('sfx.paper_tear', { volume: 0.8 });
    // Scraps of card flutter down behind the counter.
    if (!services.settings.reducedMotion) {
      for (let i = 0; i < 9; i++) {
        const g = h.scene.add.graphics().setDepth(6).setMask(h.windowMask);
        g.fillStyle(PAL.paperLight, 1).fillRect(-3, -2, 6, 4);
        g.lineStyle(1, PAL.paperShadow, 1).strokeRect(-3, -2, 6, 4);
        g.setPosition(h.face.x + Phaser.Math.Between(-16, 16), h.face.y + 44);
        h.scene.tweens.add({ targets: g, y: GLASS.bottom + 6, x: g.x + Phaser.Math.Between(-24, 24), angle: Phaser.Math.Between(-200, 200), duration: Phaser.Math.Between(700, 1300), delay: i * 40, ease: 'Sine.easeIn', onComplete: () => g.destroy() });
      }
    }
    h.scene.time.delayedCall(1100, () => this.walkAway(() => this.finish('none'), true));
  }

  private snatch(): void {
    const h = this.h;
    services.audio.sfx('sfx.paper_slide', { volume: 0.9, rate: 1.4 });
    h.papersSnatched();
    let caught = false;
    this.walkAway(() => undefined, false, 420);
    this.prompt('He has run with the papers.', [{ label: 'RING THE ALARM', key: 'alarm', run: () => {
      caught = true;
      this.clearPrompt();
      services.audio.sfx('sfx.alarm_bell', { volume: 0.7 });
      h.scene.time.delayedCall(1200, () => this.finish('alarm'));
    } }], services.settings.timer === 'normal' ? 2600 : 4400, () => !caught && this.finish('none'));
  }

  private faint(): void {
    const h = this.h;
    const p = h.portraitNow();
    // They go down behind the counter.
    if (p) h.scene.tweens.add({ targets: p, y: p.y + 90, angle: 8, duration: services.settings.reducedMotion ? 1 : 700, ease: 'Quad.easeIn' });
    h.scene.time.delayedCall(800, () =>
      this.prompt('Someone has fainted at the window.', [
        { label: 'RING FOR THE PORTER', key: 'alarm', run: () => {
          this.clearPrompt();
          services.audio.sfx('sfx.alarm_bell', { volume: 0.5 });
          h.scene.time.delayedCall(900, () => this.helper(PORTER, () => this.finish('alarm')));
        } },
        { label: 'LEAVE IT TO THE QUEUE', run: () => (this.clearPrompt(), h.scene.time.delayedCall(600, () => this.finish('none'))) },
      ], 0),
    );
  }

  private sitdown(): void {
    const h = this.h;
    const p = h.portraitNow();
    if (p) h.scene.tweens.add({ targets: p, y: p.y + 28, duration: services.settings.reducedMotion ? 1 : 500, ease: 'Sine.easeOut' });
    h.scene.time.delayedCall(700, () =>
      this.prompt('They will not move.', [
        { label: 'RING FOR THE GUARD', key: 'alarm', run: () => {
          this.clearPrompt();
          services.audio.sfx('sfx.alarm_bell', { volume: 0.6 });
          h.scene.time.delayedCall(900, () => this.escort(() => this.finish('alarm'), false));
        } },
        { label: 'WAIT IT OUT (20 MIN)', run: () => (this.clearPrompt(), this.walkAway(() => this.finish('wait'), true, 1600)) },
      ], 0),
    );
  }

  // ------------------------------------------------------------------ pieces

  /** A prompt card over the desk: what to do, a button each, and (with a time) a draining bar. */
  private prompt(title: string, choices: Choice[], ms: number, onTimeout?: () => void): void {
    const h = this.h;
    this.clearPrompt();
    const c = h.scene.add.container(0, 0).setDepth(7600);
    const W = 300,
      x0 = 320 - W / 2,
      y0 = 150;
    const t = h.scene.txt(320, y0 + 6, title.toUpperCase(), { face: 'label', size: 7, color: 0xf4ecd8, align: 'center' }).setOrigin(0.5, 0);
    const H = 26 + t.height + (ms ? 8 : 0);
    const g = h.scene.add.graphics();
    g.fillStyle(0x000000, 0.4).fillRect(x0 + 3, y0 + 3, W, H);
    g.fillStyle(0x3a1410, 0.95).fillRect(x0, y0, W, H);
    g.lineStyle(1.5, PAL.stampRed, 1).strokeRect(x0 + 0.75, y0 + 0.75, W - 1.5, H - 1.5);
    c.add([g, t]);
    const bw = Math.floor((W - 16 - (choices.length - 1) * 6) / choices.length);
    this.keys = [];
    choices.forEach((ch, i) => {
      const hint = ch.key ? keyHint(ch.key === 'shutter' ? services.settings.keys.shutter : services.settings.keys.alarm) : '';
      const b = h.scene.button(x0 + 8 + i * (bw + 6), y0 + t.height + 10, `${ch.label}${hint}`, () => ch.run(), { w: bw, h: 14, size: 5.5, face: 'label', bg: i === 0 ? PAL.stampRed : PAL.paper, bgHover: i === 0 ? 0xb04a40 : PAL.paperLight, border: 0x6a2a22, textColor: i === 0 ? PAL.paperLight : PAL.ink });
      c.add(b.container);
      if (ch.key) this.keys.push({ key: ch.key === 'shutter' ? services.settings.keys.shutter : services.settings.keys.alarm, fn: ch.run });
    });
    this.choose = (i: number) => choices[i]?.run();
    if (ms) {
      const bar = h.scene.add.graphics();
      c.add(bar);
      const st = { k: 1 };
      h.scene.tweens.add({ targets: st, k: 0, duration: ms, onUpdate: () => bar.clear().fillStyle(0xf0c040, 1).fillRect(x0 + 8, y0 + H - 6, (W - 16) * st.k, 2) });
      this.timer = h.scene.time.delayedCall(ms, () => {
        this.clearPrompt();
        onTimeout?.();
      });
    }
    if (!services.settings.reducedMotion) {
      c.setScale(1.15).setAlpha(0);
      h.scene.tweens.add({ targets: c, scale: 1, alpha: 1, duration: 120, ease: 'Back.easeOut' });
    }
    this.card = c;
  }

  /** A key pressed while a prompt is open (the desk forwards S and A). */
  key(name: string): boolean {
    const k = this.keys.find((x) => x.key === name);
    if (!k) return false;
    k.fn();
    return true;
  }

  private clearPrompt(): void {
    this.timer?.remove();
    this.timer = null;
    this.card?.destroy();
    this.card = null;
    this.keys = [];
    this.choose = () => undefined;
  }

  /** The steel shutter rolled down over the glass, hard. */
  private dropShutter(): void {
    const h = this.h;
    services.audio.sfx('sfx.shutter_down', { volume: 0.9 });
    const c = h.scene.add.container(0, 0).setDepth(30).setMask(h.windowMask);
    const g = h.scene.add.graphics();
    for (let y = GLASS.y; y < GLASS.bottom; y += 7) {
      g.fillStyle(0x6a6e74, 1).fillRect(GLASS.x, y, GLASS.width, 6);
      g.fillStyle(0x8a8e94, 1).fillRect(GLASS.x, y, GLASS.width, 1.5);
      g.fillStyle(0x3a3e44, 1).fillRect(GLASS.x, y + 5, GLASS.width, 1);
    }
    g.fillStyle(0x2a2e34, 1).fillRect(GLASS.x, GLASS.bottom - 5, GLASS.width, 5);
    c.add(g);
    c.y = -GLASS.height;
    h.scene.tweens.add({ targets: c, y: 0, duration: services.settings.reducedMotion ? 1 : 230, ease: 'Quad.easeIn', onComplete: () => !services.settings.reducedMotion && h.scene.cameras.main.shake(140, 0.006) });
    this.shutter = c;
  }

  private raiseShutter(): void {
    const s = this.shutter;
    if (!s) return;
    this.shutter = null;
    this.h.scene.tweens.add({ targets: s, y: -GLASS.height, duration: services.settings.reducedMotion ? 1 : 600, ease: 'Sine.easeInOut', onComplete: () => s.destroy() });
  }

  /** Two constables come in from the right, and walk the person out to the left between them. */
  private escort(then: () => void, quick: boolean): void {
    const h = this.h;
    const front = h.releasePortrait();
    const Y = h.face.y;
    const x0 = front?.x ?? h.face.x;
    front?.destroy();
    const who = makeWalker(h.scene, h.walkerOf(), x0, Y);
    const g1 = makeWalker(h.scene, CONSTABLE, quick ? x0 + 34 : 380, Y);
    const g2 = makeWalker(h.scene, CONSTABLE, quick ? x0 - 30 : 410, Y);
    for (const w of [who, g1, g2]) w.container.setDepth(5).setMask(h.windowMask);
    services.audio.sfx('sfx.footsteps', { volume: 0.5, rate: 1.1 });
    const reduced = services.settings.reducedMotion;
    const come = { t: 0 };
    h.scene.tweens.add({
      targets: come,
      t: 1,
      duration: quick || reduced ? 1 : 900,
      onUpdate: () => {
        g1.container.x = 380 + (x0 + 34 - 380) * come.t;
        g2.container.x = 410 + (x0 - 30 - 410) * come.t;
        g1.pose(come.t * Math.PI * 4);
        g2.pose(come.t * Math.PI * 4 + 1);
      },
      onComplete: () => {
        const go = { t: 0 };
        h.scene.tweens.add({
          targets: go,
          t: 1,
          delay: 400,
          duration: reduced ? 1 : 1500,
          ease: 'Sine.easeIn',
          onUpdate: () => {
            for (const [w, off] of [[g2, -30], [who, 0], [g1, 34]] as const) {
              w.container.x = x0 + off + (-120 - x0) * go.t;
              w.pose(go.t * Math.PI * 6 + off);
            }
          },
          onComplete: () => {
            for (const w of [who, g1, g2]) w.container.destroy();
            then();
          },
        });
      },
    });
  }

  /** The porter comes, sees to them, and they go together. */
  private helper(spec: WalkerSpec, then: () => void): void {
    const h = this.h;
    const front = h.releasePortrait();
    front?.destroy();
    const porter = makeWalker(h.scene, spec, 380, h.face.y);
    porter.container.setDepth(5).setMask(h.windowMask);
    const st = { t: 0 };
    h.scene.tweens.add({
      targets: st,
      t: 1,
      duration: services.settings.reducedMotion ? 1 : 1700,
      onUpdate: () => {
        porter.container.x = 380 + (-80 - 380) * st.t;
        porter.pose(st.t * Math.PI * 8);
      },
      onComplete: () => {
        porter.container.destroy();
        then();
      },
    });
  }

  /** They turn and go (quick: walking fast), out to the left. */
  private walkAway(then: () => void, slow: boolean, delay = 0): void {
    const h = this.h;
    const front = h.releasePortrait();
    if (!front) return void h.scene.time.delayedCall(delay, then);
    const x0 = front.x;
    front.destroy();
    const w = makeWalker(h.scene, h.walkerOf(), x0, h.face.y);
    w.container.setDepth(5).setMask(h.windowMask);
    const st = { t: 0 };
    h.scene.tweens.add({
      targets: st,
      t: 1,
      delay,
      duration: services.settings.reducedMotion ? 1 : slow ? 1100 : 600,
      ease: 'Sine.easeIn',
      onUpdate: () => {
        w.container.x = x0 + (-60 - x0) * st.t;
        w.pose(st.t * Math.PI * (slow ? 5 : 8));
      },
      onComplete: () => {
        w.container.destroy();
        then();
      },
    });
  }

  /** He goes while the shutter is down (nobody sees). */
  private releaseSilently(): void {
    this.h.releasePortrait()?.destroy();
  }

  /** How it ended: the sim pays for it; the words go in the margin; the desk carries on. */
  private finish(response: string): void {
    if (this.ended) return;
    this.ended = true;
    this.clearPrompt();
    this.vignette?.destroy();
    this.vignette = null;
    this.raiseShutter();
    const h = this.h;
    // Whoever is still at the window when it ends walks off (the ink, the tear: already gone).
    if (h.portraitNow()) this.walkAway(() => undefined, true);
    const words = h.resolve(response);
    if (words) h.oskeNote(words);
    this.done();
  }
}
