/**
 * Round 14 (docs/ROUND14.md): the Help button. A small "?" in the corner when the story has stood still
 * (src/sim/story/help.ts), or after some minutes in a room or at the board with nothing new: a vague hint,
 * and a little more if asked. Never the answer.
 */
import type { BaseScene } from '../scenes/BaseScene';
import type { Game } from '../sim/game';
import { helpOffered, nextHint, type Hint } from '../sim/story/help';
import { services } from '../app/services';
import { PAL } from './palette';
import { t } from '../i18n/i18n';

/** Minutes in one scene with nothing new learned before the button is offered anyway. */
const IDLE_MS = 4 * 60 * 1000;

/** Scenes that are told, not played: no hint there. */
const QUIET = new Set(['Prologue', 'Cemetery', 'FamilyPortrait', 'Ending', 'Credits', 'Title']);

export function addHelpButton(scene: BaseScene, sim: Game, x = 8, y = 8): void {
  if (!sim?.state || QUIET.has(scene.scene.key)) return;
  // (After Hours the top right holds the night's own controls: the help sits under the room's name instead.)
  if (scene.scene.key === 'AfterHours') [x, y] = [10, 24];
  let shown = false;
  const known = () => sim.state.knowledge.length + Object.values(sim.state.assertions).filter((a) => a.confirmed).length;
  const start = known();
  const show = (h: Hint) => {
    if (shown) return;
    shown = true;
    const b = scene.button(x, y, t('help.button'), () => openHelp(scene, sim, h), { w: 42, h: 14, size: 6.5, face: 'label', bg: PAL.sootDark, bgHover: PAL.soot, border: PAL.brass, textColor: PAL.paperLight });
    b.container.setDepth(9400).setAlpha(0);
    scene.tweens.add({ targets: b.container, alpha: 1, duration: 600 });
    // A slow breath, so it can be noticed and ignored.
    scene.tweens.add({ targets: b.container, alpha: 0.7, duration: 1400, yoyo: true, repeat: -1, delay: 700 });
  };
  // Round 18 (D-094): at night the help is tonight's — the first lead still open, at once.
  const lead = scene.scene.key === 'AfterHours' ? sim.night?.leads()[0] : undefined;
  const now = lead ? { id: `night:${lead.id}`, hint: lead.text, more: 'Every lock in the building opens from something the building itself holds: a list, a label, a scratch on a frame. Look in the rooms near it, by lamplight if they are dark.' } : helpOffered(sim);
  if (now) show(now);
  else
    scene.time.delayedCall(IDLE_MS, () => {
      // (Still here, and nothing new since coming in.)
      if (!scene.scene.isActive() || known() !== start) return;
      const h = nextHint(sim);
      if (h) show(h);
    });
}

export function openHelp(scene: BaseScene, sim: Game, h: Hint, heading?: string): void {
  services.audio.sfx('sfx.paper', { volume: 0.4, rate: 1.3 });
  const c = scene.add.container(0, 0).setDepth(9450);
  const shade = scene.add.rectangle(0, 0, 640, 360, 0x000000, 0.45).setOrigin(0, 0).setInteractive();
  const W = 300;
  const body = scene.txt(0, 0, h.hint, { face: 'hand', size: h.id === 'desk' ? 7.5 : 9, color: 0x1c1a16, wrap: W - 32, lineSpacing: 3 });
  const more = h.more ? scene.txt(0, 0, h.more, { face: 'hand', size: h.id === 'desk' ? 7.5 : 8.5, color: 0x3a4a7a, wrap: W - 32, lineSpacing: 3 }).setVisible(false) : null;
  const layout = () => {
    const bh = body.height + (more?.visible ? more.height + 8 : 0);
    const H = 34 + bh + 34;
    const x0 = 320 - W / 2,
      y0 = Math.round(180 - H / 2);
    g.clear();
    g.fillStyle(0x000000, 0.35).fillRect(x0 + 3, y0 + 3, W, H);
    g.fillStyle(0xf2ead6, 1).fillRect(x0, y0, W, H);
    g.lineStyle(1, PAL.ink, 1).strokeRect(x0 + 0.5, y0 + 0.5, W - 1, H - 1);
    title.setPosition(x0 + 16, y0 + 10);
    body.setPosition(x0 + 16, y0 + 26);
    more?.setPosition(x0 + 16, body.y + body.height + 8);
    const by = y0 + H - 24;
    moreBtn?.container.setPosition(x0 + 16, by).setVisible(!!more && !more.visible);
    okBtn.container.setPosition(x0 + W - 86, by);
  };
  const g = scene.add.graphics();
  const title = scene.txt(0, 0, (heading ?? t('help.title')).toUpperCase(), { face: 'label', size: 6.5, color: PAL.stampRed });
  const close = () => c.destroy();
  shade.on('pointerup', close);
  const okBtn = scene.button(0, 0, t('help.ok'), close, { w: 70, h: 16, size: 7, face: 'label', bg: PAL.paper, bgHover: PAL.paperLight, border: PAL.ink });
  const moreBtn = more
    ? scene.button(0, 0, t(h.id === 'desk' ? 'help.desk.more' : 'help.more'), () => {
        more.setVisible(true);
        sim.setFlag(`help:more:${h.id}`);
        layout();
      }, { w: 110, h: 16, size: 7, face: 'label', bg: PAL.paper, bgHover: PAL.paperLight, border: PAL.ink })
    : null;
  c.add([shade, g, title, body, ...(more ? [more] : []), okBtn.container, ...(moreBtn ? [moreBtn.container] : [])]);
  sim.setFlag(`help:asked:${h.id}`);
  layout();
}
