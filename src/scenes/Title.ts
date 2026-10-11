/**
 * Title screen: rain on Ostrel at dusk, the faint lights on the Rise, a quiet menu.
 */
import { BaseScene } from './BaseScene';
import { services } from '../app/services';
import { t } from '../i18n/i18n';
import { PAL } from '../ui/palette';
import { addRain } from '../ui/fx';

export class TitleScene extends BaseScene {
  constructor() {
    super('Title');
  }

  create(): void {
    this.setupScene();
    this.add.image(0, 0, 'bg.title').setOrigin(0, 0);
    addRain(this, { count: 140, alpha: 0.35 });
    services.audio.stop('radio');
    services.audio.music('music.strings_low', { fadeMs: 2000 });
    services.audio.ambience('ambience.rain', { fadeMs: 1500 });

    const title = this.txt(320, 70, t('game.title'), { face: 'stone', size: 26, color: PAL.paperLight, align: 'center', bold: true, fixedFace: true });
    title.setOrigin(0.5).setShadow(0, 2, '#000000', 0, false, true).setAlpha(0);
    this.tweens.add({ targets: title, alpha: 1, duration: 2200, ease: 'Sine.easeOut' });
    this.add.image(320, 112, 'ui.logo').setAlpha(0.35).setScale(0.5);

    const latest = services.saves.latest();
    const items: [string, () => void, boolean][] = [
      [t('menu.continue'), () => this.continueGame(), !!latest],
      [t('menu.new'), () => this.goto('FamilyPortrait', undefined, 900), true],
      [t('menu.load'), () => this.scene.launch('SaveLoad', { mode: 'load', from: 'Title' }), !!latest],
      [t('menu.settings'), () => this.scene.launch('Settings', { from: 'Title' }), true],
      [t('menu.credits'), () => this.goto('Credits', { fromTitle: true }), true],
    ];
    let y = 200;
    for (const [label, fn, enabled] of items) {
      if (!enabled && label === t('menu.continue')) continue;
      this.button(260, y, label, fn, { w: 120, h: 18, bg: PAL.sootDark, bgHover: PAL.soot, border: PAL.paperDark, textColor: PAL.paperLight, disabled: !enabled });
      y += 24;
    }
    if (latest) {
      this.txt(320, y + 6, `${latest.summary.protagonist} ${latest.summary.surname} — ${latest.summary.act}`, { size: 8, color: PAL.paperShadow, align: 'center' }).setOrigin(0.5, 0);
    }
    this.txt(632, 350, 'v0.1', { size: 7, color: PAL.sootLight, align: 'right' }).setOrigin(1, 1);
    this.fadeIn(1200);
  }

  private continueGame(): void {
    const latest = services.saves.latest();
    if (!latest) return;
    this.registry.set('loadFile', latest);
    this.goto('Resume', undefined, 600);
  }
}
