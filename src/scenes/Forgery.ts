/**
 * The forgery: the office after hours, Oske's old Tellmark, a sheet of Heronmark Bond. Choose the form
 * revision, paper, letter shapes, ink and date; trace the Warden's signature; stamp the heron; send it up.
 * Nothing tells you if it is right. The warden at Gate Nine will.
 */
import Phaser from 'phaser';
import { BaseScene } from './BaseScene';
import { Coach } from '../ui/Coach';
import { services } from '../app/services';
import { PAL } from '../ui/palette';
import { toast } from '../ui/widgets';
import type { Game } from '../sim/game';
import { FORGERY_OPTIONS, forgeryAvailable, submitForgery, type ForgeryChoice } from '../sim/act5/act5';
import { formatOfficial } from '../sim/calendar/calendar';

/** The Warden's signature, as a path to trace (sheet coordinates). */
const SIGNATURE: [number, number][] = [
  [0, 18], [6, 4], [10, 14], [14, 2], [18, 16], [24, 10], [30, 14], [36, 6], [40, 14], [46, 8], [52, 15], [58, 8], [64, 14], [70, 8], [76, 15], [84, 12], [92, 18], [100, 14], [108, 18], [118, 16], [126, 20],
];

export class ForgeryScene extends BaseScene {
  private coach!: Coach;
  private sim!: Game;
  private choice!: ForgeryChoice;
  private sheet!: Phaser.GameObjects.Container;
  private rows!: Phaser.GameObjects.Container;
  private traceG!: Phaser.GameObjects.Graphics;
  private samples: { x: number; y: number }[] = [];
  private tracing = false;
  private readonly sigX = 250;
  private readonly sigY = 196; // on the sheet, above the stamp (it used to sit below the paper)

  constructor() {
    super('Forgery');
  }

  create(): void {
    this.setupScene();
    this.sim = services.session as Game;

    this.coach = new Coach(this);
    this.time.delayedCall(1200, () => this.coach.offer('forgery.intro'));    this.choice = { revision: forgeryAvailable(this.sim).blankH2 ? 4 : 3, paper: 'bond', typeface: 'imperial', ink: 'pilcher', date: 'official', trace: 0, stamped: false };
    this.samples = [];
    this.add.image(0, 0, 'bg.typewriter_desk').setOrigin(0, 0);
    this.add.image(380, 266, 'desk.typewriter').setOrigin(0, 0);
    this.sheet = this.add.container(0, 0);
    this.rows = this.add.container(0, 0);
    this.traceG = this.add.graphics().setDepth(50);
    services.audio.music('music.strings_tense', { fadeMs: 2000 });
    services.audio.ambience('ambience.office', { fadeMs: 1000 });
    this.renderRows();
    this.renderSheet();
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (this.inSig(p.worldX, p.worldY)) {
        this.tracing = true;
        this.samples = [];
      }
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (!this.tracing || !p.isDown) return;
      this.samples.push({ x: p.worldX - this.sigX, y: p.worldY - this.sigY });
      this.drawTrace();
    });
    this.input.on('pointerup', () => {
      if (!this.tracing) return;
      this.tracing = false;
      this.choice.trace = this.scoreTrace();
      this.renderSheet();
    });
    this.fadeIn(800);
    // Along the foot of the screen, clear of the choices and the sheet.
    toast(this, 'The office, after hours. One lamp. Take your time.', 'info', 349);
  }

  private inSig(x: number, y: number): boolean {
    return x > this.sigX - 10 && x < this.sigX + 140 && y > this.sigY - 10 && y < this.sigY + 34;
  }

  private scoreTrace(): number {
    if (this.samples.length < 8) return 0;
    const path: { x: number; y: number }[] = [];
    for (let i = 0; i + 1 < SIGNATURE.length; i++) {
      const [x1, y1] = SIGNATURE[i]!,
        [x2, y2] = SIGNATURE[i + 1]!;
      for (let t = 0; t < 1; t += 0.2) path.push({ x: x1 + (x2 - x1) * t, y: y1 + (y2 - y1) * t });
    }
    const near = (p: { x: number; y: number }, set: { x: number; y: number }[], d: number) => set.some((q) => Math.hypot(p.x - q.x, p.y - q.y) <= d);
    const coverage = path.filter((p) => near(p, this.samples, 6)).length / path.length;
    const stray = this.samples.filter((s) => !near(s, path, 7)).length / this.samples.length;
    return Math.max(0, Math.min(1, coverage * (1 - stray * 0.6)));
  }

  /** Test hook: set a trace score directly. */
  testTrace(v: number): void {
    this.choice.trace = v;
    this.renderSheet();
  }

  private drawTrace(): void {
    const g = this.traceG;
    g.clear();
    const ink = this.choice.ink === 'verdigris' ? PAL.verdigris : PAL.inkBlue;
    g.lineStyle(1.5, ink, 1);
    for (let i = 1; i < this.samples.length; i++) {
      const a = this.samples[i - 1]!,
        b = this.samples[i]!;
      if (Math.hypot(a.x - b.x, a.y - b.y) < 12) g.lineBetween(this.sigX + a.x, this.sigY + a.y, this.sigX + b.x, this.sigY + b.y);
    }
  }

  private renderRows(): void {
    this.rows.removeAll(true);
    const av = forgeryAvailable(this.sim);
    const row = (y: number, label: string, opts: readonly { v: unknown; label: string }[], key: keyof ForgeryChoice, enabled: (v: unknown) => boolean) => {
      this.rows.add(this.txt(16, y, label, { face: 'label', size: 5.5, color: PAL.paperLight }));
      opts.forEach((o, i) => {
        const on = this.choice[key] === o.v;
        const b = this.button(16 + i * 72, y + 9, o.label, () => {
          (this.choice[key] as unknown) = o.v;
          services.audio.sfx('sfx.typewriter_key', { volume: 0.6 });
          this.renderRows();
          this.renderSheet();
        }, { w: 68, h: 13, size: 6, disabled: !enabled(o.v), bg: PAL.soot, bgHover: PAL.sootLight, border: PAL.paperDark, textColor: PAL.paperLight });
        b.setSelected(on);
        if (on) b.label.setColor('#2a2e3a');
        this.rows.add(b.container);
      });
    };
    row(12, av.blankH2 ? 'FORM REVISION (Pim’s blank)' : 'FORM REVISION', FORGERY_OPTIONS.revision, 'revision', (v) => !av.blankH2 || v === 4);
    row(40, 'PAPER', FORGERY_OPTIONS.paper, 'paper', (v) => v === 'bond' || av.paper);
    row(68, 'LETTERS', FORGERY_OPTIONS.typeface, 'typeface', (v) => v === 'imperial' || av.vale);
    row(96, 'INK', FORGERY_OPTIONS.ink, 'ink', (v) => v === 'pilcher' || av.verdigris);
    row(124, 'DATE', FORGERY_OPTIONS.date, 'date', () => true);
    const stamp = this.button(16, 160, this.choice.stamped ? 'Stamped with the heron' : 'Stamp it with the heron', () => {
      this.choice.stamped = true;
      services.audio.sfx('sfx.stamp_heron', { volume: 1 });
      this.shake(60, 0.003);
      this.renderRows();
      this.renderSheet();
    }, { w: 150, h: 16, size: 7, disabled: !this.sim.state.act5.heronStamp || this.choice.stamped, bg: PAL.verdigris, bgHover: PAL.grassDark, border: PAL.paperDark, textColor: PAL.paperLight });
    this.rows.add(stamp.container);
    this.rows.add(this.txt(16, 184, av.carrow ? "Trace the Warden's signature on the sheet: hold the button and follow the faint line." : "You have never seen the Warden's hand. You will have to guess at it.", { face: 'hand', size: 7, color: PAL.paperShadow, wrap: 220 }));
    const send = this.button(16, 318, 'Send it up (the misrouted tray)', () => this.send(), { w: 180, h: 18, size: 8, bg: PAL.lamp, bgHover: PAL.highlight, border: PAL.ink, textColor: PAL.ink });
    const leave = this.button(204, 318, 'Leave it', () => this.leave(), { w: 70, h: 18, size: 8, bg: PAL.soot, bgHover: PAL.sootLight, border: PAL.paperDark, textColor: PAL.paperLight });
    this.rows.add([send.container, leave.container]);
  }

  private renderSheet(): void {
    this.sheet.removeAll(true);
    const c = this.choice;
    const stock = c.paper === 'heronmark' ? 'doc.heron' : 'doc.form';
    this.sheet.add(this.add.image(240, 30, stock).setOrigin(0, 0).setScale(1.05));
    const ink = c.ink === 'verdigris' ? PAL.verdigris : PAL.inkBlue;
    const date = c.date === 'official' ? formatOfficial({ y: 388, m: 4, d: 4 }) : c.date === 'g15' ? '4 April, G.15' : '4 April, G.16';
    const f = this.sim.state.family;
    const text = `FORM H-2 · REV. ${c.revision}\nRECLASSIFICATION OF RESIDENT\n\nName: ${f.protagonist} ${f.surname}\nIndex: F0 — PURE (by re-examination)\nTo be admitted at Gate Nine and entered in the Heron Register.\n\n${date}`;
    const t = this.txt(252, 50, text, { face: 'type', size: c.typeface === 'vale' ? 6.6 : 6.2, color: ink, wrap: 160, lineSpacing: 2, italic: c.typeface === 'vale' });
    this.sheet.add(t);
    // The faint guide for the Warden's signature.
    const av = forgeryAvailable(this.sim);
    const g = this.add.graphics();
    if (av.carrow) {
      g.lineStyle(1, PAL.inkFaded, 0.35);
      for (let i = 0; i + 1 < SIGNATURE.length; i++) g.lineBetween(this.sigX + SIGNATURE[i]![0], this.sigY + SIGNATURE[i]![1], this.sigX + SIGNATURE[i + 1]![0], this.sigY + SIGNATURE[i + 1]![1]);
    }
    this.sheet.add(g);
    this.sheet.add(this.txt(this.sigX, this.sigY - 12, 'Warden', { face: 'label', size: 4.5, color: PAL.inkFaded }));
    if (c.stamped) {
      const st = this.add.image(380, 232, 'fx.heron_emblem').setAlpha(0.8);
      this.sheet.add(st);
    }
    this.drawTrace();
  }

  private send(): void {
    const res = submitForgery(this.sim, this.choice);
    void res;
    services.audio.sfx('sfx.tube_whoosh', { volume: 0.8 });
    toast(this, 'Folded into a capsule, with the seed requisitions. Up it goes. Nobody will read it until Monday at four.', 'info', 30);
    this.time.delayedCall(2600, () => this.leave());
  }

  private leave(): void {
    services.audio.stop('ambience', 600);
    this.goto('Evening', undefined, 700);
  }
}
