/**
 * Round 17 (docs/ROUND17.md, D-086): how a forged permit looks. The crude ones anyone can see (crayon, VERY
 * OFFICIAL, a beer mat, a duck for an emblem); the careful ones only beside the specimen (a heading spelt wrong,
 * the band a shade off, another permit's emblem, the wrong typewriter). Drawn over the permit's printed stock,
 * in its own coordinates (the band is 3..w-3 × 3..18; the emblem sits at 10, 5, eleven pixels square).
 */
import Phaser from 'phaser';
import type { Doc } from '../sim/cases/types';
import { PAL, mix } from './palette';

export type Emblem = 'house' | 'hammer' | 'door' | 'loaf' | 'paw' | 'duck';

/** The emblem printed on each permit's stock (tools/art/images.ts). */
export const EMBLEM_OF: Record<string, Emblem> = {
  permit_residence: 'house',
  permit_work: 'hammer',
  permit_visit: 'door',
  permit_provision: 'loaf',
  permit_property: 'house',
  permit_dog: 'paw',
};

/** The specimen's emblem, drawn with a graphics object at (x, y) in `ink` on `ground` (the specimens, the forgeries). */
export function drawEmblem(g: Phaser.GameObjects.Graphics, e: Emblem, x: number, y: number, ink: number, ground: number, s = 1): void {
  const R = (rx: number, ry: number, w: number, h: number, c = ink) => g.fillStyle(c, 1).fillRect(x + rx * s, y + ry * s, w * s, h * s);
  if (e === 'house') {
    g.fillStyle(ink, 1).fillTriangle(x, y + 5 * s, x + 5 * s, y, x + 10 * s, y + 5 * s);
    R(1, 5, 8, 6);
    R(4, 7, 2, 4, ground);
  } else if (e === 'hammer') {
    R(1, 0, 8, 3);
    R(4, 3, 2, 8);
    R(0, 1, 1, 1);
  } else if (e === 'door') {
    R(1, 0, 8, 11);
    R(3, 2, 4, 9, ground);
    R(6, 6, 1, 1);
  } else if (e === 'loaf') {
    g.fillStyle(ink, 1).fillEllipse(x + 5 * s, y + 7 * s, 10 * s, 8 * s);
    for (let k = 0; k < 3; k++) R(2 + k * 3, 4, 1, 3, ground);
  } else if (e === 'paw') {
    g.fillStyle(ink, 1).fillEllipse(x + 5 * s, y + 8 * s, 6 * s, 5 * s);
    for (const [tx, ty] of [[1, 3], [4, 1.5], [7, 1.5], [10, 3]] as const) g.fillCircle(x + tx * s, y + (ty + 1) * s, 1.2 * s);
  } else {
    // A duck: body, head, beak, an eye. Somebody's nephew was proud of it.
    g.fillStyle(ink, 1).fillEllipse(x + 4.5 * s, y + 8 * s, 9 * s, 5 * s);
    g.fillCircle(x + 8 * s, y + 3.5 * s, 2.5 * s);
    g.fillStyle(0xd89a2a, 1).fillTriangle(x + 10 * s, y + 3 * s, x + 13 * s, y + 4 * s, x + 10 * s, y + 5 * s);
    g.fillStyle(ground, 1).fillCircle(x + 8.5 * s, y + 3 * s, 0.6 * s);
  }
}

/** A tint turned a little round the colour wheel: close enough to pass, wrong beside the specimen. */
export function shifted(tint: number, by = 0.09): number {
  const c = Phaser.Display.Color.IntegerToColor(tint);
  const hsv = Phaser.Display.Color.RGBToHSV(c.red, c.green, c.blue);
  const h = ((hsv.h + by) % 1 + 1) % 1;
  const out = Phaser.Display.Color.HSVToRGB(h, Math.min(1, hsv.s * 1.1), hsv.v) as { r: number; g: number; b: number };
  return Phaser.Display.Color.GetColor(out.r, out.g, out.b);
}

export interface ForgeryLook {
  /** The heading printed (or drawn) on it, when not the specimen's. */
  header?: string;
  /** The face its entries and heading are written in. */
  face?: 'hand' | 'ui';
  /** Ink for the entries (crayon). */
  ink?: number;
  /** What its seal says, and in what colour, when it has one of its own. */
  seal?: { text: string; color: number; rings: 1 | 2 };
}

/**
 * Paint a forged permit's differences over its stock (graphics added through `add`, under the printed entries)
 * and say what else differs (the heading, the face, the ink, the seal).
 */
export function paintForgery(scene: Phaser.Scene, add: (o: Phaser.GameObjects.GameObject) => void, d: Doc, typeId: string, tint: number, w: number, h: number): ForgeryLook {
  const f = d.forgery;
  if (!f) return {};
  const g = scene.add.graphics();
  add(g);
  const band = mix(tint, PAL.cream, 0.55);
  const own = EMBLEM_OF[typeId] ?? 'house';
  const coverEmblem = (ground: number) => g.fillStyle(ground, 1).fillRect(9, 4, 13, 13);
  switch (f.kind) {
    case 'band-shade': {
      const t2 = shifted(tint);
      const b2 = mix(t2, PAL.cream, 0.55);
      g.fillStyle(b2, 1).fillRect(3, 3, w - 6, 15);
      g.fillStyle(t2, 1).fillRect(3, 18, w - 6, 1).fillRect(0, 0, 3, h);
      drawEmblem(g, own, 10, 5, mix(t2, PAL.black, 0.35), b2);
      return {};
    }
    case 'wrong-emblem': {
      coverEmblem(band);
      const others: Emblem[] = (['house', 'hammer', 'door', 'loaf', 'paw'] as Emblem[]).filter((e) => e !== own);
      drawEmblem(g, others[(d.id.length + d.id.charCodeAt(d.id.length - 1)) % others.length] ?? 'door', 10, 5, mix(tint, PAL.black, 0.35), band);
      return {};
    }
    case 'duck':
      coverEmblem(band);
      drawEmblem(g, 'duck', 9, 5, mix(tint, PAL.black, 0.35), band);
      return {};
    case 'header-typo':
      return { header: f.header };
    case 'typeface':
      return { face: 'ui' };
    case 'very-official':
      return { header: f.header, seal: { text: 'REAL', color: 0x8a4a32, rings: 1 } };
    case 'crayon': {
      // Coloured in by hand: the band scribbled over in wax, the emblem a wobbly house, the seal a drawn ring.
      g.fillStyle(0xfff6e0, 0.55).fillRect(3, 3, w - 6, h - 6);
      const wax = 0x3a6ad0;
      for (let y = 5; y < 17; y += 2) g.lineStyle(1.5, wax, 0.55).lineBetween(4 + ((y * 7) % 5), y, w - 6 - ((y * 3) % 7), y + 1);
      coverEmblem(0xfff6e0);
      g.lineStyle(1.25, 0xc83a2a, 1).strokeTriangle(10, 11, 15, 5, 20, 11).strokeRect(11, 11, 8, 5);
      return { face: 'hand', ink: 0x2a4ab0, header: CRAYON_HEADER[typeId] ?? 'Permit', seal: { text: 'SEEL', color: 0xc83a2a, rings: 1 } };
    }
    case 'beermat': {
      // Printed on a beer mat: brown board, a ring of brewer's red, the pub's name where the band should be.
      g.fillStyle(0x8a5a2a, 0.28).fillRect(0, 0, w, h);
      g.fillStyle(0x6a2a1a, 1).fillRect(3, 3, w - 6, 15);
      g.lineStyle(2, 0x8a2a1a, 0.35).strokeCircle(w * 0.62, h * 0.55, Math.min(w, h) * 0.32);
      g.lineStyle(1, 0x8a2a1a, 0.25).strokeCircle(w * 0.62, h * 0.55, Math.min(w, h) * 0.27);
      return { header: 'THE LAMB & FLAG · FINE ALES', face: 'hand' };
    }
    default:
      return {};
  }
}

/** The crayon forgery's heading, by the permit it pretends to be. */
export const CRAYON_HEADER: Record<string, string> = {
  permit_residence: 'Residents Permit',
  permit_work: 'Werk Permit',
  permit_visit: 'Visiting Permit (offishul)',
  permit_provision: 'Bread Permit',
  permit_property: 'House Permit',
  permit_dog: 'Dog Lisense',
};
