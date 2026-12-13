/**
 * The Fullscreen button's on-screen side (Round 12): a label that says what it will do, the toggle, and on
 * an iPhone in Safari a card showing how to get the game full screen (Add to Home Screen).
 */
import Phaser from 'phaser';
import type { BaseScene, UIButton } from '../scenes/BaseScene';
import { isFullscreen, isStandalone, onFullscreenChange, toggleFullscreen } from '../app/fullscreen';
import { t } from '../i18n/i18n';
import { PAL } from './palette';
import { toast } from './widgets';

/** The button's words now: go full screen, or leave it. */
export function fullscreenLabel(): string {
  // The home-screen app is full screen for good: nothing to leave.
  if (isStandalone() && !document.fullscreenElement) return t('fullscreen.app');
  return isFullscreen() ? t('fullscreen.exit') : t('fullscreen.enter');
}

/** Is there anything for the button to do? (Not in the home-screen app.) */
export function fullscreenToggleable(): boolean {
  return !isStandalone() || !!document.fullscreenElement;
}

/** Run the toggle from a tap, and say what happened (or show the iPhone how). */
export function pressFullscreen(scene: BaseScene, after?: () => void): void {
  void toggleFullscreen().then((r) => {
    if (r === 'home-screen') showHomeScreenGuide(scene);
    else if (r === 'standalone') toast(scene, t('fullscreen.already'), 'info', 300);
    else if (r === 'unsupported') toast(scene, t('fullscreen.unsupported'), 'info', 300);
    after?.();
  });
}

/** Keeps a button's label right as the page goes in and out of full screen (from Escape, a swipe…). */
export function trackFullscreen(scene: BaseScene, b: UIButton): void {
  const off = onFullscreenChange(() => b.container.active && b.setLabel(fullscreenLabel()));
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, off);
}

/** iPhone Safari: how to play full screen (Share → Add to Home Screen, then open the game's icon). */
export function showHomeScreenGuide(scene: BaseScene): void {
  const c = scene.add.container(0, 0).setDepth(9800);
  const shade = scene.add.rectangle(0, 0, 640, 360, 0x000000, 0.7).setOrigin(0, 0).setInteractive();
  const W = 380,
    H = 214;
  const x = 320 - W / 2,
    y = 180 - H / 2;
  const g = scene.add.graphics();
  g.fillStyle(0xf2ead6, 1).fillRect(x, y, W, H);
  g.lineStyle(1, PAL.ink, 1).strokeRect(x + 0.5, y + 0.5, W - 1, H - 1);
  g.fillStyle(PAL.stampRed, 1).fillRect(x, y, 4, H);
  c.add([shade, g]);
  c.add(scene.txt(x + 16, y + 12, t('fullscreen.guideTitle').toUpperCase(), { face: 'label', size: 7, color: PAL.stampRed }));
  c.add(scene.txt(x + 16, y + 28, t('fullscreen.guideIntro'), { face: 'ui', size: 8, color: 0x1c1a16, wrap: W - 32, lineSpacing: 3 }));
  // The three steps, each with its picture: the Share square-and-arrow, the plus in a square, the icon.
  const steps: [string, (gg: Phaser.GameObjects.Graphics, cx: number, cy: number) => void][] = [
    [
      t('fullscreen.step1'),
      (gg, cx, cy) => {
        gg.lineStyle(1.5, 0x2a6ad8, 1).strokeRect(cx - 6, cy - 2, 12, 11);
        gg.lineBetween(cx, cy - 9, cx, cy + 3);
        gg.lineBetween(cx, cy - 9, cx - 3, cy - 6).lineBetween(cx, cy - 9, cx + 3, cy - 6);
      },
    ],
    [
      t('fullscreen.step2'),
      (gg, cx, cy) => {
        gg.lineStyle(1.5, 0x1c1a16, 1).strokeRoundedRect(cx - 7, cy - 7, 14, 14, 3);
        gg.lineBetween(cx - 4, cy, cx + 4, cy).lineBetween(cx, cy - 4, cx, cy + 4);
      },
    ],
    [
      t('fullscreen.step3'),
      (gg, cx, cy) => {
        gg.fillStyle(0x2a2320, 1).fillRoundedRect(cx - 8, cy - 8, 16, 16, 4);
        gg.lineStyle(1, PAL.brass, 1).strokeRoundedRect(cx - 6, cy - 6, 12, 12, 2);
      },
    ],
  ];
  let sy = y + 76;
  steps.forEach(([text, draw], i) => {
    const gg = scene.add.graphics();
    draw(gg, x + 30, sy + 8);
    c.add(gg);
    const tt = scene.txt(x + 48, sy, `${i + 1}. ${text}`, { face: 'ui', size: 8, color: 0x1c1a16, wrap: W - 64, lineSpacing: 2 });
    c.add(tt);
    sy += Math.max(24, tt.height + 8);
  });
  c.add(scene.txt(x + 16, y + H - 22, t('fullscreen.guideNote'), { face: 'ui', size: 6.5, color: PAL.inkSoft, wrap: W - 130, italic: true }));
  const close = scene.button(x + W - 100, y + H - 26, t('common.ok'), () => c.destroy(), { w: 86, h: 18, size: 8, bg: PAL.paper, bgHover: PAL.paperLight, border: PAL.ink });
  c.add(close.container);
  shade.on('pointerup', () => c.destroy());
}
