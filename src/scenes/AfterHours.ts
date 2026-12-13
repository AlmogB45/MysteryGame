/**
 * The Customs House after hours (Round 9, docs/ROUND9.md §3). Two views of one night:
 *  - the PLAN: the building in cutaway — where he is, where the porter's lantern is, which doors are
 *    locked; click a room to walk to it (he stops on the way if he hears the porter coming);
 *  - the ROOM: the room he is in, by moonlight or by his lamp — its things to look at and open, its doors,
 *    somewhere to hide.
 * Time passes by what he does (src/sim/night/night.ts). Caught, or at the last tram, the night is over.
 */
import Phaser from 'phaser';
import { RoomScene } from './RoomScene';
import { Coach } from '../ui/Coach';
import { services } from '../app/services';
import { PAL } from '../ui/palette';
import { toast } from '../ui/widgets';
import { keyHint } from '../ui/keys';
import { offerThought } from '../ui/errands';
import { isTouchDevice } from '../app/viewport';
import { NightRun, hasItem, type NightEvent } from '../sim/night/night';
import type { NightHotspot, NightLock } from '../content/schemas';
import { TUNING } from '../sim/tuning';
import { fitWrapped, fitLabel, type UIButton } from './BaseScene';

type View = 'plan' | 'room';

const HUD_Y = 316;
const LIGHT_R = 86;

function clock(minute: number): string {
  const h = Math.floor(minute / 60),
    m = minute % 60;
  return `${h > 12 ? h - 12 : h}.${String(m).padStart(2, '0')} p.m.`;
}

export class AfterHoursScene extends RoomScene {
  private run!: NightRun;
  private view: View = 'plan';
  private layer!: Phaser.GameObjects.Container;
  private actors!: Phaser.GameObjects.Graphics;
  private dark!: Phaser.GameObjects.RenderTexture;
  private underDoor!: Phaser.GameObjects.Graphics;
  private glints!: Phaser.GameObjects.Graphics;
  private hud!: Phaser.GameObjects.Text;
  private bag!: Phaser.GameObjects.Text;
  /** Round 14: what he has come for tonight, as far as he knows. */
  private tonight!: Phaser.GameObjects.Text;
  private btn: Record<'look' | 'lamp' | 'hide' | 'wait' | 'leave', UIButton> = {} as Record<'look' | 'lamp' | 'hide' | 'wait' | 'leave', UIButton>;
  private lockPanel: Phaser.GameObjects.Container | null = null;
  private ending = false;
  private coach!: Coach;
  private warnFlash = 0;

  constructor() {
    super('AfterHours');
  }

  create(data: { resume?: boolean } = {}): void {
    this.setupRoom();
    const sim = this.sim;
    this.ending = false;
    this.lockPanel = null;
    if (data.resume && sim.night && !sim.night.over) {
      this.run = sim.night;
      // Out of the Archive, where Brannock kept him: the minutes went by down there.
      this.run.room = 'cellar';
      this.queueEvents(this.run.shelter(TUNING.night.archiveMinutes));
    } else {
      this.run = new NightRun(sim);
      sim.night = this.run;
    }
    this.add.rectangle(0, 0, 640, 360, PAL.night, 1).setOrigin(0, 0);
    this.layer = this.add.container(0, 0);
    this.actors = this.add.graphics().setDepth(600);
    this.underDoor = this.add.graphics().setDepth(650);
    this.glints = this.add.graphics().setDepth(720);
    this.dark = this.add.renderTexture(0, 0, 640, HUD_Y).setOrigin(0, 0).setDepth(700);
    this.makeLight();
    this.setupRoomUI();
    this.buildHud();
    this.input.keyboard?.on('keydown-L', () => this.lamp());
    this.input.keyboard?.on('keydown-H', () => this.hideOrCome());
    this.input.keyboard?.on('keydown-W', () => this.wait());
    this.input.keyboard?.on('keydown-M', () => this.show(this.view === 'plan' ? 'room' : 'plan'));
    this.input.keyboard?.on('keydown-ENTER', () => this.view === 'plan' && this.show('room'));
    services.audio.ambience('ambience.archive', { fadeMs: 1200 });
    services.audio.stop('music', 1500);
    this.fadeIn(700);
    this.coach = new Coach(this);
    this.coach.anchor('plan', 8, 30, 624, 284);
    this.coach.anchor('hud', 0, HUD_Y, 640, 44);
    this.show(data.resume ? 'room' : 'plan');
    if (!data.resume) {
      this.setCaption(`${clock(this.run.minute)} In by the quay door, on the latch where Brannock leaves it. ${this.run.porter.who === 'ashe' ? 'Not Arno’s humming tonight. Someone else is walking the round.' : 'Somewhere, Arno is humming.'}`);
      // The first night: why he is here at all (Round 14), then the lesson.
      if (!sim.state.flags.nightFirst && services.content.dialogues.has('night.first')) {
        sim.setFlag('nightFirst');
        this.time.delayedCall(700, () => this.runDialogue('night.first', () => this.coach.offer('night.intro')));
      } else this.time.delayedCall(900, () => this.coach.offer('night.intro'));
      // His own thought on the way in, low on the plan (the caption and title are at the top here).
      offerThought(this, 'night', () => this.coach.active || !!this.dialogue || !!this.lockPanel || this.ending, 2400, HUD_Y - 42);
    }
  }

  /** A soft round light for the lamp, drawn once. */
  private makeLight(): void {
    if (this.textures.exists('night.lightpool')) return;
    const g = this.make.graphics({}, false);
    for (let i = 24; i > 0; i--) g.fillStyle(0xffffff, 0.06 + (1 - i / 24) * 0.05).fillCircle(LIGHT_R, LIGHT_R, (LIGHT_R * i) / 24);
    g.generateTexture('night.lightpool', LIGHT_R * 2, LIGHT_R * 2);
    g.destroy();
  }

  // ------------------------------------------------------------------ the two views

  private show(v: View): void {
    if (this.ending || this.lockPanel) return;
    const room = this.run.here();
    if (v === 'room' && room.scene) return this.enterScene(room.scene);
    this.view = v;
    this.layer.removeAll(true);
    this.clearHotspots();
    if (v === 'plan') this.drawPlan();
    else this.drawRoom();
    this.setCaption(this.caption.text);
    this.refresh();
  }

  private drawPlan(): void {
    this.layer.add(this.add.image(0, 0, 'night.cutaway').setOrigin(0, 0));
    const title = this.txt(320, 6, 'THE CUSTOMS HOUSE, TALLOW QUAY — AFTER HOURS', { face: 'label', size: 6, color: PAL.paperShadow, align: 'center' }).setOrigin(0.5, 0);
    this.layer.add(title);
    for (const r of this.run.allRooms()) {
      const [x, y, w, h] = r.map;
      const locked = r.id !== this.run.room && this.run.lockedText(r.id);
      const name = this.txt(x + 4, y + 3, r.name, { face: 'label', size: 5, color: locked ? PAL.paperDark : PAL.paperLight });
      fitLabel(name, w - 8, 8);
      this.layer.add(name);
      if (locked) this.layer.add(this.txt(x + w - 4, y + 3, 'LOCKED', { face: 'label', size: 5, color: PAL.stampRed, align: 'right' }).setOrigin(1, 0));
      // A room with something he has come for: a small lamp-yellow mark by its name (Round 14).
      const lead = this.run.leads().find((l) => l.room === r.id);
      if (lead) {
        const mark = this.txt(x + w - (locked ? 44 : 6), y + 3, '◆', { face: 'label', size: 6, color: PAL.lamp }).setOrigin(1, 0);
        this.layer.add(mark);
        this.tweens.add({ targets: mark, alpha: 0.45, duration: 900, yoyo: true, repeat: -1 });
      }
      this.hotspot(x, y, w, h, r.id === this.run.room ? `${r.name} (here): look round${lead ? ` · ${lead.text}` : ''}` : `${r.name}${locked ? ' (locked)' : ''}: go there${lead ? ' · something to find' : ''}`, () => (r.id === this.run.room ? this.show('room') : this.walk(r.id)));
    }
  }

  private drawRoom(): void {
    const room = this.run.here();
    if (room.image) this.layer.add(this.add.image(0, 0, room.image).setOrigin(0, 0));
    const head = this.txt(10, 6, room.name.toUpperCase(), { face: 'label', size: 6, color: PAL.paperShadow });
    head.setBackgroundColor('#000000aa').setPadding(3, 2, 3, 2);
    this.layer.add(head);
    for (const [to, rect] of Object.entries(room.doors)) {
      const other = this.run.roomDef(to);
      if (!other || !this.sim.test(other.if)) continue;
      const [x, y, w, h] = rect;
      this.hotspot(x, y, w, h, `${other.name}${this.run.lockedText(to) ? ' (locked)' : ''}`, () => this.walk(to));
    }
    if (room.id === this.run.def.arrive) this.hotspot(296, 146, 68, 134, 'The quay door: go home', () => this.leave());
    // The coal chute, open (Round 15): out onto the quay from down here.
    if (this.run.canLeaveHere()) this.hotspot(478, 30, 120, 60, 'The coal chute: out onto the quay', () => this.leave());
    if (room.hide) {
      const [x, y, w, h] = room.hide.at;
      this.hotspot(x, y, w, h, this.run.hidden ? 'Come out' : 'Hide here', () => this.hideOrCome());
    }
    for (const h of this.run.hotspots()) {
      const [x, y, w, hh] = h.at;
      const done = h.once && this.run.isDone(h);
      this.hotspot(x, y, w, hh, `${h.label}${done ? ' (done)' : h.lock && !this.run.isOpen(h) ? ' (locked)' : ''}`, () => this.use(h));
    }
    // (Clear of the corner menu ☰ on a touch screen, at 603..625 × 14..30.)
    const back = this.button(isTouchDevice() ? 524 : 560, 6, `PLAN${keyHint('M')}`, () => this.show('plan'), { w: 72, h: 14, size: 6, face: 'label', bg: PAL.sootDark, bgHover: PAL.soot, border: PAL.paperDark, textColor: PAL.paperLight });
    this.layer.add(back.container);
  }

  /** The figures on the plan, the darkness in a room, the light under the door. */
  override update(): void {
    if (!this.run) return;
    const g = this.actors;
    g.clear();
    this.underDoor.clear();
    this.glints.clear();
    const t = this.time.now;
    if (this.view === 'plan') {
      this.dark.clear();
      const me = this.run.roomDef(this.run.room);
      if (me) {
        const [x, y, w, h] = me.map;
        const cx = x + w / 2,
          fy = y + h - 10;
        if (this.run.lamp) g.fillStyle(PAL.lamp, 0.25).fillCircle(cx, fy - 8, 14);
        g.fillStyle(this.run.hidden ? PAL.inkFaded : PAL.paperLight, 1).fillRect(cx - 2, fy - 13, 4, 10).fillCircle(cx, fy - 15, 2.5);
        g.lineStyle(1, PAL.highlight, 0.7 + Math.sin(t / 250) * 0.3).strokeRect(x + 1.5, y + 1.5, w - 3, h - 3);
      }
      const p = this.run.roomDef(this.run.porter.room);
      if (p) {
        const [x, y, w, h] = p.map;
        const cx = x + w / 2 + (p.id === this.run.room ? 14 : -10),
          fy = y + h - 10;
        const ashe = this.run.porter.who === 'ashe';
        g.fillStyle(ashe ? 0xd8e0ff : PAL.lamp, 0.18 + Math.sin(t / 180) * 0.05).fillCircle(cx + 5, fy - 10, 18);
        g.fillStyle(ashe ? PAL.steelDark : PAL.sootDark, 1).fillRect(cx - 2, fy - 13, 4, 10).fillCircle(cx, fy - 15, 2.5);
        g.fillStyle(ashe ? 0xffffff : PAL.lamp, 1).fillCircle(cx + 5, fy - 9, 1.6);
      }
      return;
    }
    // In a room: dark unless lit; the lamp is a pool that follows the hand.
    const room = this.run.here();
    this.dark.clear();
    // Round 15: a little less black, so the room reads (the lamp is still what shows the small print).
    const alpha = room.dark ? (this.run.lamp ? 0.62 : 0.5) : 0.14;
    this.dark.fill(0x04060c, alpha);
    if (this.run.lamp && room.dark) {
      const p = this.input.activePointer;
      const px = p.worldX || 320,
        py = p.worldY || 200;
      this.dark.erase('night.lightpool', px - LIGHT_R, py - LIGHT_R);
      this.dark.erase('night.lightpool', px - LIGHT_R, py - LIGHT_R);
    }
    // He is in the next room: his lantern under the door that leads to him.
    const porter = this.run.porter.room;
    const door = room.doors[porter];
    if (door && porter !== this.run.room) {
      const [x, y, w, h] = door;
      const ashe = this.run.porter.who === 'ashe';
      const a = 0.35 + Math.sin(t / 140) * 0.15;
      this.underDoor.fillStyle(ashe ? 0xe8eeff : PAL.lamp, a).fillRect(x + 2, Math.min(y + h - 3, HUD_Y - 3), w - 4, 3);
      this.underDoor.fillStyle(ashe ? 0xe8eeff : PAL.lamp, a * 0.35).fillRect(x - 6, Math.min(y + h, HUD_Y) - 1, w + 12, 4);
    }
    // Something not yet looked at catches the light (Round 14): a faint glint, brighter for what he came for;
    // in a dark room only within the lamp's pool.
    if (!this.lockPanel && !this.ending) {
      const leadIds = new Set(this.run.leads().map((l) => l.id));
      const p = this.input.activePointer;
      for (const h of this.run.hotspots()) {
        if (this.run.seen(h) && !leadIds.has(h.id)) continue;
        const [x, y, w, hh] = h.at;
        const cx = x + w / 2,
          cy = y + hh / 2;
        if (room.dark && (!this.run.lamp || Math.hypot(cx - (p.worldX || 320), cy - (p.worldY || 200)) > LIGHT_R * 0.9)) continue;
        const lead = leadIds.has(h.id);
        const a = (lead ? 0.55 : 0.3) + Math.sin(t / 260 + cx) * (lead ? 0.3 : 0.15);
        this.glints.fillStyle(lead ? PAL.lamp : PAL.paperLight, a).fillCircle(cx, cy, lead ? 2.2 : 1.5);
        this.glints.lineStyle(1, lead ? PAL.lamp : PAL.paperLight, a * 0.6).lineBetween(cx - 5, cy, cx + 5, cy).lineBetween(cx, cy - 5, cx, cy + 5);
      }
    }
    if (this.warnFlash > t) this.underDoor.lineStyle(3, PAL.stampRed, ((this.warnFlash - t) / 900) * 0.6).strokeRect(1.5, 1.5, 637, HUD_Y - 3);
  }

  // ------------------------------------------------------------------ the HUD

  private buildHud(): void {
    const g = this.add.graphics().setDepth(900);
    g.fillStyle(0x07080e, 0.94).fillRect(0, HUD_Y, 640, 360 - HUD_Y);
    g.lineStyle(1, PAL.paperDark, 0.6).lineBetween(0, HUD_Y + 0.5, 640, HUD_Y + 0.5);
    this.hud = this.txt(8, HUD_Y + 3, '', { face: 'label', size: 6, color: PAL.paperLight }).setDepth(901);
    this.tonight = this.txt(8, HUD_Y + 12, '', { face: 'ui', size: 6, color: PAL.lamp, wrap: 304, lineSpacing: 0 }).setDepth(901);
    this.bag = this.txt(8, HUD_Y + 32, '', { face: 'ui', size: 5.5, color: PAL.paperShadow }).setDepth(901);
    const o = { w: 62, h: 15, size: 6, face: 'label' as const, bg: PAL.sootDark, bgHover: PAL.soot, border: PAL.paperDark, textColor: PAL.paperLight };
    this.btn.look = this.button(318, HUD_Y + 4, `LOOK${keyHint('ENTER')}`, () => this.show(this.view === 'plan' ? 'room' : 'plan'), o);
    this.btn.lamp = this.button(382, HUD_Y + 4, `LAMP${keyHint('L')}`, () => this.lamp(), o);
    this.btn.hide = this.button(446, HUD_Y + 4, `HIDE${keyHint('H')}`, () => this.hideOrCome(), o);
    this.btn.wait = this.button(510, HUD_Y + 4, `WAIT${keyHint('W')}`, () => this.wait(), o);
    this.btn.leave = this.button(574, HUD_Y + 4, 'GO HOME', () => this.leave(), o);
    for (const b of Object.values(this.btn)) b.container.setDepth(902);
    // The caption sits above the HUD.
    this.captionBg.setDepth(905);
    this.caption.setDepth(906);
  }

  /**
   * Captions sit above the HUD strip in a room; on the plan, under its title at the top (at the foot they
   * hid the basement, where the figures stand).
   */
  protected override setCaption(text: string): void {
    super.setCaption(text);
    const h = Math.max(20, this.caption.height + 8);
    const y = this.view === 'plan' ? 16 : HUD_Y - h;
    this.captionBg.setPosition(0, y).setSize(640, h);
    this.caption.setY(y + h / 2);
  }

  private refresh(): void {
    const r = this.run;
    const here = r.here();
    this.hud.setText(`${clock(r.minute)} · ${here.name} · ${r.lamp ? 'LAMP LIT' : 'lamp out'}${r.hidden ? ' · HIDDEN' : ''} · last tram 10.00`);
    const items = r.def.items.filter((i) => hasItem(this.sim, i.id)).map((i) => this.sim.text(i.name));
    this.bag.setText(items.length ? `In his pockets: ${items.join('; ')}.` : 'In his pockets: the lamp, a pencil, his notebook.');
    fitLabel(this.bag, 300, 10);
    // TONIGHT: the first lead he knows of, and where; the rest are marked on the plan.
    const leads = r.leads();
    const first = leads[0];
    this.tonight.setText(first ? `TONIGHT: ${first.text}${leads.length > 1 ? ` (◆ ${leads.length - 1} more on the plan)` : ''}` : 'TONIGHT: nothing he knows of. He can look round, or go home.');
    fitWrapped(this.tonight, this.tonight.text, { x: 8, y: HUD_Y + 12, w: 304, h: 19 }, 0.8);
    this.btn.look.setLabel(this.view === 'plan' ? `LOOK${keyHint('ENTER')}` : `PLAN${keyHint('M')}`);
    this.btn.lamp.setLabel(r.lamp ? `LAMP OUT${keyHint('L')}` : `LAMP${keyHint('L')}`);
    this.btn.hide.setLabel(r.hidden ? `COME OUT${keyHint('H')}` : `HIDE${keyHint('H')}`);
    this.btn.hide.setDisabled(!here.hide && !r.hidden);
    for (const b of Object.values(this.btn)) b.setDisabled(this.ending || (b === this.btn.hide && !here.hide && !r.hidden));
  }

  // ------------------------------------------------------------------ doing things

  private walk(to: string): void {
    if (this.ending || this.lockPanel) return;
    const before = this.run.room;
    const ev = this.run.walkTo(to);
    if (this.run.room !== before) services.audio.sfx('sfx.footsteps', { volume: 0.35, rate: 1.1 });
    this.queueEvents(ev);
    if (this.run.over) return;
    if (this.run.room !== before) {
      if (this.run.room === to && this.run.here().scene) return this.enterScene(this.run.here().scene as string);
      this.show(this.view);
    }
  }

  private lamp(): void {
    if (this.ending || this.lockPanel) return;
    services.audio.sfx('sfx.match', { volume: 0.4, rate: this.run.lamp ? 0.7 : 1 });
    this.queueEvents(this.run.toggleLamp());
    this.refresh();
  }

  private hideOrCome(): void {
    if (this.ending || this.lockPanel) return;
    if (this.run.hidden) {
      this.run.unhide();
      this.setCaption('He comes out, stiffly.');
    } else this.queueEvents(this.run.hide());
    if (this.view === 'room') this.show('room');
    this.refresh();
  }

  private wait(): void {
    if (this.ending || this.lockPanel) return;
    this.queueEvents(this.run.wait());
    this.refresh();
  }

  private leave(): void {
    if (this.ending || this.lockPanel) return;
    this.queueEvents(this.run.leave());
  }

  private use(h: NightHotspot): void {
    if (this.ending || this.lockPanel) return;
    this.sim.setFlag(`night:seen:${h.id}`);
    if (this.run.wantsLock(h)) return this.openLock(h, h.lock as NightLock);
    const ev = this.run.use(h.id);
    if (ev.some((e) => e.kind === 'found')) services.audio.sfx('sfx.drawer_open', { volume: 0.6 });
    this.queueEvents(ev);
    if (!this.run.over && this.view === 'room') this.show('room');
  }

  private enterScene(key: string): void {
    services.audio.sfx('sfx.door', { volume: 0.5 });
    this.goto(key, { from: 'AfterHours' }, 500);
  }

  // ------------------------------------------------------------------ events

  private queueEvents(ev: NightEvent[]): void {
    const said = ev.filter((e) => e.kind !== 'move' && e.text);
    if (said.some((e) => e.kind === 'warn' || e.kind === 'divert' || e.kind === 'near')) {
      this.warnFlash = this.time.now + 900;
      services.audio.sfx('sfx.footsteps', { volume: 0.5, rate: 0.85 });
      if (!services.settings.reducedMotion) this.cameras.main.shake(120, 0.002);
    }
    for (const e of said.filter((x) => x.kind === 'found')) toast(this, e.text, 'good', 60);
    const lines = said.filter((e) => e.kind !== 'found').map((e) => e.text);
    if (lines.length) this.setCaption(lines.slice(-3).join('  '));
    const end = said.find((e) => e.kind === 'caught' || e.kind === 'end');
    if (end || this.run.over) this.finish(end ?? null);
    else this.refresh();
  }

  private finish(e: NightEvent | null): void {
    if (this.ending) return;
    this.ending = true;
    this.closeLock();
    this.refresh();
    const caught = e?.kind === 'caught';
    if (caught) services.audio.sfx('sfx.wrong', { volume: 0.6, rate: 0.7 });
    const c = this.add.container(0, 0).setDepth(3000);
    const black = this.add.rectangle(0, 0, 640, 360, 0x000000, 1).setOrigin(0, 0).setAlpha(0).setInteractive();
    c.add(black);
    this.tweens.add({ targets: black, alpha: 0.92, duration: 900 });
    const found = this.run.found;
    const lines = [e?.text ?? '', '', found.length ? `Tonight: ${found.join('; ')}.` : 'Nothing new tonight, but the round, and the doors, and where the light falls.'];
    const t = this.txt(320, 120, lines.join('\n'), { face: 'type', size: 8, color: caught ? PAL.paperLight : PAL.paperShadow, align: 'center', wrap: 460, lineSpacing: 3 }).setOrigin(0.5, 0).setAlpha(0).setDepth(3001);
    this.tweens.add({ targets: t, alpha: 1, delay: 700, duration: 800 });
    this.time.delayedCall(1600, () => {
      const b = this.button(270, 290, 'Home', () => {
        this.sim.night = null;
        this.goto('Evening', undefined, 800);
      }, { w: 100, h: 18, size: 9, bg: PAL.sootDark, bgHover: PAL.soot, border: PAL.paperDark, textColor: PAL.paperLight });
      b.container.setDepth(3002);
    });
  }

  // ------------------------------------------------------------------ locks

  private openLock(h: NightHotspot, lock: NightLock): void {
    const wheels: string[][] = lock.wheels ?? (lock.digits ? Array.from({ length: lock.digits }, () => '0123456789'.split('')) : Array.from({ length: lock.letters ?? 4 }, () => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('')));
    const pos = wheels.map(() => 0);
    const c = this.add.container(0, 0).setDepth(2500);
    this.lockPanel = c;
    const shade = this.add.rectangle(0, 0, 640, 360, 0x000000, 0.55).setOrigin(0, 0).setInteractive();
    shade.on('pointerup', () => this.closeLock());
    const W = Math.max(220, wheels.length * 44 + 60),
      H = 150;
    const x0 = 320 - W / 2,
      y0 = 90;
    const style = lock.style;
    const face = style === 'bells' ? PAL.brass : style === 'dials' ? PAL.steelDark : style === 'letters' ? 0x5a4a30 : style === 'hooks' ? PAL.woodDark : 0x6a5428;
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.4).fillRect(x0 + 3, y0 + 4, W, H);
    g.fillStyle(face, 1).fillRect(x0, y0, W, H);
    g.lineStyle(2, PAL.brass, 1).strokeRect(x0 + 1, y0 + 1, W - 2, H - 2);
    c.add([shade, g, this.add.zone(x0, y0, W, H).setOrigin(0, 0).setInteractive()]);
    c.add(this.txt(320, y0 + 8, this.sim.text(lock.label), { face: 'ui', size: 7, color: PAL.paperLight, align: 'center', wrap: W - 24 }).setOrigin(0.5, 0));
    const shown: Phaser.GameObjects.Text[] = [];
    wheels.forEach((opts, i) => {
      const cx = 320 - ((wheels.length - 1) * 44) / 2 + i * 44;
      const wg = this.add.graphics();
      if (style === 'bells') {
        wg.fillStyle(0xd8b060, 1).fillTriangle(cx - 14, y0 + 92, cx + 14, y0 + 92, cx, y0 + 52);
        wg.fillCircle(cx, y0 + 94, 3);
      } else {
        wg.fillStyle(0x1a140c, 1).fillRoundedRect(cx - 16, y0 + 50, 32, 42, 4);
        wg.lineStyle(1, PAL.brass, 1).strokeRoundedRect(cx - 16, y0 + 50, 32, 42, 4);
      }
      c.add(wg);
      const tx = this.txt(cx, y0 + 71, opts[0] as string, { face: 'stone', size: style === 'dials' ? 9 : 12, color: style === 'bells' ? PAL.ink : PAL.lamp, align: 'center', bold: true, fixedFace: true }).setOrigin(0.5);
      shown.push(tx);
      c.add(tx);
      const turn = (d: number) => {
        pos[i] = (pos[i]! + d + opts.length) % opts.length;
        tx.setText(opts[pos[i]!] as string);
        services.audio.sfx('sfx.keypad', { volume: 0.4, rate: 0.8 + Math.random() * 0.3 });
      };
      const up = this.button(cx - 11, y0 + 34, '▲', () => turn(1), { w: 22, h: 13, size: 7, bg: PAL.sootDark, bgHover: PAL.soot, border: PAL.brass, textColor: PAL.paperLight });
      const dn = this.button(cx - 11, y0 + 96, '▼', () => turn(-1), { w: 22, h: 13, size: 7, bg: PAL.sootDark, bgHover: PAL.soot, border: PAL.brass, textColor: PAL.paperLight });
      c.add([up.container, dn.container]);
      tx.setInteractive({ useHandCursor: true }).on('wheel', (_p: unknown, _dx: number, dy: number) => turn(dy > 0 ? -1 : 1));
      // A finger (or the mouse) on the wheel's face: drag up or down to turn it a notch every few pixels,
      // or tap its upper or lower half for one notch. The ▲/▼ buttons are small on a phone.
      const faceZone = this.add.zone(cx - 16, y0 + 50, 32, 42).setOrigin(0, 0).setInteractive({ useHandCursor: true, draggable: true });
      let dragFrom: number | null = null,
        dragged = false;
      faceZone.on('dragstart', (p: Phaser.Input.Pointer) => {
        dragFrom = p.worldY;
        dragged = false;
      });
      faceZone.on('drag', (p: Phaser.Input.Pointer) => {
        if (dragFrom === null) return;
        const steps = Math.trunc((dragFrom - p.worldY) / 8);
        if (!steps) return;
        dragged = true;
        turn(steps > 0 ? 1 : -1);
        dragFrom -= Math.sign(steps) * 8;
      });
      faceZone.on('dragend', () => (dragFrom = null));
      faceZone.on('wheel', (_p: unknown, _dx: number, dy: number) => turn(dy > 0 ? -1 : 1));
      faceZone.on('pointerup', (p: Phaser.Input.Pointer) => {
        if (!dragged && !p.wasCanceled) turn(p.worldY < y0 + 71 ? 1 : -1);
        dragged = false;
      });
      c.add(faceZone);
    });
    const tryIt = this.button(x0 + W - 96, y0 + H - 24, 'TRY IT', () => {
      const ev = this.run.tryLock(h.id, pos.map((p, i) => wheels[i]![p] as string));
      const opened = this.run.isOpen(h);
      if (opened) services.audio.sfx('sfx.drawer_open', { volume: 0.8 });
      else services.audio.sfx('sfx.wrong', { volume: 0.4 });
      if (opened || this.run.over) this.closeLock();
      this.queueEvents(ev);
      if (opened && !this.run.over && this.view === 'room') this.show('room');
    }, { w: 84, h: 16, size: 7, face: 'label', bg: PAL.stampRed, bgHover: 0xb04a40, border: 0x6a2a22, textColor: PAL.paperLight });
    const leave = this.button(x0 + 12, y0 + H - 24, 'LEAVE IT', () => this.closeLock(), { w: 70, h: 16, size: 7, face: 'label', bg: PAL.sootDark, bgHover: PAL.soot, border: PAL.paperDark, textColor: PAL.paperLight });
    c.add([tryIt.container, leave.container]);
    // Keys: digits and letters type straight onto the wheels, left to right.
    let at = 0;
    const key = (e: KeyboardEvent) => {
      const k = e.key.toUpperCase();
      const i = wheels[at]?.indexOf(k) ?? -1;
      if (i >= 0) {
        pos[at] = i;
        shown[at]!.setText(k);
        at = (at + 1) % wheels.length;
      } else if (e.key === 'Enter') tryIt.activate();
    };
    this.input.keyboard?.on('keydown', key);
    c.once(Phaser.GameObjects.Events.DESTROY, () => this.input.keyboard?.off('keydown', key));
  }

  private closeLock(): void {
    this.lockPanel?.destroy();
    this.lockPanel = null;
  }

  protected override escapeOverlay(): boolean {
    if (!this.lockPanel) return false;
    this.closeLock();
    return true;
  }

  // ------------------------------------------------------------------ test hooks
  testRun(): NightRun {
    return this.run;
  }
  testView(): View {
    return this.view;
  }
  testShow(v: View): void {
    this.show(v);
  }
  testWalk(to: string): void {
    this.walk(to);
  }
  testUse(id: string): void {
    const h = this.run.hotspots().find((x) => x.id === id);
    if (h) this.use(h);
  }
  testLockOpen(): boolean {
    return !!this.lockPanel;
  }
  testEnding(): boolean {
    return this.ending;
  }
}
