/**
 * The naming deception, part 2. Silence. The music box winds down. Grey rain over an Ostrel
 * cemetery; the names the player just chose are carved on the headstone. One line. Then Monday.
 */
import Phaser from 'phaser';
import { BaseScene } from './BaseScene';
import { services } from '../app/services';
import { t } from '../i18n/i18n';
import { PAL } from '../ui/palette';
import { addRain } from '../ui/fx';
import { engrave, type EngraveLine } from '../ui/engrave';
import { familyDates } from '../sim/family/family';
import { formatLong, dayToDate } from '../sim/calendar/calendar';

export const HEADSTONE = { x: 196, y: 150, w: 250, h: 200 };

/** The lines carved on the headstone for a family (shared with the epilogue amendment). */
export function headstoneLines(): EngraveLine[] {
  const s = services.session;
  if (!s) return [];
  const f = s.state.family;
  const d = familyDates(s.state.seed, f);
  const n = f.children.length;
  const lines: EngraveLine[] = [
    { text: 'IN LOVING MEMORY OF', size: 7, gap: 2 },
    { text: `${f.spouse} ${f.surname}`.toUpperCase(), size: 12, bold: true, gap: 0 },
    { text: `${d.spouseBirth.y} – ${d.recordedDeath.y}`, size: 8, bold: true, gap: 4 },
    { text: n === 1 ? 'AND THEIR CHILD' : 'AND THEIR CHILDREN', size: 7, gap: 2 },
  ];
  f.children.forEach((c, i) => {
    lines.push({ text: `${c.given.toUpperCase()}  ·  ${d.childBirths[i]?.y ?? ''} – ${d.recordedDeath.y}`, size: 9, bold: true, gap: 1 });
  });
  lines[lines.length - 1]!.gap = 5;
  lines.push({ text: 'GONE UP', size: 7, italic: true });
  return lines;
}

export class CemeteryScene extends BaseScene {
  constructor() {
    super('Cemetery');
  }

  create(): void {
    this.setupScene();
    const cam = this.cameras.main;
    cam.setBackgroundColor('#000000');

    this.add.image(0, 0, 'bg.cemetery').setOrigin(0, 0);
    const stone = this.add.image(HEADSTONE.x, HEADSTONE.y, 'img.headstone').setOrigin(0, 0);
    // Engrave the chosen names on the stone's face.
    const faceW = 168;
    const lines = headstoneLines();
    const top = HEADSTONE.y + (lines.length > 7 ? 46 : 54);
    engrave(this, lines, { x: HEADSTONE.x + HEADSTONE.w / 2, y: top, maxWidth: faceW, letterSpacing: 0.5, dark: 0x343634, light: 0xd4d6d0 });
    this.add.image(HEADSTONE.x + HEADSTONE.w + 34, 352, 'fig.mourner').setOrigin(0.5, 1);
    addRain(this, { count: 260, alpha: 0.55, speed: 460, angle: 30 });
    this.add.image(0, 0, 'fx.vignette').setOrigin(0, 0).setDepth(600).setAlpha(0.8);
    void stone;

    // Hold black, wind the box down, then fade in on the grave.
    cam.fadeOut(0, 0, 0, 0);
    this.time.delayedCall(900, () => services.audio.music('music.garden_winddown', { fadeMs: 10, loop: false }));
    this.time.delayedCall(2200, () => {
      services.audio.ambience('ambience.rain_heavy', { fadeMs: 3000 });
      cam.fadeIn(3500, 0, 0, 0);
    });

    const line = this.txt(320, 26, t('cemetery.line'), { face: 'ui', size: 10, color: PAL.paperLight, align: 'center', wrap: 520 });
    line.setOrigin(0.5, 0).setAlpha(0).setDepth(700).setShadow(1, 1, '#000000', 0, false, true);
    this.time.delayedCall(7000, () => this.tweens.add({ targets: line, alpha: 1, duration: 2000 }));

    let advanced = false;
    const advance = () => {
      if (advanced || line.alpha < 0.5) return;
      advanced = true;
      this.toMonday();
    };
    this.time.delayedCall(10000, () => {
      const hint = this.txt(632, 350, '▸', { size: 10, color: PAL.paperShadow }).setOrigin(1, 1).setDepth(700);
      this.tweens.add({ targets: hint, alpha: 0.2, duration: 800, yoyo: true, repeat: -1 });
    });
    this.input.on('pointerup', advance);
    this.input.keyboard?.on('keydown-SPACE', advance);
    this.input.keyboard?.on('keydown-ENTER', advance);
  }

  private toMonday(): void {
    const cam = this.cameras.main;
    services.audio.stop('ambience', 2500);
    cam.fadeOut(2000, 0, 0, 0);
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
          this.scene.start('Home');
        },
      });
    });
  }
}
