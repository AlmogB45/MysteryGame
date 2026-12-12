/**
 * The day's own way of working, at the desk (Round 9, docs/ROUND9.md §2):
 *  - the power cut: the desk by lamplight (a pool that follows the hand) until the generator at noon;
 *  - Oske at his door: his shape in the frosted glass all morning, and what he makes of each stamp;
 *  - Mr Fell's stopwatch: a watch on the wall timing each case against its par, ticks and crosses;
 *  - the pocket day: his hatch (open a few minutes in every half hour, its latch heard first), and the coat
 *    that slides in from the edge of the desk when something pocketable is picked up.
 * The rules live in the sim (Shift.dark/watched/par/fellAtHatch/pocket); this only shows them.
 */
import Phaser from 'phaser';
import type { BaseScene } from '../scenes/BaseScene';
import type { ActResult, Shift } from '../sim/shift/shift';
import type { Doc } from '../sim/cases/types';
import { services } from '../app/services';
import { PAL } from './palette';
import { toast } from './widgets';
import { TUNING } from '../sim/tuning';
import { t } from '../i18n/i18n';

const DESK_Y = 144;
const LAMP_R = 86;
/** Mr Fell's watch and hatch, on the wall below the notice board. */
const WATCH = { x: 520, y: 112 };
const HATCH = new Phaser.Geom.Rectangle(548, 92, 44, 40);
/** His coat, over the back of the chair at the desk's left edge: drop pocketable papers here. */
const COAT = new Phaser.Geom.Rectangle(0, 236, 92, 96);

export class DeskMechanics {
  private dark: Phaser.GameObjects.RenderTexture | null = null;
  private lit = false;
  private oske: Phaser.GameObjects.Graphics | null = null;
  private watch: Phaser.GameObjects.Graphics | null = null;
  private watchText: Phaser.GameObjects.Text | null = null;
  private hatch: Phaser.GameObjects.Graphics | null = null;
  private hatchState: 'open' | 'soon' | 'shut' = 'shut';
  private coat: Phaser.GameObjects.Container | null = null;

  constructor(
    private scene: BaseScene,
    private shift: Shift,
  ) {}

  build(): void {
    const s = this.scene;
    if (this.shift.mechanic('power-cut')) {
      if (!s.textures.exists('desk.lamppool')) {
        const g = s.make.graphics({}, false);
        for (let i = 28; i > 0; i--) g.fillStyle(0xffffff, 0.05 + (1 - i / 28) * 0.05).fillCircle(LAMP_R, LAMP_R, (LAMP_R * i) / 28);
        g.generateTexture('desk.lamppool', LAMP_R * 2, LAMP_R * 2);
        g.destroy();
      }
      // Above the papers and the rack (they are what is dark), under the panels (the Handbook, 3000).
      this.dark = s.add.renderTexture(0, DESK_Y, 640, 360 - DESK_Y).setOrigin(0, 0).setDepth(1290);
      this.lit = !this.shift.dark();
      if (this.lit) this.dark.setVisible(false);
    }
    if (this.shift.mechanic('watched')) this.oske = s.add.graphics().setDepth(20);
    if (this.shift.mechanic('stopwatch')) {
      this.watch = s.add.graphics().setDepth(20);
      this.watchText = s.txt(WATCH.x, WATCH.y + 16, '', { face: 'label', size: 5, color: PAL.paperLight, align: 'center' }).setOrigin(0.5, 0).setDepth(21);
    }
    if (this.shift.mechanic('pocket')) {
      this.hatch = s.add.graphics().setDepth(19);
      this.buildCoat();
    }
    this.tick(this.shift.clock);
  }

  /** Every game minute (from the desk's clock). */
  tick(clock: number): void {
    // Noon: the generator in the basement, a bang, and the lights.
    if (this.dark && !this.lit && !this.shift.dark()) {
      this.lit = true;
      services.audio.sfx('sfx.realize', { volume: 0.5, rate: 0.7 });
      toast(this.scene, t('mech.lights'), 'good', 150);
      this.scene.tweens.add({ targets: this.dark, alpha: 0, duration: 1400, onComplete: () => this.dark?.setVisible(false) });
    }
    if (this.oske) this.drawOske(this.shift.watched());
    if (this.watch) this.drawWatch(clock);
    if (this.hatch) {
      const st = this.shift.fellAtHatch(clock);
      if (st !== this.hatchState) {
        if (st === 'soon') services.audio.sfx('sfx.drawer_close', { volume: 0.35, rate: 1.4 });
        if (st === 'open') services.audio.sfx('sfx.door', { volume: 0.3, rate: 1.5 });
        this.hatchState = st;
      }
      this.drawHatch(st);
    }
  }

  /** Every frame: the lamp's pool follows the hand in the dark. */
  frame(): void {
    if (!this.dark || this.lit) return;
    const p = this.scene.input.activePointer;
    this.dark.clear();
    this.dark.fill(0x05060c, 0.8);
    const x = p.worldX || 320,
      y = (p.worldY || 250) - DESK_Y;
    this.dark.erase('desk.lamppool', x - LAMP_R, y - LAMP_R);
    this.dark.erase('desk.lamppool', x - LAMP_R, y - LAMP_R);
  }

  /** What the day's watchers made of a stamp. */
  afterVerdict(res: ActResult): void {
    const s = this.scene;
    if (res.watched) {
      toast(s, t(`mech.watch.${res.watched}.${this.shift.verdicts.length % 3}`), res.watched === 'right' ? 'info' : 'bad', 150);
    }
    if (res.fell) {
      const f = res.fell;
      toast(s, t('mech.fell', { mark: f.tick ? '✓' : '✗', minutes: f.minutes, par: f.par }), f.tick ? 'good' : 'bad', 120);
    }
  }

  // ------------------------------------------------------------------ Oske at his door

  private drawOske(here: boolean): void {
    const g = this.oske as Phaser.GameObjects.Graphics;
    g.clear();
    if (!here) return;
    // His shape against the frosted glass of his door (346..386 × 76..144; the glass 350..382 × 80..110).
    g.fillStyle(0x2a2a30, 0.75).fillEllipse(366, 90, 12, 14);
    g.fillRect(357, 96, 18, 14);
    g.fillStyle(0x2a2a30, 0.5).fillRect(354, 98, 24, 12);
  }

  // ------------------------------------------------------------------ Mr Fell's watch

  private drawWatch(clock: number): void {
    const g = this.watch as Phaser.GameObjects.Graphics;
    g.clear();
    const c = this.shift.current;
    const serving = !!c && !this.shift.verdicts.some((v) => v.caseId === c.id);
    const par = c ? this.shift.par(c) : TUNING.round9.parBase;
    const used = serving ? Math.max(0, clock - this.shift.caseStarted) : 0;
    const over = used > par;
    g.fillStyle(0x000000, 0.35).fillCircle(WATCH.x + 1, WATCH.y + 2, 13);
    g.fillStyle(PAL.steel, 1).fillCircle(WATCH.x, WATCH.y, 13);
    g.fillStyle(PAL.cream, 1).fillCircle(WATCH.x, WATCH.y, 11);
    g.fillStyle(PAL.steel, 1).fillRect(WATCH.x - 2, WATCH.y - 16, 4, 4);
    // The par as a red arc; the hand sweeps the minutes of this case.
    const a0 = -Math.PI / 2;
    const parA = a0 + Math.min(1, par / 30) * Math.PI * 2;
    g.lineStyle(2, PAL.stampRed, 0.55).beginPath().arc(WATCH.x, WATCH.y, 9, parA, a0 + Math.PI * 2 - 0.001).strokePath();
    const a = a0 + Math.min(1, used / 30) * Math.PI * 2;
    g.lineStyle(1, over ? PAL.stampRed : PAL.ink, 1).lineBetween(WATCH.x, WATCH.y, WATCH.x + Math.cos(a) * 9, WATCH.y + Math.sin(a) * 9);
    g.fillStyle(PAL.ink, 1).fillCircle(WATCH.x, WATCH.y, 1.2);
    const ticks = this.shift.fellBook.filter((f) => f.tick).length;
    const crosses = this.shift.fellBook.length - ticks;
    this.watchText?.setText(`FELL ${serving ? `${used}/${par}` : `PAR ${par}`}  ✓${ticks} ✗${crosses}`);
  }

  // ------------------------------------------------------------------ the hatch and the coat

  private drawHatch(st: 'open' | 'soon' | 'shut'): void {
    const g = this.hatch as Phaser.GameObjects.Graphics;
    const { x, y, width: w, height: h } = HATCH;
    g.clear();
    g.fillStyle(PAL.woodDark, 1).fillRect(x - 2, y - 2, w + 4, h + 4);
    if (st === 'open') {
      // Mr Fell: spectacles, a parting like a ruler, his watch in his hand.
      g.fillStyle(0x1a1a1e, 1).fillRect(x, y, w, h);
      g.fillStyle(0xc8a888, 1).fillEllipse(x + w / 2, y + 18, 18, 22);
      g.fillStyle(0x3a3028, 1).fillRect(x + w / 2 - 9, y + 6, 18, 5);
      g.lineStyle(1, PAL.ink, 1).strokeCircle(x + w / 2 - 4, y + 18, 3).strokeCircle(x + w / 2 + 4, y + 18, 3);
      g.fillStyle(0x2a2e3a, 1).fillRect(x + 4, y + 30, w - 8, 10);
    } else {
      // The hatch's shutter; rattling when he is about to open it.
      const dx = st === 'soon' ? (Math.random() < 0.5 ? -1 : 1) : 0;
      g.fillStyle(PAL.wood, 1).fillRect(x + dx, y, w, h);
      for (let k = 1; k < 5; k++) g.fillStyle(PAL.woodDark, 1).fillRect(x + dx, y + k * 8, w, 1);
      g.fillStyle(PAL.brass, 1).fillRect(x + w / 2 - 3 + dx, y + h / 2 - 1, 6, 3);
    }
  }

  private buildCoat(): void {
    const s = this.scene;
    // Under the papers (the one being carried shows above it), over the desk and its buttons.
    const c = s.add.container(-COAT.width - 10, COAT.y).setDepth(5);
    const g = s.add.graphics();
    g.fillStyle(0x000000, 0.3).fillRect(4, 4, COAT.width, COAT.height);
    g.fillStyle(0x3a3f4a, 1).fillRect(0, 0, COAT.width, COAT.height);
    g.fillStyle(0x2a2e36, 1).fillRect(COAT.width / 2 - 2, 0, 4, COAT.height);
    g.lineStyle(1, 0x5a606a, 1).strokeRect(16, 30, 26, 30);
    g.fillStyle(0x23262d, 1).fillRect(17, 31, 24, 6);
    c.add(g);
    c.add(s.txt(COAT.width / 2, COAT.height - 14, t('mech.coat'), { face: 'label', size: 5, color: PAL.paperLight, align: 'center' }).setOrigin(0.5, 0));
    c.setVisible(false);
    this.coat = c;
  }

  /** A paper picked up or let go: the coat comes to hand for something that can go in it. */
  dragging(doc: Doc, on: boolean): void {
    if (!this.coat || !doc.pocket) return;
    const coat = this.coat;
    this.scene.tweens.killTweensOf(coat);
    if (on) coat.setVisible(true);
    this.scene.tweens.add({ targets: coat, x: on ? 0 : -COAT.width - 10, duration: on ? 180 : 260, ease: on ? 'Back.easeOut' : 'Quad.easeIn', onComplete: () => !on && coat.setVisible(false) });
  }

  /** Let go over the coat: into the pocket (or seen doing it). Returns true if the paper has gone. */
  dropped(doc: Doc, x: number, y: number): boolean {
    if (!this.coat || !doc.pocket || !COAT.contains(x, y)) return false;
    const r = this.shift.pocket(doc.id);
    if (!r) return false;
    if (r === 'caught') {
      services.audio.sfx('sfx.wrong', { volume: 0.6, rate: 0.8 });
      toast(this.scene, t('mech.pocket.caught'), 'bad', 220);
    } else {
      services.audio.sfx('sfx.paper', { volume: 0.4, rate: 0.7 });
      toast(this.scene, t('mech.pocket.ok'), 'good', 160);
    }
    this.dragging(doc, false);
    return true;
  }

  /** For tests. */
  hatchNow(): 'open' | 'soon' | 'shut' {
    return this.hatchState;
  }
  isDark(): boolean {
    return !!this.dark && !this.lit;
  }
}
