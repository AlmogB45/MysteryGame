/**
 * A small card for a random happening, with its choices. Pauses nothing; the scene stays usable.
 */
import type { BaseScene } from '../scenes/BaseScene';
import type { Game } from '../sim/game';
import { drawSurprise, chooseSurprise, describeEffects, type SurpriseWhere } from '../sim/world/surprises';
import { services } from '../app/services';
import { PAL } from './palette';

/** Draw and show today's surprise for a place, once any coach lesson has cleared. */
export function offerSurprise(scene: BaseScene, sim: Game, where: SurpriseWhere, delay: number, busy: () => boolean = () => false): void {
  const sp = drawSurprise(sim, where);
  if (!sp) return;
  const tryShow = () => {
    if (!scene.scene.isActive()) return;
    // Never on top of a memory (they used to open together on a morning: two modals at once).
    if (busy() || scene.data.get('remembering')) return void scene.time.delayedCall(600, tryShow);
    show();
  };
  const show = () => {
    const W = 230;
    scene.data.set('surprise', true);
    const c = scene.add.container(320 - W / 2, 60).setDepth(9200);
    const body = scene.txt(12, 22, sim.text(sp.text), { face: 'hand', size: 8, color: PAL.inkBlue, wrap: W - 24, lineSpacing: 1 });
    const fx = sp.choices.length ? '' : describeEffects(sp.effects);
    let h = body.height + 34 + (fx ? 12 : 0) + (sp.choices.length ? sp.choices.length * 18 : 18);
    const bg = scene.add.graphics();
    const draw = () => {
      bg.clear();
      bg.fillStyle(0x000000, 0.3).fillRect(3, 3, W, h);
      bg.fillStyle(0xf2ead4, 1).fillRect(0, 0, W, h);
      bg.lineStyle(1, PAL.paperDark, 1).strokeRect(0.5, 0.5, W - 1, h - 1);
    };
    draw();
    const title = scene.txt(12, 7, sp.title.toUpperCase(), { face: 'label', size: 6, color: PAL.stampRed });
    c.add([bg, title, body]);
    let y = body.y + body.height + 6;
    if (fx) {
      c.add(scene.txt(12, y, fx, { face: 'label', size: 5.5, color: (sp.effects?.money ?? 0) < 0 || (sp.effects?.health ?? 0) < 0 ? PAL.bad : PAL.good }));
      y += 12;
    }
    // Keyboard: 1, 2… pick a choice; SPACE or ENTER says "All right".
    let choiceKeys: (() => void)[] = [];
    let ok: (() => void) | null = null;
    const onKey = (e: KeyboardEvent) => {
      const n = Number(e.key);
      if (choiceKeys.length && n >= 1 && n <= choiceKeys.length) choiceKeys[n - 1]!();
      else if (ok && (e.key === ' ' || e.key === 'Enter')) ok();
    };
    scene.input.keyboard?.on('keydown', onKey);
    const close = () => {
      scene.input.keyboard?.off('keydown', onKey);
      ok = null;
      choiceKeys = [];
      scene.data.set('surprise', false);
      scene.tweens.add({ targets: c, alpha: 0, duration: 250, onComplete: () => c.destroy() });
    };
    const btn = (label: string, fn: () => void) => {
      const b = scene.button(12, y, label, fn, { w: W - 24, h: 14, size: 7, bg: PAL.paper, bgHover: PAL.paperLight, border: PAL.ink });
      c.add(b.container);
      y += 18;
      return b;
    };
    if (sp.choices.length) {
      const pick = (i: number) => {
          choiceKeys = [];
          const ch = sp.choices[i]!;
          const result = chooseSurprise(sim, sp, i);
          for (const b of buttons) b.container.destroy();
          y = body.y + body.height + 6;
          const r = scene.txt(12, y, result, { face: 'hand', size: 8, color: PAL.ink, wrap: W - 24 });
          const fx2 = describeEffects(ch.effects);
          c.add(r);
          y += r.height + 4;
          if (fx2) {
            c.add(scene.txt(12, y, fx2, { face: 'label', size: 5.5, color: (ch.effects?.money ?? 0) < 0 || (ch.effects?.health ?? 0) < 0 ? PAL.bad : PAL.good }));
            y += 12;
          }
          if ((ch.effects?.money ?? 0) > 0) services.audio.sfx('sfx.coin', { volume: 0.6 });
          btn('All right', close);
          ok = close;
          h = y + 4;
          draw();
      };
      const buttons = sp.choices.map((ch, i) => btn(`${i + 1}. ${sim.text(ch.text)}`, () => pick(i)));
      choiceKeys = sp.choices.map((_, i) => () => pick(i));
    } else {
      btn('All right', close);
      ok = close;
    }
    if ((sp.effects?.money ?? 0) > 0) services.audio.sfx('sfx.coin', { volume: 0.6 });
    else services.audio.sfx('sfx.paper', { volume: 0.4 });
    c.setAlpha(0);
    scene.tweens.add({ targets: c, alpha: 1, duration: 250 });
  };
  scene.time.delayedCall(delay, tryShow);
}
