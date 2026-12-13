/**
 * The prologue, told at the grave: Anselbury and its Ledger; the flat on Cinder Lane in 371 (look
 * around: the family, the seed saucer, the biscuit tin, the lamp, the neighbours); Sundays at the
 * lock; the fever autumn of 372; the sealed door; the railings of St. Ide's and the fire; the list;
 * the Burial Lottery; fifteen years. Then Monday. All text is in content/prologue/prologue.yaml.
 */
import Phaser from 'phaser';
import { RoomScene } from './RoomScene';
import { services } from '../app/services';
import { PAL } from '../ui/palette';
import { DialogueBox } from '../ui/DialogueBox';
import { addRain } from '../ui/fx';
import { Rng } from '../sim/rng/rng';
import { formatLong, dayToDate } from '../sim/calendar/calendar';
import type { Dialogue } from '../content/schemas';

class Skip extends Error {}

const WARM = 0xf2d6a8;
const COLD = 0x9aa4b4;

export class PrologueScene extends RoomScene {
  private stage!: Phaser.GameObjects.Container;
  private skipped = false;
  private traits: string[] = [];
  /** Which part of the memory is playing (tests, debug). */
  stageName = '';

  constructor() {
    super('Prologue');
  }

  create(): void {
    this.setupRoom();
    this.skipped = false;
    this.cameras.main.setBackgroundColor('#000000');
    this.stage = this.add.container(0, 0);
    this.setupRoomUI();
    this.setCaption('');
    // One line per child, picked per save.
    const pool = services.content.dialogues.get('prologue.traits')?.lines.map((l) => l.text) ?? [];
    this.traits = new Rng(this.sim.state.seed).fork('prologue-traits').shuffle([...pool]);
    const skip = this.txt(632, 6, 'Skip the memory ›', { face: 'label', size: 5.5, color: PAL.paperShadow }).setOrigin(1, 0).setDepth(9000).setAlpha(0.7);
    skip.setInteractive({ useHandCursor: true }).on('pointerup', () => this.skip());
    this.input.keyboard?.on('keydown-S', () => this.skip());
    this.run().catch((e) => {
      if (!(e instanceof Skip)) throw e;
    });
  }

  private skip(): void {
    if (this.skipped) return;
    this.skipped = true;
    this.dialogue?.close();
    this.tweens.killAll();
    this.time.removeAllEvents();
    this.toMonday();
  }

  private check(): void {
    if (this.skipped) throw new Skip();
  }

  private wait(ms: number): Promise<void> {
    return new Promise<void>((r) => this.time.delayedCall(ms, () => r())).then(() => this.check());
  }

  /** Play a prologue dialogue: per-save traits filled in, lines that render empty (no such child) dropped. */
  private say(id: string): Promise<void> {
    this.check();
    const d = services.content.dialogues.get(id);
    if (!d) return Promise.resolve();
    // The third child is the baby: a baby's line, not a schoolchild's (Round 14: "the baby, who wanted to be a lock-keeper").
    const baby = new Rng(this.sim.state.seed).fork('prologue-baby').pick(services.content.dialogues.get('prologue.traits.baby')?.lines.map((l) => l.text) ?? ['']);
    const fill = (t: string) => t.replace(/\{@trait(\d)\}/g, (_, n: string) => (n === '3' ? baby : (this.traits[Number(n) - 1] ?? '')));
    const lines = d.lines.map((l) => ({ ...l, text: fill(l.text) })).filter((l) => this.sim.text(l.text).trim() !== '');
    if (!lines.length) return Promise.resolve();
    const dlg: Dialogue = { ...d, lines };
    return new Promise<void>((resolve) => {
      this.dialogue = new DialogueBox(this, dlg, {
        onDone: () => {
          this.dialogue = null;
          resolve();
        },
      });
    }).then(() => this.check());
  }

  /** A title card on black. */
  private async card(text: string, hold = 1800): Promise<void> {
    this.check();
    // Always on black: fade the current picture out first.
    if (this.stage.length) {
      const cam = this.cameras.main;
      cam.fadeOut(700, 0, 0, 0);
      await this.wait(720);
      this.clearStage();
      cam.resetFX();
    }
    const t = this.txt(320, 180, text, { face: 'type', size: 12, color: PAL.paperShadow, align: 'center', wrap: 520 }).setOrigin(0.5).setAlpha(0).setDepth(8000);
    await new Promise<void>((r) => this.tweens.add({ targets: t, alpha: 1, duration: 900, hold, yoyo: true, onComplete: () => r() }));
    t.destroy();
    this.check();
  }

  /** Cut to a new backdrop (fade through black). */
  private async scene_(key: string, tint?: number): Promise<void> {
    this.check();
    const cam = this.cameras.main;
    if (this.stage.length) {
      cam.fadeOut(700, 0, 0, 0);
      await this.wait(720);
    }
    this.clearStage();
    const img = this.add.image(0, 0, key).setOrigin(0, 0);
    if (tint) img.setTint(tint);
    this.stage.add(img);
    cam.fadeIn(900, 0, 0, 0);
    await this.wait(900);
  }

  private clearStage(): void {
    this.stage.removeAll(true);
    this.clearHotspots();
  }

  /** A paper held up to the light: title + typed lines. Click (or SPACE) to put it down. */
  private paper(title: string, body: string, opts: { w?: number; face?: 'type' | 'hand'; stamp?: string } = {}): Promise<void> {
    this.check();
    const w = opts.w ?? 260;
    const c = this.add.container(320 - w / 2, 40).setDepth(4000);
    const t = this.txt(14, 30, this.sim.text(body), { face: opts.face ?? 'type', size: 7, color: PAL.ink, wrap: w - 28, lineSpacing: 3 });
    const h = Math.min(290, t.height + 54);
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.4).fillRect(4, 4, w, h);
    g.fillStyle(PAL.paperLight, 1).fillRect(0, 0, w, h);
    g.lineStyle(1, PAL.paperDark, 1).strokeRect(0.5, 0.5, w - 1, h - 1);
    const head = this.txt(w / 2, 10, title.toUpperCase(), { face: 'label', size: 6, color: PAL.inkSoft, align: 'center', wrap: w - 20 }).setOrigin(0.5, 0);
    c.add([g, head, t]);
    if (opts.stamp) {
      const st = this.txt(w - 70, h - 30, opts.stamp, { face: 'label', size: 8, color: PAL.stampRed, bold: true }).setRotation(-0.12).setAlpha(0.85);
      c.add(st);
    }
    const hint = this.txt(w - 8, h - 12, '▸', { size: 8, color: PAL.inkFaded }).setOrigin(1, 0);
    c.add(hint);
    c.setAlpha(0).setY(60);
    this.tweens.add({ targets: c, alpha: 1, y: 40, duration: 400, ease: 'Cubic.easeOut' });
    services.audio.sfx('sfx.paper', { volume: 0.6 });
    return new Promise<void>((resolve) => {
      const shade = this.add.rectangle(0, 0, 640, 360, 0x000000, 0.35).setOrigin(0, 0).setDepth(3999).setInteractive();
      const done = () => {
        this.input.keyboard?.off('keydown-SPACE', done);
        shade.destroy();
        this.tweens.add({ targets: c, alpha: 0, duration: 250, onComplete: () => c.destroy() });
        resolve();
      };
      shade.once('pointerup', done);
      this.input.keyboard?.once('keydown-SPACE', done);
    }).then(() => this.check());
  }

  // ------------------------------------------------------------------ the memory

  private async run(): Promise<void> {
    const f = this.sim.state.family;
    services.audio.stopAll(800);
    this.stageName = 'remember';
    await this.say('prologue.remember');
    await this.card('Anselbury, 371 A.L.');

    // The world and its book.
    this.stageName = 'world';
    await this.scene_('bg.title');
    services.audio.ambience('ambience.canal_night', { fadeMs: 2000 });
    await this.say('prologue.world');

    // The flat, spring 371: look around.
    this.stageName = 'flat';
    await this.scene_('bg.home_morning', WARM);
    services.audio.stop('ambience', 800);
    services.audio.music('music.garden_motif', { fadeMs: 2500 });
    this.figures(f.children.length);
    await this.say('prologue.flat.intro');
    await this.lookAround();
    await this.say('prologue.flat.done');

    // Sundays at the lock.
    this.stageName = 'lock';
    await this.scene_('bg.canal_lock');
    services.audio.ambience('ambience.garden', { fadeMs: 1500 });
    await this.say('prologue.lock');
    services.audio.stop('music', 2500);
    services.audio.stop('ambience', 2500);

    // The fever autumn.
    this.stageName = 'fever';
    await this.card('Autumn, 372.');
    await this.scene_('bg.street', COLD);
    services.audio.ambience('ambience.rain', { fadeMs: 1500 });
    services.audio.music('music.strings_low', { fadeMs: 3000 });
    await this.paper('The Ostrel Lamp — 19 September 372', 'FEVER IN THE VARROW MILLS\nBoard of Health "watching closely"\n\nTwo cases on Mercy Street. Residents are asked to boil milk and water and to report any fever without delay.');
    await this.say('prologue.fever');
    await this.paper('Board of Health · Fever Index', f.children.map((c) => `${c.given} ${f.surname} ............ F0`).join('\n') + '\n\nTested at school, 17.X.372.\nKeep this card safe.', { w: 220, stamp: 'F0' });
    await this.say('prologue.ledgerman');
    await this.paper('The Corrow Standard — 15 November 372', 'WREN BRIDGE CLOSED\nRise Road sealed "for fever containment"\n\nThe Board of Health has closed Wren Bridge and the Rise Road to all traffic until further notice. Trains from Hallow Junction are suspended.');

    // The door.
    this.stageName = 'door';
    await this.scene_('bg.home_night', COLD);
    services.audio.stop('ambience', 500);
    await this.say('prologue.door');
    await this.paper('Board of Health — Notice of Removal', 'The occupants of 14 Cinder Lane, flat 3, are removed to ST. IDE\'S HOSPITAL, WARD C, for isolation, by order, 17.XI.372.\n\nNo visitors. Correspondence care of the Hospital.\nDo not remove this notice.', { w: 240, stamp: 'BY ORDER' });
    await this.say('prologue.door.after');

    // St. Ide's.
    this.stageName = 'stides';
    await this.scene_('bg.st_ides');
    services.audio.ambience('ambience.rain', { fadeMs: 1500 });
    const rain = addRain(this, { count: 90, alpha: 0.35 });
    this.stage.add(rain);
    await this.say('prologue.stides');
    rain.stop();
    this.stageName = 'fire';
    await this.card('3 December 372. Two in the morning.', 1200);
    await this.scene_('bg.st_ides', 0xc8b8b0);
    this.fire();
    services.audio.music('music.strings_tense', { fadeMs: 1500 });
    await this.wait(1200);
    await this.say('prologue.fire');

    // The list.
    await this.scene_('bg.street', COLD);
    services.audio.stop('ambience', 800);
    this.stageName = 'list';
    await this.say('prologue.list');
    const names = [
      'CANNING, Rowan',
      'FISK, Nell',
      'HARROWGATE, Bel',
      `${f.surname.toUpperCase()}, ${f.spouse}`,
      ...f.children.map((c) => `${f.surname.toUpperCase()}, ${c.given}`),
      'MARROW, Pela',
      'OSKE, Liesl',
      `… and ${205 - f.children.length} others`,
    ];
    await this.paper("St. Ide's Hospital, 3.XII.372 — the Dead", `By order of the Office of Closed Records.\n\n${names.join('\n')}\n\nRemains not recovered.`, { w: 250 });
    await this.say('prologue.list.after');

    // The Lottery.
    this.stageName = 'lottery';
    await this.scene_('bg.cemetery', 0xb8c0c8);
    services.audio.ambience('ambience.rain_heavy', { fadeMs: 2000 });
    this.stage.add(addRain(this, { count: 200, alpha: 0.5, speed: 420, angle: 25 }));
    await this.say('prologue.lottery');

    // Fifteen years.
    this.stageName = 'years';
    await this.card('Fifteen years.');
    await this.scene_('bg.home_night');
    services.audio.music('music.strings_low', { fadeMs: 3000 });
    this.lampGlow();
    await this.say('prologue.years');
    await this.wait(600);
    this.toMonday();
  }

  // ------------------------------------------------------------------ the flat

  private figures(n: number): void {
    // Her at the stove, the children round the table, him at the lamp.
    const foot = 300;
    const spots: [number, number, number][] = [[250, 1, 1.45], [470, 0, 1.45]];
    const kidX = [332, 372, 410];
    for (let i = 0; i < n; i++) spots.push([kidX[i]!, 2 + i, 1.45]);
    for (const [x, frame, s] of spots) {
      const img = this.add.image(x, foot, 'fig.family', frame).setOrigin(0.5, 1).setScale(s).setTint(WARM);
      this.stage.add(img);
    }
  }

  private lookAround(): Promise<void> {
    const n = this.sim.state.family.children.length;
    return new Promise<void>((resolve) => {
      const seen = new Set<string>();
      let go: ReturnType<RoomScene['button']> | null = null;
      let quietSince = 0;
      const goOn = () => {
        go?.container.destroy();
        go = null;
        this.input.keyboard?.off('keydown', onKey);
        resolve();
      };
      // Keyboard: SPACE or ENTER goes on once the room is quiet (not the same press that closed a line).
      const onKey = (e: KeyboardEvent) => {
        if (go && !this.dialogue && (e.key === ' ' || e.key === 'Enter') && this.time.now - quietSince > 300) goOn();
      };
      this.input.keyboard?.on('keydown', onKey);
      const visit = (id: string) => {
        seen.add(id);
        this.say(id).then(() => {
          quietSince = this.time.now;
          if (seen.size >= 3 && !go) {
            // Above the dialogue box (it used to sit half under it whenever a line was showing).
            go = this.button(540, 244, 'Go on ›', goOn, { w: 90, h: 16, size: 8, bg: PAL.sepiaLight, bgHover: PAL.sepiaHighlight, border: PAL.sepiaDark, textColor: PAL.sepiaDark });
            go.container.setDepth(950);
          }
          this.setCaption(seen.size >= 3 ? 'Go on when you are ready.' : 'Look around.');
        });
      };
      this.setCaption('Look around.');
      this.hotspot(226, 160, 48, 140, this.sim.text('{spouse}'), () => visit('prologue.flat.spouse'));
      const kidX = [332, 372, 410];
      for (let i = 0; i < n; i++) this.hotspot(kidX[i]! - 18, 300 - (90 - i * 16), 36, 90 - i * 16, this.sim.text(`{child${i + 1}}`), () => visit(`prologue.flat.child${i + 1}`));
      this.hotspot(96, 160, 44, 18, 'The windowsill', () => visit('prologue.flat.saucer'));
      this.hotspot(388, 172, 44, 18, 'The biscuit tin', () => visit('prologue.flat.tin'));
      this.hotspot(306, 140, 32, 44, 'The lamp', () => visit('prologue.flat.lamp'));
      this.hotspot(560, 118, 70, 128, 'A knock at the door', () => visit('prologue.flat.door'));
    }).then(() => {
      this.setCaption('');
      this.check();
    });
  }

  // ------------------------------------------------------------------ effects

  private fire(): void {
    const reduced = services.settings.reducedMotion;
    // A red sky over the roof.
    const sky = this.add.rectangle(0, 0, 640, 120, 0xff5a1a, 0).setOrigin(0, 0).setBlendMode(Phaser.BlendModes.ADD);
    this.stage.add(sky);
    this.tweens.add({ targets: sky, fillAlpha: 0.22, duration: 2500 });
    // Fire behind the blinds, window by window, spreading from the second floor.
    for (let floor = 0; floor < 3; floor++)
      for (let i = 0; i < 9; i++) {
        if (floor === 2 && i === 4) continue;
        const x = 80 + i * 56,
          y = 70 + floor * 66;
        const win = this.add.rectangle(x + 2, y + 2, 22, 36, floor === 1 ? 0xff7a20 : 0xffa040, 0).setOrigin(0, 0).setBlendMode(Phaser.BlendModes.ADD);
        this.stage.add(win);
        const delay = (floor === 1 ? 0 : 900) + Math.abs(i - 4) * 260 + Math.random() * 300;
        this.tweens.add({ targets: win, fillAlpha: floor === 1 ? 0.85 : 0.55, delay, duration: 700 });
        if (!reduced) this.tweens.add({ targets: win, alpha: 0.55, delay: delay + 700, duration: 120 + Math.random() * 160, yoyo: true, repeat: -1 });
      }
    // Smoke and embers.
    const embers = this.add.particles(0, 0, 'fx.lantern', {
      x: { min: 80, max: 560 },
      y: { min: 40, max: 160 },
      lifespan: 2600,
      speedY: { min: -70, max: -25 },
      speedX: { min: -14, max: 14 },
      scale: { min: 0.06, max: 0.16 },
      tint: [0xffa040, 0xff6020, 0xffd080],
      alpha: { start: 0.9, end: 0 },
      blendMode: 'ADD',
      frequency: reduced ? 220 : 45,
    });
    const smoke = this.add.particles(0, 0, 'fx.lantern', {
      x: { min: 120, max: 520 },
      y: 40,
      lifespan: 5000,
      speedY: { min: -25, max: -10 },
      speedX: { min: -6, max: 10 },
      scale: { start: 0.4, end: 1.6 },
      tint: 0x2a2a2a,
      alpha: { start: 0.35, end: 0 },
      frequency: reduced ? 400 : 120,
    });
    this.stage.add([smoke, embers]);
    this.shake(400, 0.002);
  }

  private lampGlow(): void {
    const g = this.add.circle(322, 160, 70, PAL.lamp, 0.18).setBlendMode(Phaser.BlendModes.ADD);
    this.stage.add(g);
    if (!services.settings.reducedMotion) this.tweens.add({ targets: g, alpha: 0.7, duration: 1400, yoyo: true, repeat: -1 });
  }

  // ------------------------------------------------------------------ Monday

  private toMonday(): void {
    this.stageName = 'monday';
    const cam = this.cameras.main;
    services.audio.stop('ambience', 2000);
    services.audio.stop('music', 2500);
    cam.fadeOut(1500, 0, 0, 0);
    cam.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      this.children.removeAll(true);
      cam.resetFX();
      cam.setBackgroundColor('#000000');
      const card = this.txt(320, 170, formatLong(dayToDate(1)), { face: 'type', size: 12, color: PAL.paperShadow, align: 'center' });
      card.setOrigin(0.5).setAlpha(0);
      this.tweens.add({
        targets: card,
        alpha: 1,
        duration: 1200,
        hold: 1600,
        yoyo: true,
        onComplete: () => {
          const s = services.session;
          if (s) {
            s.state.phase = 'morning';
            s.state.day = 1;
          }
          this.scene.start('Home', {});
        },
      });
    });
  }
}
