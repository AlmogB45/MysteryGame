/**
 * The walk to work along Coalgate: posters, weather, the coal queue, the Murmur kiosk, the Rise with
 * its chained road, and — when Scrutiny is high — a man in a grey coat who is always reading a paper.
 */
import Phaser from 'phaser';
import { RoomScene } from './RoomScene';
import { greyCoatToday } from '../sim/world/watch';
import { offerSurprise } from '../ui/SurpriseCard';
import { services } from '../app/services';
import { PAL } from '../ui/palette';
import { addRain } from '../ui/fx';
import type { DayPlan } from '../sim/story/director';
import { streetToday } from '../sim/story/innerLife';
import { choiceCard, offerThought } from '../ui/errands';
import { askKiosk, kioskLineToday, kioskTea, KIOSK_KEEPER } from '../sim/world/errands';
import { TUNING } from '../sim/tuning';
import { toast } from '../ui/widgets';
import { Coach } from '../ui/Coach';

export class CommuteScene extends RoomScene {
  private plan!: DayPlan;

  constructor() {
    super('Commute');
  }

  create(): void {
    this.setupRoom();
    const sim = this.sim;
    this.plan = sim.beginDay();
    this.add.image(0, 0, 'bg.street').setOrigin(0, 0);
    this.drawPosters();
    this.drawPeople();
    if (this.plan.weather === 'rain' || this.plan.weather === 'drizzle') addRain(this, { count: this.plan.weather === 'rain' ? 160 : 60, alpha: 0.4 });
    if (this.plan.weather === 'fog') {
      const fog = this.add.rectangle(0, 0, 640, 360, 0xc8c8c0, 0.35).setOrigin(0, 0).setDepth(600);
      if (!services.settings.reducedMotion) this.tweens.add({ targets: fog, alpha: 0.5, duration: 4000, yoyo: true, repeat: -1 });
    }
    if (this.plan.weather === 'snow') {
      const snow = this.add.particles(0, -10, 'fx.lantern', { x: { min: 0, max: 640 }, lifespan: 6000, speedY: { min: 20, max: 45 }, speedX: { min: -10, max: 10 }, scale: { min: 0.1, max: 0.25 }, tint: 0xffffff, alpha: 0.8, frequency: 60 });
      snow.setDepth(600);
    }
    // The street is grey and the corners fall away: the same quiet as the flat.
    this.add.image(0, 0, 'fx.vignette').setOrigin(0, 0).setDepth(590).setAlpha(0.35);
    this.setupRoomUI();

    this.hotspot(440, 130, 84, 124, "The corner kiosk (Vida Prest's)", () => this.kiosk());
    // The kiosk's name on its canopy.
    this.txt(480, 138, 'THE MURMUR', { face: 'label', size: 5, color: PAL.paperLight, align: 'center' }).setOrigin(0.5);
    this.hotspot(270, 120, 120, 100, 'The poster wall', () => this.setCaption(this.plan.posters.map((p) => p.text).join(' · ')));
    this.hotspot(470, 80, 70, 70, 'The Rise', () => this.setCaption(this.sim.text('The Rise Road climbs to a chained gate. RESERVOIR LANDS — NO ENTRY. Nobody looks at it for long.')));
    const sunday = this.plan.rest;
    const goLabel = sunday ? 'Walk on, past the Memorial Wall' : 'On to the Customs House';
    // Above the caption strip, which grows to three lines on a busy morning (it used to run under the button).
    const go = this.button(522, 290, sunday ? 'Walk on ›' : 'To work ›', () => this.onward(), { w: 100, h: 16, size: 8, bg: PAL.sootDark, bgHover: PAL.soot, border: PAL.paperDark, textColor: PAL.paperLight });
    go.container.setDepth(950);
    void goLabel;

    services.audio.ambience('ambience.street', { fadeMs: 1000 });
    this.fadeIn(600);
    const lines: string[] = [];
    if (this.plan.event) lines.push(this.sim.text(this.plan.event.notice));
    // The street: neighbours' lives, a rhyme, some talk; the heron in chalk on the arch.
    const street = streetToday(sim);
    this.hotspot(150, 210, 110, 60, 'The street', () => this.setCaption(street.lines.join(' ') || 'Coal smoke and wet brick. Nobody says anything worth repeating.'));
    if (street.graffiti) this.drawHeron();
    lines.push(...street.lines.slice(0, 2));
    // Round 16: the man with the sandwich board on the corner. Mad, everyone says. He is right about everything.
    const doom = services.content.doomsayers.get(sim.day);
    if (doom) {
      const said = `The man with the sandwich board: «${sim.text(doom.text)}»${doom.reply ? ` ${sim.text(doom.reply)}` : ''}`;
      this.drawDoomsayer();
      lines.push(said);
      this.hotspot(394, 190, 44, 96, 'The man with the sandwich board', () => this.setCaption(said));
    }
    const coat = greyCoatToday(sim.state);
    if (coat === 'watching') lines.push('A man in a grey coat by the lamp post. He is reading a newspaper. He was reading it yesterday, too.');
    else if (coat === 'first') lines.push('A man in a grey coat by the lamp post, reading the Corrow Standard. He was not there yesterday. The access log goes upstairs on Fridays.');
    this.setCaption(lines.join(' ') || 'Coalgate. Coal smoke and wet brick.');
    offerSurprise(this, sim, 'commute', 1500, () => !!this.dialogue || !!this.modal);
    // The first walk past the kiosk: what it's for.
    const coach = new Coach(this);
    coach.anchor('kiosk', 438, 128, 88, 128);
    this.time.delayedCall(2200, () => !this.dialogue && !this.modal && coach.offer('street.kiosk'));
    offerThought(this, 'street', () => coach.active || !!this.dialogue || !!this.modal || !!this.data.get('surprise'), 2600);
  }

  private drawPosters(): void {
    this.plan.posters.forEach((p, i) => {
      const x = 276 + i * 38,
        y = 128 + (i % 2) * 6;
      const col = parseInt(p.color.slice(1), 16);
      const g = this.add.graphics();
      g.fillStyle(PAL.paperLight, 1).fillRect(x, y, 34, 46);
      g.fillStyle(col, 1).fillRect(x + 2, y + 2, 30, 18);
      g.lineStyle(1, PAL.paperDark, 1).strokeRect(x + 0.5, y + 0.5, 33, 45);
      // Shrunk to fit their panels: a long word ("HUNDREDWEIGHT") was cut off at the poster's edge.
      const fit = (t: Phaser.GameObjects.Text, w: number, h: number) => t.setScale(Math.min(1, w / Math.max(1, t.width), h / Math.max(1, t.height)));
      // Whole words per line (the wrap used to split "HUNDREDWEIGHT"), then scaled to the band.
      const lines: string[] = [];
      for (const w of p.text.split(' ')) {
        const last = lines[lines.length - 1];
        if (last !== undefined && (last + ' ' + w).length <= 11) lines[lines.length - 1] = `${last} ${w}`;
        else lines.push(w);
      }
      // Print on a poster is the poster's size whatever the text setting (the hotspot reads it out large).
      const k = services.settings.textScale;
      fit(this.txt(x + 17, y + 4, lines.join('\n'), { face: 'label', size: 3.5 / k, color: PAL.paperLight, align: 'center', tiny: true }).setOrigin(0.5, 0).setData('auditSkip', true), 30, 15);
      fit(this.txt(x + 17, y + 23, p.sub, { face: 'type', size: 3.5 / k, color: PAL.ink, align: 'center', wrap: 30, tiny: true }).setOrigin(0.5, 0).setData('auditSkip', true), 30, 21);
    });
  }

  /** A heron chalked on the railway arch: one leg up, its beak pointing up the Rise. */
  /** The man with the sandwich board, by the poster wall: a figure everybody walks round. */
  private drawDoomsayer(): void {
    const g = this.add.graphics().setDepth(5);
    g.fillStyle(0x000000, 0.3).fillEllipse(416, 284, 34, 6);
    g.fillStyle(0x2a2622, 1).fillRect(408, 214, 16, 66);
    g.fillStyle(0xc8a888, 1).fillCircle(416, 206, 7);
    g.fillStyle(0x6a6a6a, 1).fillRect(409, 199, 14, 4);
    // the boards, front and back, on their straps
    g.fillStyle(0xe8dcc0, 1).fillRect(400, 222, 32, 40);
    g.lineStyle(1, 0x3a2a1a, 1).strokeRect(400.5, 222.5, 31, 39);
    g.lineStyle(1, 0x3a2a1a, 1).lineBetween(404, 222, 410, 212).lineBetween(428, 222, 422, 212);
    const t = this.txt(416, 226, 'THE TRAIN\nNEVER\nRAN', { face: 'label', size: 5, color: PAL.stampRed, align: 'center', lineSpacing: 0 }).setOrigin(0.5, 0).setDepth(6);
    t.setData('auditSkip', true);
  }

  private drawHeron(): void {
    const g = this.add.graphics().setAlpha(0.75);
    g.lineStyle(1, 0xe8e4d8, 1);
    g.lineBetween(214, 150, 214, 168).lineBetween(214, 158, 220, 162); // legs, one bent
    g.strokeEllipse(214, 144, 16, 9); // body
    g.lineBetween(220, 141, 226, 128).lineBetween(226, 128, 233, 121); // neck, beak up and right
    this.hotspot(200, 116, 40, 56, 'Chalk on the arch', () => this.setCaption('A heron, in chalk. One leg up, its beak pointing up the Rise. Somebody draws it again whenever it rains off.'));
  }

  private drawPeople(): void {
    // The coal queue (weekdays), drawn as quiet silhouettes.
    if (!this.plan.rest) {
      // Coats, hats, a shawl, a child holding a hand, a basket for the coal: each a little different.
      const queue: { h: number; coat: number; hat: 'cap' | 'bowler' | 'shawl' | 'none'; basket?: boolean; child?: boolean }[] = [
        { h: 40, coat: 0x2e2c2a, hat: 'cap' },
        { h: 36, coat: 0x3a3430, hat: 'shawl', basket: true },
        { h: 41, coat: 0x26282c, hat: 'bowler' },
        { h: 25, coat: 0x4a3a30, hat: 'none', child: true },
        { h: 37, coat: 0x3a3836, hat: 'shawl' },
        { h: 39, coat: 0x2a2a2e, hat: 'cap', basket: true },
      ];
      queue.forEach((p, i) => {
        const x = 32 + i * 21 + (p.child ? -6 : 0);
        const foot = 268;
        const g = this.add.graphics();
        const top = foot - p.h;
        const head = p.child ? 3.5 : 4;
        const rim = 0x6a6a6c;
        // legs and boots
        g.fillStyle(0x1a1918, 1).fillRect(x - 4, foot - 9, 3, 9).fillRect(x + 1, foot - 9, 3, 9);
        // coat: wider at the hem, a lit edge on the left (the light is from the street's end)
        g.fillStyle(p.coat, 1).fillTriangle(x - 6, foot - 8, x + 6, foot - 8, x, top + head * 2);
        g.fillRect(x - 5, top + head * 2 + 1, 10, p.h - head * 2 - 9);
        g.fillStyle(rim, 0.5).fillRect(x - 5, top + head * 2 + 2, 1, p.h - head * 2 - 11);
        // head
        g.fillStyle(0x2a2622, 1).fillCircle(x, top + head, head);
        if (p.hat === 'cap') g.fillStyle(0x24221f, 1).fillRect(x - 5, top + 1, 9, 3).fillRect(x + 2, top + 3, 4, 1);
        if (p.hat === 'bowler') g.fillStyle(0x161616, 1).fillRect(x - 6, top + 2, 12, 2).fillEllipse(x, top + 1, 8, 6);
        if (p.hat === 'shawl') g.fillStyle(0x4a3c34, 1).fillTriangle(x - 6, top + 10, x + 6, top + 10, x, top - 1).fillRect(x - 5, top + 3, 10, 7);
        if (p.basket) g.fillStyle(0x5a4632, 1).fillRect(x + 4, foot - 20, 7, 6).lineStyle(1, 0x5a4632, 1).strokeEllipse(x + 7.5, foot - 21, 6, 6);
        // breathing in the cold: a slow, small sway, each to their own time
        if (!services.settings.reducedMotion) this.tweens.add({ targets: g, y: -0.6, duration: 1600 + i * 230, yoyo: true, repeat: -1, ease: 'Sine.easeInOut', delay: i * 180 });
      });
    }
    if (greyCoatToday(this.sim.state)) {
      const g = this.add.graphics();
      g.fillStyle(0x6a6e72, 1).fillCircle(588, 214, 5).fillRect(582, 219, 12, 34).fillRect(583, 253, 4, 14).fillRect(589, 253, 4, 14);
      g.fillStyle(0x3a3e44, 1).fillRect(580, 210, 16, 3).fillRect(583, 205, 10, 6);
      g.fillStyle(PAL.paperLight, 1).fillRect(578, 226, 20, 12);
      this.hotspot(574, 200, 30, 70, 'A man in a grey coat', () => this.setCaption('He turns a page. He does not look up. He does not need to.'));
    }
  }

  /**
   * The corner kiosk (docs/ROUND11.md): the Murmur's screens, tea from Vida Prest's urn (less tired at the
   * desk), and whatever she has heard this morning (a hint worth keeping goes on the board).
   */
  kiosk(): void {
    const sim = this.sim;
    const t = TUNING.round11.kioskTea;
    const hadTea = !!sim.state.flags[`kioskTea:${sim.day}`];
    const free = sim.day === 28;
    const line = kioskLineToday(sim);
    choiceCard(
      this,
      'The corner kiosk',
      `${KIOSK_KEEPER} keeps the kiosk: tea from an urn, yesterday's papers, and the Murmur's green screens, where anyone can post and the Moderation Desk can take it down.`,
      [
        { label: 'Read the Murmur', note: 'The public message screens.', fn: () => this.murmur() },
        { label: 'Tea from the urn', note: hadTea ? 'He has had one.' : free ? 'On the house today.' : `${t.cost} crown. Less tired at the desk (${-t.fatigue}).`, disabled: hadTea || (!free && sim.state.meters.money < t.cost), fn: () => this.tea() },
        { label: `Ask ${KIOSK_KEEPER.split(' ')[0]} what's being said`, note: line ? 'She always knows something.' : 'She is busy with the papers.', disabled: !line, fn: () => this.gossip() },
        { label: 'Walk on', fn: () => undefined },
      ],
    );
  }

  private tea(): void {
    if (!kioskTea(this.sim).ok) return;
    this.setCaption("Tea from the urn, stewed black, in a cup with somebody else's lipstick on the rim. It helps.");
  }

  /** Ask Vida (public: e2e). */
  gossip(): void {
    const r = askKiosk(this.sim);
    if (!r) return;
    this.setCaption(r.text);
    if (r.pinned) this.time.delayedCall(400, () => toast(this, 'He makes a note of it for the board.', 'info', 60));
  }

  private murmur(): void {
    if (this.scene.manager.keys['Murmur']) {
      this.scene.launch('Murmur', { from: 'Commute' });
      this.scene.pause();
      return;
    }
    this.setCaption('THE MURMUR — the kiosk screen flickers. OUT OF ORDER.');
  }

  private onward(): void {
    services.audio.sfx('sfx.footsteps', { volume: 0.6 });
    if (this.plan.rest) {
      this.sim.state.phase = 'evening';
      this.goto('Evening', { sunday: true }, 900);
    } else this.goto('Desk', undefined, 700);
  }
}

