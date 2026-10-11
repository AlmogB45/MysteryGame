/**
 * Renders archive fiche (text, tables, registers, photographs, maps) into a container, and converts
 * fiche into desk documents for tube deliveries.
 */
import Phaser from 'phaser';
import type { BaseScene } from '../scenes/BaseScene';
import type { Card, Fiche } from '../content/schemas';
import type { Doc } from '../sim/cases/types';
import { services } from '../app/services';
import { PAL } from './palette';
import { drawMap } from './MapView';
import { docId } from '../sim/cases/docs';

const R = (s: string) => services.session?.text(s) ?? s;

/** Draw a fiche at (x, y) within width w; returns the container (height via getBounds). */
export function renderFiche(scene: BaseScene, f: Fiche, x: number, y: number, w: number, opts: { dark?: boolean } = {}): Phaser.GameObjects.Container {
  const c = scene.add.container(x, y);
  const ink = opts.dark ? 0xd8d4c0 : PAL.ink;
  const dim = opts.dark ? 0x9a9688 : PAL.inkSoft;
  c.add(scene.txt(0, 0, R(f.title), { face: 'label', size: 6, color: opts.dark ? PAL.lamp : PAL.stampRed, wrap: w }));
  let cy = 14;
  if (f.kind === 'text') {
    const t = scene.txt(0, cy, R(f.body ?? '').trim(), { face: f.hand ? 'hand' : 'type', size: f.hand ? 7.5 : 7, color: f.hand === 'carrow' ? PAL.verdigris : ink, wrap: w, lineSpacing: 2 });
    c.add(t);
    cy += t.height + 6;
  } else if (f.kind === 'table' || f.kind === 'register') {
    const cols = f.columns ?? [];
    const rows = (f.rows ?? []).map((r) => r.map(R)).filter((r) => r.some((cell, i) => i > 0 && cell.trim() !== '') && r[1]?.trim() !== '');
    const colW = cols.map((_, i) => (i === 0 ? 0.24 : (1 - 0.24) / Math.max(1, cols.length - 1)) * w);
    let cx = 0;
    cols.forEach((h, i) => {
      c.add(scene.txt(cx, cy, h.toUpperCase(), { face: 'label', size: 5, color: dim }));
      cx += colW[i] ?? 60;
    });
    cy += 10;
    const g = scene.add.graphics();
    g.lineStyle(1, dim, 0.5).lineBetween(0, cy - 2, w, cy - 2);
    c.add(g);
    for (const r of rows) {
      let rx = 0;
      let rowH = 9;
      r.forEach((cell, i) => {
        const hand = f.kind === 'register' && i > 0;
        const t = scene.txt(rx, cy, cell, { face: hand ? 'hand' : 'type', size: hand ? 6.5 : 6, color: cell.startsWith('withdrawn') ? (opts.dark ? 0xe8b0a0 : PAL.stampRed) : ink, wrap: (colW[i] ?? 60) - 4 });
        c.add(t);
        rowH = Math.max(rowH, t.height + 1);
        rx += colW[i] ?? 60;
      });
      cy += rowH;
    }
    cy += 4;
  } else if (f.kind === 'photo' && f.image) {
    const img = scene.add.image(0, cy, f.image).setOrigin(0, 0);
    const scale = Math.min(1, w / img.width);
    img.setScale(scale);
    c.add(img);
    for (const o of f.overlay ?? []) {
      const t = scene.txt(o.x * scale, cy + o.y * scale, R(o.text), { face: o.face as 'stone', size: o.size * scale, color: parseInt(o.color.slice(1), 16), align: 'center', fixedFace: true });
      t.setOrigin(0.5, 0);
      c.add(t);
    }
    cy += img.height * scale + 6;
  } else if (f.kind === 'map' && f.map) {
    const ed = services.content.maps.find((m) => m.id === f.map);
    if (ed) {
      const m = drawMap(scene, ed, 0, cy, Math.min(1, w / 520), {});
      c.add(m.container);
      cy += 300 * Math.min(1, w / 520) + 6;
    }
  }
  if (f.caption) {
    const cap = scene.txt(0, cy, R(f.caption), { face: 'type', size: 6.5, color: dim, wrap: w, italic: true });
    c.add(cap);
  }
  return c;
}

/** Plain-text rendering of a fiche, for a delivered paper copy on the desk. */
export function ficheText(f: Fiche): string {
  if (f.kind === 'text') return R(f.body ?? '').trim();
  if (f.kind === 'table' || f.kind === 'register') {
    const rows = (f.rows ?? []).map((r) => r.map(R)).filter((r) => r[1]?.trim() !== '' && r.some((x, i) => i > 0 && x.trim()));
    const lines = [(f.columns ?? []).join(' | '), ...rows.map((r) => r.join(' | '))];
    return lines.join('\n') + (f.caption ? `\n\n${R(f.caption)}` : '');
  }
  return R(f.caption ?? f.title);
}

/** A tube copy of an archive card, as a desk document. */
export function cardToDoc(card: Card): Doc {
  return {
    id: docId('tb'),
    type: 'sheet',
    title: `${card.ref} · ${R(card.title)}`,
    roles: {},
    values: {},
    body: ficheText(card.fiche),
    stamps: [],
    entities: card.learn,
    noteTitle: `${card.ref} · ${R(card.title)}`,
    reference: true,
  };
}
