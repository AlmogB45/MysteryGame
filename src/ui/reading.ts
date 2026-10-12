/**
 * Reading overlays used in the flat: the newspaper, the post, and the biscuit tin of letters.
 */
import type { RoomScene } from '../scenes/RoomScene';
import type { DayPlan } from '../sim/story/director';
import type { Letter } from '../content/schemas';
import { services } from '../app/services';
import { PAL } from './palette';

export function openNewspaper(scene: RoomScene, plan: DayPlan): void {
  const m = scene.modalPanel(150, 30, 340, 300, 0xd4d0c4);
  const c = m.container;
  const n = plan.newspaper;
  const game = services.session;
  c.add(scene.txt(320, 40, n.paper.toUpperCase(), { face: 'news', size: 14, color: PAL.ink, align: 'center', fixedFace: true }).setOrigin(0.5, 0));
  const g = scene.add.graphics();
  g.lineStyle(1, PAL.ink, 1).lineBetween(162, 62, 478, 62).lineBetween(162, 64, 478, 64);
  c.add(g);
  c.add(scene.txt(320, 68, `${plan.date.d}.${['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'][plan.date.m - 1]}.${plan.date.y} · ONE PENNY`, { face: 'label', size: 5, color: PAL.inkSoft, align: 'center' }).setOrigin(0.5, 0));
  const head = scene.txt(320, 84, game ? game.text(n.headline) : n.headline, { face: 'news', size: 13, color: PAL.ink, align: 'center', wrap: 300, bold: true, fixedFace: true }).setOrigin(0.5, 0);
  c.add(head);
  // The deck follows the headline, however many lines it took.
  let y = 84 + head.height + 6;
  if (n.sub) {
    const sub = scene.txt(320, y, n.sub, { face: 'news', size: 9, color: PAL.inkSoft, align: 'center', wrap: 300, italic: true, fixedFace: true }).setOrigin(0.5, 0);
    c.add(sub);
    y += sub.height + 10;
  }
  const say = (s: string) => (game ? game.text(s) : s);
  const rule = (at: number) => {
    const r = scene.add.graphics();
    r.lineStyle(1, PAL.ink, 0.6).lineBetween(176, at, 464, at);
    c.add(r);
  };
  // The world's story: a second column-head with its own deck and body, not a run-on bullet.
  if (n.feature) {
    rule(y - 4);
    const h = scene.txt(320, y, say(n.feature.headline).toUpperCase(), { face: 'news', size: 9, color: PAL.ink, align: 'center', wrap: 290, bold: true, fixedFace: true }).setOrigin(0.5, 0);
    c.add(h);
    y += h.height + 2;
    if (n.feature.sub) {
      const sb = scene.txt(320, y, say(n.feature.sub), { face: 'news', size: 7, color: PAL.inkSoft, align: 'center', wrap: 290, italic: true, fixedFace: true }).setOrigin(0.5, 0);
      c.add(sb);
      y += sb.height + 3;
    }
    for (const p of n.feature.body) {
      const t = scene.txt(176, y, say(p), { face: 'type', size: 6.5, color: PAL.ink, wrap: 290, lineSpacing: 1 });
      c.add(t);
      y += t.height + 4;
    }
    y += 4;
  }
  const briefs = [...n.stories];
  if (plan.event) briefs.unshift(plan.event.notice);
  if (briefs.length) {
    rule(y - 4);
    c.add(scene.txt(176, y, 'IN BRIEF', { face: 'label', size: 5, color: PAL.inkSoft }));
    y += 10;
  }
  const bottom = 318;
  for (const s of briefs) {
    const t = scene.txt(176, y, `— ${say(s)}`, { face: 'type', size: 7, color: PAL.ink, wrap: 290 });
    // The page ends where the paper does.
    if (y + t.height > bottom) {
      t.destroy();
      break;
    }
    c.add(t);
    y += t.height + 6;
  }
  services.audio.sfx('sfx.page_turn', { volume: 0.6 });
}

function sortLetters(ls: Letter[]): Letter[] {
  return [...ls].sort((a, b) => (a.year ?? 999) - (b.year ?? 999));
}

/** The biscuit tin (her letters) or the post (mail received), with a reading pane. */
export function openLetters(scene: RoomScene, which: 'tin' | 'post', onRead?: (l: Letter) => void): void {
  const game = services.session;
  if (!game) return;
  const all = [...services.content.letters.values()];
  const list =
    which === 'tin'
      ? sortLetters(all.filter((l) => l.from === 'spouse'))
      : all.filter((l) => l.from !== 'spouse' && game.state.collections.includes(`mail:${l.id}`));
  const m = scene.modalPanel(16, 14, 608, 320, PAL.sootDark);
  const c = m.container;
  c.add(scene.txt(26, 22, which === 'tin' ? 'THE BISCUIT TIN WITH THE BLUE LID' : 'THE POST', { face: 'label', size: 6, color: PAL.lamp }));
  const pane = scene.add.container(0, 0);
  c.add(pane);
  const show = (l: Letter) => {
    pane.removeAll(true);
    const g = scene.add.graphics();
    const paperCol = l.face === 'hand' ? 0xece0c4 : 0xe4e0d4;
    g.fillStyle(paperCol, 1).fillRect(200, 22, 414, 304);
    if (l.face === 'hand') for (let y = 52; y < 320; y += 13) g.lineStyle(1, 0x8aa0c0, 0.35).lineBetween(212, y, 604, y);
    g.lineStyle(1, PAL.paperDark, 1).strokeRect(200.5, 22.5, 413, 303);
    pane.add(g);
    const face = l.face === 'hand' ? 'hand' : 'type';
    const color = l.from === 'spouse' ? PAL.inkBlue : PAL.ink;
    let y = 30;
    if (l.date) {
      const d = scene.txt(604, y, l.date, { face, size: l.face === 'hand' ? 8 : 7, color, align: 'right' }).setOrigin(1, 0);
      pane.add(d);
      y += 16;
    }
    const body = game.text(l.body.trim());
    const t = scene.txt(212, y, body, { face, size: l.face === 'hand' ? 8.5 : 7, color, wrap: 390, lineSpacing: l.face === 'hand' ? 0 : 2 });
    // Shrink to fit the page if needed.
    if (t.height > 290 - y) t.setScale(Math.max(0.72, (290 - y) / t.height));
    pane.add(t);
    if (l.from === 'spouse') {
      // Her signature: an initial and a small moth instead of a full stop.
      const moth = scene.add.graphics();
      const mx = 222 + 10,
        my = Math.min(312, y + t.displayHeight - 6);
      moth.fillStyle(PAL.inkBlue, 0.9).fillEllipse(mx, my, 3, 6).fillTriangle(mx, my, mx - 6, my - 4, mx - 5, my + 3).fillTriangle(mx, my, mx + 6, my - 4, mx + 5, my + 3);
      pane.add(moth);
    }
    if (!game.state.lettersRead.includes(l.id)) {
      game.state.lettersRead.push(l.id);
      game.learn(l.learn);
      if (l.from === 'spouse') game.adjust('fatigue', 2, 'reading late');
    }
    onRead?.(l);
    services.audio.sfx('sfx.paper', { volume: 0.5 });
  };
  if (!list.length) {
    c.add(scene.txt(26, 50, which === 'post' ? 'Nothing today.' : 'Empty.', { face: 'ui', size: 8, color: PAL.paperShadow }));
    return;
  }
  list.forEach((l, i) => {
    const read = game.state.lettersRead.includes(l.id);
    const label = `${l.date ?? l.from}${l.from === 'spouse' ? '' : ''}\n${game.text(l.title)}`;
    const t = scene.txt(26, 40 + i * 28, label, { face: l.face === 'hand' ? 'hand' : 'ui', size: 7, color: read ? PAL.paperShadow : PAL.paperLight, wrap: 166 });
    t.setInteractive({ useHandCursor: true });
    t.on('pointerup', () => {
      show(l);
      t.setColor('#b8a888');
    });
    c.add(t);
  });
  const first = list.find((l) => !game.state.lettersRead.includes(l.id)) ?? list[list.length - 1];
  if (first) show(first);
}
