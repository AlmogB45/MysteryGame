/**
 * Overlay scenes: Pause, Settings, Save/Load, and the Game Over screen (with checkpoint retry).
 */
import Phaser from 'phaser';
import { BaseScene } from './BaseScene';
import { services } from '../app/services';
import { PAL } from '../ui/palette';
import { t } from '../i18n/i18n';
import { SLOTS, type SlotId } from '../sim/save/save';
import { resumeFromFile, sceneForPhase } from '../app/flow';
import type { Settings, TimerMode, KeyBindings } from '../settings/settings';
import { DEFAULT_KEYS, shownKey } from '../settings/settings';
import { fullscreenLabel, fullscreenToggleable, pressFullscreen, trackFullscreen } from '../ui/fullscreen';
import { isFullscreen } from '../app/fullscreen';

abstract class OverlayScene extends BaseScene {
  protected from = '';
  protected panelG!: Phaser.GameObjects.Graphics;

  protected openOverlay(from: string, w = 360, h = 260): { x: number; y: number } {
    this.setupScene();
    this.from = from;
    this.scene.bringToTop();
    const x = Math.round(320 - w / 2),
      y = Math.round(180 - h / 2);
    this.add.rectangle(0, 0, 640, 360, 0x000000, 0.6).setOrigin(0, 0).setInteractive();
    this.panelG = this.add.graphics();
    this.panelG.fillStyle(PAL.sootDark, 0.97).fillRect(x, y, w, h);
    this.panelG.lineStyle(1, PAL.paperDark, 1).strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    this.input.keyboard?.on('keydown-ESC', () => this.closeOverlay());
    return { x, y };
  }

  protected closeOverlay(): void {
    this.scene.stop();
    if (this.from && this.scene.isPaused(this.from)) this.scene.resume(this.from);
  }

  protected menuButton(x: number, y: number, label: string, fn: () => void, w = 160) {
    return this.button(x, y, label, fn, { w, h: 18, size: 9, bg: PAL.soot, bgHover: PAL.sootLight, border: PAL.paperDark, textColor: PAL.paperLight });
  }
}

export class PauseScene extends OverlayScene {
  constructor() {
    super('Pause');
  }
  /** `noSave`: the desk mid-shift. The shift lives in the scene, so a save there would replay the day's tips and standing. */
  create(data: { from: string; noSave?: boolean }): void {
    const { x, y } = this.openOverlay(data.from, 220, 238);
    this.txt(320, y + 10, 'PAUSED', { face: 'label', size: 8, color: PAL.lamp, align: 'center' }).setOrigin(0.5, 0);
    const bx = x + 30;
    this.menuButton(bx, y + 34, t('menu.resume'), () => this.closeOverlay());
    this.menuButton(bx, y + 58, 'Notes for a New Clerk', () => this.scene.launch('Handbook', { from: 'Pause' }));
    if (data.noSave) this.menuButton(bx, y + 82, t('menu.saveAfterShift'), () => undefined).setDisabled(true);
    else this.menuButton(bx, y + 82, t('menu.save'), () => this.scene.launch('SaveLoad', { mode: 'save', from: 'Pause' }));
    this.menuButton(bx, y + 106, t('menu.load'), () => this.scene.launch('SaveLoad', { mode: 'load', from: 'Pause' }));
    this.menuButton(bx, y + 130, t('menu.settings'), () => this.scene.launch('Settings', { from: 'Pause' }));
    const fsb = this.menuButton(bx, y + 154, fullscreenLabel(), () => pressFullscreen(this, () => fsb.setLabel(fullscreenLabel())));
    fsb.setDisabled(!fullscreenToggleable());
    trackFullscreen(this, fsb);
    this.menuButton(bx, y + 188, t('menu.title'), () => {
      services.audio.stopAll(400);
      const from = this.from;
      this.scene.stop(from);
      this.scene.stop();
      this.scene.start('Title', {});
    });
  }
}

export class SaveLoadScene extends OverlayScene {
  constructor() {
    super('SaveLoad');
  }
  create(data: { mode: 'save' | 'load'; from: string }): void {
    const { x, y } = this.openOverlay(data.from, 400, 250);
    this.txt(320, y + 10, data.mode === 'save' ? 'SAVE' : 'LOAD', { face: 'label', size: 8, color: PAL.lamp, align: 'center' }).setOrigin(0.5, 0);
    const slots = SLOTS.filter((s) => data.mode === 'load' || s !== 'auto');
    slots.forEach((slot: SlotId, i) => {
      const file = services.saves.load(slot);
      const label = file ? `${slot === 'auto' ? t('save.auto') : t('save.slot', { n: i + (data.mode === 'save' ? 1 : 0) })} — ${file.summary.protagonist} ${file.summary.surname} · ${file.summary.act}` : `${slot === 'auto' ? t('save.auto') : t('save.slot', { n: i + (data.mode === 'save' ? 1 : 0) })} — ${t('save.empty')}`;
      const b = this.menuButton(x + 20, y + 36 + i * 30, label, () => {
        if (data.mode === 'save') {
          const s = services.session;
          if (!s) return;
          const ok = services.saves.save(s.state, slot);
          this.txt(320, y + 220, ok ? t('save.saved') : t('save.failed'), { size: 8, color: ok ? PAL.good : PAL.bad, align: 'center' }).setOrigin(0.5, 0);
          this.time.delayedCall(700, () => this.closeOverlay());
        } else if (file) {
          // Stop every game scene, then resume into the saved phase.
          for (const sc of this.scene.manager.getScenes(true)) if (sc.scene.key !== 'Debug' && sc.scene.key !== 'SaveLoad') this.scene.stop(sc.scene.key);
          services.audio.stopAll(300);
          const g = resumeFromFile(file);
          this.scene.stop();
          this.scene.start(sceneForPhase(g.state), {});
        }
      }, 360);
      b.label.setOrigin(0, 0.5).setX(8);
      if (data.mode === 'load' && !file) b.setDisabled(true);
    });
    this.menuButton(x + 120, y + 220, t('menu.back'), () => this.closeOverlay());
  }
}

export class SettingsScene extends OverlayScene {
  private rows!: Phaser.GameObjects.Container;
  private rebinding: keyof KeyBindings | null = null;

  constructor() {
    super('Settings');
  }

  create(data: { from: string }): void {
    const { x, y } = this.openOverlay(data.from, 520, 320);
    this.txt(320, y + 8, t('settings.title').toUpperCase(), { face: 'label', size: 8, color: PAL.lamp, align: 'center' }).setOrigin(0.5, 0);
    this.rows = this.add.container(0, 0);
    this.render(x, y);
    this.menuButton(x + 180, y + 296, t('menu.back'), () => this.closeOverlay());
    this.input.keyboard?.on('keydown', (e: KeyboardEvent) => {
      if (!this.rebinding) return;
      e.preventDefault();
      const name = keyName(e);
      services.updateSettings({ keys: { ...services.settings.keys, [this.rebinding]: name } });
      this.rebinding = null;
      this.render(x, y);
    });
  }

  private render(x: number, y: number): void {
    this.rows.removeAll(true);
    const s = services.settings;
    let ry = y + 28;
    const label = (text: string) => this.rows.add(this.txt(x + 16, ry + 2, text, { size: 8, color: PAL.paperLight }));
    const small = (bx: number, text: string, fn: () => void, selected = false, w = 40) => {
      const b = this.button(bx, ry, text, () => {
        fn();
        this.render(x, y);
      }, { w, h: 14, size: 7, bg: PAL.soot, bgHover: PAL.sootLight, border: PAL.paperDark, textColor: PAL.paperLight });
      b.setSelected(selected);
      if (selected) b.label.setColor('#2a2e3a');
      this.rows.add(b.container);
    };
    const vol = (key: keyof Settings['volume'], text: string) => {
      label(text);
      const v = s.volume[key];
      small(x + 170, '−', () => services.updateSettings({ volume: { ...s.volume, [key]: Math.max(0, Math.round((v - 0.1) * 10) / 10) } }), false, 18);
      this.rows.add(this.txt(x + 196, ry + 2, `${Math.round(v * 100)}%`, { size: 8, color: PAL.lamp }));
      small(x + 230, '+', () => services.updateSettings({ volume: { ...s.volume, [key]: Math.min(1, Math.round((v + 0.1) * 10) / 10) } }), false, 18);
      ry += 17;
    };
    vol('master', t('settings.master'));
    vol('music', t('settings.music'));
    vol('ambience', t('settings.ambience'));
    vol('sfx', t('settings.sfx'));
    vol('radio', t('settings.radio'));
    label(t('settings.textSize'));
    ([1, 1.15, 1.3] as const).forEach((v, i) => small(x + 170 + i * 44, ['A', 'A+', 'A++'][i] as string, () => services.updateSettings({ textScale: v }), s.textScale === v));
    ry += 17;
    label(t('settings.timer'));
    (['normal', 'relaxed', 'off'] as TimerMode[]).forEach((v, i) => small(x + 170 + i * 52, t(`settings.timer.${v}`), () => services.updateSettings({ timer: v }), s.timer === v, 48));
    ry += 17;
    const toggle = (key: 'highContrast' | 'readableFont' | 'reducedMotion' | 'colorblindPatterns', text: string) => {
      label(text);
      small(x + 170, s[key] ? 'On' : 'Off', () => services.updateSettings({ [key]: !s[key] } as Partial<Settings>), s[key]);
      ry += 17;
    };
    toggle('highContrast', t('settings.contrast'));
    toggle('readableFont', t('settings.font'));
    toggle('reducedMotion', t('settings.motion'));
    toggle('colorblindPatterns', t('settings.colorblind'));
    label(t('settings.fullscreen'));
    // (The page goes full screen, not Phaser's canvas parent: the DOM bits must come too. iPhone: the guide.)
    small(x + 170, isFullscreen() ? 'On' : 'Off', () => fullscreenToggleable() && pressFullscreen(this, () => this.render(x, y)), isFullscreen());
    ry += 17;
    label('Deduction');
    small(x + 170, 'Standard', () => services.updateSettings({ deduction: 'standard' }), s.deduction !== 'gentle', 52);
    small(x + 226, 'Gentle', () => services.updateSettings({ deduction: 'gentle' }), s.deduction === 'gentle', 52);
    ry += 17;
    label('Tutorial hints');
    small(x + 170, s.tutorials ? 'On' : 'Off', () => services.updateSettings({ tutorials: !s.tutorials }), s.tutorials);
    small(x + 214, 'Replay all', () => services.updateSettings({ tutorials: true, tutorialsSeen: [] }), false, 60);
    ry += 17;
    label('Developer mode');
    small(x + 170, s.devMode ? 'On' : 'Off', () => services.updateSettings({ devMode: !s.devMode }), s.devMode);
    // Controls (right column)
    let ky = y + 28;
    this.rows.add(this.txt(x + 330, ky, t('settings.keys').toUpperCase(), { face: 'label', size: 6, color: PAL.lamp }));
    ky += 12;
    const names: [keyof KeyBindings, string][] = [
      ['pen', 'Pen (circle)'],
      ['thread', 'Let go of thread'],
      ['stampRecord', 'So recorded'],
      ['stampContest', 'Contested'],
      ['tray', "Oske's tray"],
      ['question', 'Question'],
      ['lamp', 'Lamp'],
      ['notebook', 'Notebook'],
      ['rulebook', 'Rulebook'],
      ['terminal', 'Terminal'],
      ['corner', 'Fold (focused)'],
      ['tidy', 'Tidy desk'],
      ['next', 'Next'],
    ];
    for (const [k, n] of names) {
      this.rows.add(this.txt(x + 330, ky + 1, n, { size: 7, color: PAL.paperLight }));
      const b = this.button(x + 420, ky, this.rebinding === k ? '…' : shownKey(s.keys[k]), () => {
        this.rebinding = k;
        this.render(x, y);
      }, { w: 70, h: 12, size: 6, bg: PAL.soot, bgHover: PAL.sootLight, border: PAL.paperDark, textColor: PAL.paperLight });
      this.rows.add(b.container);
      ky += 13;
    }
    const reset = this.button(x + 420, ky + 4, 'Reset keys', () => {
      services.updateSettings({ keys: { ...DEFAULT_KEYS } });
      this.render(x, y);
    }, { w: 70, h: 12, size: 6, bg: PAL.soot, bgHover: PAL.sootLight, border: PAL.paperDark, textColor: PAL.paperLight });
    this.rows.add(reset.container);
  }
}


function keyName(e: KeyboardEvent): string {
  const map: Record<string, string> = { ' ': 'SPACE', Tab: 'TAB', Enter: 'ENTER', Escape: 'ESC', Backspace: 'BACKSPACE' };
  if (map[e.key]) return map[e.key] as string;
  if (/^[0-9]$/.test(e.key)) return ['ZERO', 'ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN', 'EIGHT', 'NINE'][Number(e.key)] as string;
  return e.key.toUpperCase();
}

const GAME_OVER_TEXT: Record<string, string> = {
  reassigned:
    'A letter on Deputy Registrar Oske’s paper, delivered by hand by a polite man in a grey coat. {protagonist} {surname} is transferred to the Provision Records annex at Fennick, effective at once. No reason is given. None is needed.',
  collapse: '{protagonist} woke in the Ostrel Infirmary. A nurse said he was found on Tallow Quay at dawn. By the time he was well enough to stand, someone else was sitting at his desk.',
  evicted: 'Mr Gorse changed the lock on a Saturday. The biscuit tin with the blue lid was on the landing, with the letters still in it. He was grateful for that, at least.',
};

export class GameOverScene extends BaseScene {
  constructor() {
    super('GameOver');
  }
  create(data: { reason: string }): void {
    this.setupScene();
    this.cameras.main.setBackgroundColor('#000000');
    services.audio.stopAll(800);
    services.audio.music('music.strings_tense', { fadeMs: 3000 });
    const s = services.session;
    if (s) s.state.setbacks++;
    const text = s ? s.text(GAME_OVER_TEXT[data.reason] ?? '') : '';
    this.txt(320, 110, text, { face: 'type', size: 9, color: PAL.paperShadow, align: 'center', wrap: 440, lineSpacing: 4 }).setOrigin(0.5, 0);
    this.button(250, 260, 'Try the day again', () => {
      const file = services.saves.load('auto');
      if (!file) return this.goto('Title');
      const g = resumeFromFile(file);
      this.goto(sceneForPhase(g.state), undefined, 800);
    }, { w: 140, h: 18, size: 9, bg: PAL.soot, bgHover: PAL.sootLight, border: PAL.paperDark, textColor: PAL.paperLight });
    this.button(270, 290, t('menu.title'), () => this.goto('Title'), { w: 100, h: 16, size: 8, bg: PAL.sootDark, bgHover: PAL.soot, border: PAL.paperDark, textColor: PAL.paperShadow });
    this.fadeIn(1500);
  }
}
