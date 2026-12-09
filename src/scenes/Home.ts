/**
 * Morning in the flat at 14 Cinder Lane: the post on the mat, the newspaper, the biscuit tin of
 * letters, the wireless, the window. Then the door. Autosaves (the morning checkpoint) on entry.
 */
import Phaser from 'phaser';
import { RoomScene } from './RoomScene';
import { Coach } from '../ui/Coach';
import { offerSurprise } from '../ui/SurpriseCard';
import { services } from '../app/services';
import { PAL } from '../ui/palette';
import { addRain } from '../ui/fx';
import { openLetters, openNewspaper } from '../ui/reading';
import { formatLong, weekday } from '../sim/calendar/calendar';
import { toast } from '../ui/widgets';
import type { DayPlan } from '../sim/story/director';
import { pendingMemory } from '../sim/story/innerLife';
import { playMemory } from '../ui/innerLife';

const WEATHER_WORDS: Record<string, string> = {
  rain: 'Rain on the window, as usual.',
  drizzle: 'A thin drizzle. The kind that gets in everywhere.',
  fog: 'Fog off the canal. The street lamps are still on.',
  clear: 'A clear morning, which in Ostrel means pale grey.',
  snow: 'Snow on the sill. Late snow.',
  sun: 'Sun, of all things.',
};

export class HomeScene extends RoomScene {
  private coach!: Coach;
  private plan!: DayPlan;

  constructor() {
    super('Home');
  }

  create(): void {
    this.setupRoom();
    const sim = this.sim;
    if (sim.state.phase !== 'morning') sim.state.phase = 'morning';
    this.plan = sim.beginDay();
    // The morning checkpoint.
    services.saves.save(sim.state, 'auto', 'Morning');

    this.add.image(0, 0, 'bg.home_morning').setOrigin(0, 0);
    if (this.plan.weather === 'rain' || this.plan.weather === 'drizzle') {
      const rainMask = this.add.graphics().fillRect(60, 50, 110, 120);
      const rain = addRain(this, { count: this.plan.weather === 'rain' ? 70 : 30, alpha: 0.5, speed: 300, depth: 2 });
      rain.setMask(rainMask.createGeometryMask());
      rainMask.setVisible(false);
    }
    const epilogue = !!sim.state.flags.epilogue;
    if (this.plan.weather === 'sun' || epilogue) {
      // The window was painted for Ostrel weather; on a sunny morning, light over it and across the floor.
      this.add.rectangle(64, 48, 102, 124, 0xffe6a8, 0.42).setOrigin(0, 0).setDepth(3).setBlendMode(Phaser.BlendModes.ADD);
      this.add.polygon(0, 0, [70, 172, 166, 172, 250, 300, 120, 300], 0xffe6a8, 0.12).setOrigin(0, 0).setDepth(3).setBlendMode(Phaser.BlendModes.ADD);
    }
    this.setupRoomUI();

    this.coach = new Coach(this);
    this.coach.anchor('post', 564, 236, 64, 28);
    this.coach.anchor('radio', 524, 64, 74, 42);
    this.coach.anchor('door', 558, 116, 74, 132);
    this.time.delayedCall(1600, () => this.coach.offer('home.morning'));
    // Post on the mat
    const mailCount = this.plan.mail.length;
    if (mailCount || this.plan.newspaper) {
      const g = this.add.graphics();
      g.fillStyle(0xd4d0c4, 1).fillRect(572, 244, 26, 14);
      g.lineStyle(1, PAL.inkSoft, 1).strokeRect(572.5, 244.5, 25, 13);
      for (let i = 0; i < mailCount; i++) g.fillStyle(PAL.cream, 1).fillRect(596 + i * 4, 246 - i * 2, 18, 11);
    }
    this.hotspot(566, 238, 60, 26, mailCount ? `The post (${mailCount}) and the paper` : 'The newspaper', () => this.readPost());
    this.hotspot(386, 170, 48, 22, 'The biscuit tin (her letters)', () => openLetters(this, 'tin'));
    this.hotspot(526, 66, 70, 38, 'The wireless', () => this.radio());
    this.hotspot(56, 46, 118, 130, 'The window', () => this.setCaption(WEATHER_WORDS[this.plan.weather] ?? ''));
    const sunday = this.plan.rest;
    this.hotspot(560, 118, 70, 128, epilogue ? 'Go to work (the Reunion Registry)' : sim.day === 36 ? 'Four bells. Go.' : sunday ? 'Go out (Sunday)' : 'Go to work', () => this.leave());
    if (epilogue) {
      // Five cups, none of them matching, and the seed packet against the teapot (the caption used to be
      // the only place they were).
      const g = this.add.graphics().setDepth(5);
      // (Clear of the lamp at 304..332 and the tin at 388.)
      const cups: [number, number][] = [[278, 0x9a3b32], [338, 0x3b5a6b], [350, 0xe6dcc4], [362, 0x7a6a50], [374, 0x4a6a3a]];
      for (const [x, col] of cups) {
        g.fillStyle(col, 1).fillRect(x, 183, 7, 6);
        g.fillStyle(0x000000, 0.25).fillRect(x + 7, 185, 2, 2);
      }
      g.fillStyle(0x5a4a3a, 1).fillRect(284, 178, 10, 11).fillRect(293, 181, 3, 2);
      g.fillStyle(PAL.paperLight, 1).fillRect(287, 173, 6, 8);
    }
    this.hotspot(300, 186, 60, 12, 'The table', () =>
      this.setCaption(
        this.sim.text(
          epilogue
            ? "Five cups, none of them matching. A seed packet propped against the teapot: 'Don't be late for the Wall.' And where the full stop should be, a small moth."
            : 'One chair at the table. The others went for firewood, one winter at a time.',
        ),
      ),
    );

    // Rain on the glass only when it is raining.
    services.audio.ambience(this.plan.weather === 'rain' || this.plan.weather === 'drizzle' ? 'ambience.rain' : 'ambience.street', { fadeMs: 1500 });
    services.audio.stop('music', 1500);
    this.fadeIn(800);
    // A rest day is not always a Sunday (the morning after the Address is a Monday).
    const intro = epilogue
      ? `${formatLong(this.plan.date)}. A year on. The flat is too small for five, and nobody minds.`
      : `${formatLong(this.plan.date)}. ${sunday ? (weekday(this.plan.date) === 'Sunday' ? 'Sunday. No office today.' : 'No office today.') : ''}`;
    this.setCaption(intro);
    const beats = this.plan.script?.morning ?? [];
    // An object, and a memory with it, after the morning's own beats.
    const memory = pendingMemory(sim, 'morning');
    const remember = () => memory && this.time.delayedCall(600, () => playMemory(this, memory));
    if (beats.length) this.time.delayedCall(900, () => this.runDialogues(beats, remember));
    else if (memory) this.time.delayedCall(1400, remember);
    if (sim.state.daysInDebt > 0) this.time.delayedCall(1200, () => toast(this, 'Rent is owed.', 'bad', 40));
    if (sim.day <= 35) offerSurprise(this, sim, 'morning', 2200, () => this.coach.active || !!this.dialogue || !!this.modal);
  }

  private readPost(): void {
    openNewspaper(this, this.plan);
    const m = this.modal;
    if (this.plan.mail.length && m) {
      const btn = this.button(390, 312, `Open the post (${this.plan.mail.length})`, () => {
        m.close();
        openLetters(this, 'post');
      }, { w: 96, h: 14, size: 7 });
      m.container?.add(btn.container);
    }
  }

  private radio(): void {
    // From the seed requisition on, the wireless sometimes plays a tune he half knows.
    const broken = this.sim.state.flags.seedReqArrived && this.sim.day % 2 === 0;
    services.audio.radio(broken ? 'music.garden_broken' : 'music.radio_dance', { fadeMs: 400 });
    this.setCaption(this.sim.text(this.plan.radio || 'Static, then the shipping forecast.'));
    this.time.delayedCall(9000, () => services.audio.stop('radio', 2500));
  }

  private leave(): void {
    services.audio.stop('radio', 500);
    services.audio.sfx('sfx.door', { volume: 0.7 });
    // The last morning: four bells, and up the Rise.
    if (this.sim.day === 36) this.goto('Infiltration', undefined, 1500);
    else this.goto('Commute', undefined, 600);
  }
}
