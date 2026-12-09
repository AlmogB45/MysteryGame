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
    this.setupRoomUI();

    this.hotspot(440, 130, 84, 124, 'The Murmur kiosk', () => this.kiosk());
    // The kiosk's name on its canopy.
    this.txt(480, 138, 'THE MURMUR', { face: 'label', size: 5, color: PAL.paperLight, align: 'center' }).setOrigin(0.5);
    this.hotspot(270, 120, 120, 100, 'The poster wall', () => this.setCaption(this.plan.posters.map((p) => p.text).join(' · ')));
    this.hotspot(470, 80, 70, 70, 'The Rise', () => this.setCaption(this.sim.text('The Rise Road climbs to a chained gate. RESERVOIR LANDS — NO ENTRY. Nobody looks at it for long.')));
    const sunday = this.plan.rest;
    const goLabel = sunday ? 'Walk on, past the Memorial Wall' : 'On to the Customs House';
    const go = this.button(522, 314, sunday ? 'Walk on ›' : 'To work ›', () => this.onward(), { w: 100, h: 16, size: 8, bg: PAL.sootDark, bgHover: PAL.soot, border: PAL.paperDark, textColor: PAL.paperLight });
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
    const coat = greyCoatToday(sim.state);
    if (coat === 'watching') lines.push('A man in a grey coat by the lamp post. He is reading a newspaper. He was reading it yesterday, too.');
    else if (coat === 'first') lines.push('A man in a grey coat by the lamp post, reading the Corrow Standard. He was not there yesterday. The access log goes upstairs on Fridays.');
    this.setCaption(lines.join(' ') || 'Coalgate. Coal smoke and wet brick.');
    offerSurprise(this, sim, 'commute', 1500, () => !!this.dialogue || !!this.modal);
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
      fit(this.txt(x + 17, y + 4, lines.join('\n'), { face: 'label', size: 3.5, color: PAL.paperLight, align: 'center' }).setOrigin(0.5, 0), 30, 15);
      fit(this.txt(x + 17, y + 23, p.sub, { face: 'type', size: 3.5, color: PAL.ink, align: 'center', wrap: 30 }).setOrigin(0.5, 0), 30, 21);
    });
  }

  /** A heron chalked on the railway arch: one leg up, its beak pointing up the Rise. */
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
      for (let i = 0; i < 6; i++) {
        const x = 30 + i * 22,
          h = 34 + ((i * 7) % 6);
        const g = this.add.graphics();
        g.fillStyle(PAL.sootDark, 0.85);
        g.fillCircle(x, 268 - h + 4, 4).fillRect(x - 5, 268 - h + 8, 10, h - 14).fillRect(x - 4, 268 - 8, 3, 8).fillRect(x + 1, 268 - 8, 3, 8);
      }
    }
    if (greyCoatToday(this.sim.state)) {
      const g = this.add.graphics();
      g.fillStyle(0x6a6e72, 1).fillCircle(588, 214, 5).fillRect(582, 219, 12, 34).fillRect(583, 253, 4, 14).fillRect(589, 253, 4, 14);
      g.fillStyle(0x3a3e44, 1).fillRect(580, 210, 16, 3).fillRect(583, 205, 10, 6);
      g.fillStyle(PAL.paperLight, 1).fillRect(578, 226, 20, 12);
      this.hotspot(574, 200, 30, 70, 'A man in a grey coat', () => this.setCaption('He turns a page. He does not look up. He does not need to.'));
    }
  }

  private kiosk(): void {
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

