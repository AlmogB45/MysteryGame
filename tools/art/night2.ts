/**
 * Round 15 (docs/ROUND15.md): the Customs House after hours, finished. Two new rooms (the clock room behind the
 * great dial over the quay; the boiler room off the cellar passage), and a dressing pass for every night room
 * (pendant lamps, radiators, frames, shelves, rugs, the light that falls from windows and embers) placed clear
 * of the hotspots in content/night/night.yaml.
 */
import { Raster } from './raster';
import { Rng } from '../../src/sim/rng/rng';
import { PAL, mix } from '../../src/ui/palette';
import { bricks, planks, vignette } from './paint';
import { bevelEdges, contactShadow, glow, shaft } from './rooms';

/** The same night tint the rooms use. */
export const N = (c: number, k = 0.42) => mix(c, PAL.night, k);
const MOON = mix(PAL.coldLight, PAL.paperLight, 0.35);
const EMBER = mix(PAL.lamp, PAL.stampRed, 0.45);

// ---------------------------------------------------------------------------- props

/** A pendant lamp, unlit, hanging from the ceiling on its flex. */
export function pendant(r: Raster, x: number, drop = 40): void {
  r.rect(x, 0, 1, drop, N(PAL.sootDark, 0.3));
  r.poly([[x - 12, drop + 10], [x + 13, drop + 10], [x + 6, drop], [x - 5, drop]], N(PAL.green, 0.45));
  r.rect(x - 12, drop + 10, 25, 1, N(PAL.greenDark, 0.4));
  r.rect(x - 2, drop + 10, 5, 3, N(PAL.paperShadow, 0.5));
}

/** A caged bulb on the wall (basements), dimly alight. */
export function cagedBulb(r: Raster, x: number, y: number): void {
  glow(r, x, y + 4, 60, 44, PAL.lamp, 34);
  r.rect(x - 4, y - 6, 9, 3, N(PAL.steelDark, 0.3));
  r.circle(x, y + 3, 4, N(PAL.lamp, 0.1));
  for (const dx of [-4, 0, 4]) r.line(x + dx, y - 3, x + dx * 0.6, y + 8, N(PAL.steelDark, 0.25));
  r.ring(x, y + 3, 5, N(PAL.steelDark, 0.25), 1);
}

/** A cast-iron radiator under a window. */
export function radiator(r: Raster, x: number, y: number, w: number, h = 26): void {
  contactShadow(r, x - 2, y + h, w + 4, 60);
  for (let i = 0; i < w; i += 6) {
    r.rect(x + i, y + 2, 5, h - 4, N(PAL.steel, 0.45));
    r.rect(x + i, y + 2, 1, h - 4, N(PAL.paperLight, 0.55));
  }
  r.rect(x - 1, y, w + 2, 3, N(PAL.steelDark, 0.4));
  r.rect(x - 1, y + h - 3, w + 2, 3, N(PAL.steelDark, 0.4));
  r.rect(x + w, y + h - 6, 10, 2, N(PAL.steelDark, 0.4));
}

/** A framed picture or notice. `fill` paints the inside. */
export function frame(r: Raster, x: number, y: number, w: number, h: number, fill: (x: number, y: number, w: number, h: number) => void, wood: number = PAL.woodDark): void {
  r.rect(x + 2, y + 3, w, h, N(PAL.black, 0.2), 90);
  r.rect(x, y, w, h, N(wood, 0.35));
  bevelEdges(r, x, y, w, h, N(PAL.woodLight, 0.35), N(PAL.black, 0.2));
  fill(x + 4, y + 4, w - 8, h - 8);
}

/** A printed notice: paper with lines of type. */
export function notice(r: Raster, x: number, y: number, w: number, h: number, rng: Rng, head: number = PAL.ink): void {
  r.rect(x, y, w, h, N(PAL.paperLight, 0.45));
  r.rect(x + 3, y + 3, w - 6, 3, N(head, 0.4));
  for (let ly = y + 10; ly < y + h - 3; ly += 4) r.rect(x + 3, ly, rng.int(Math.floor(w * 0.4), w - 6), 1, N(PAL.inkSoft, 0.45));
}

/** Shelves of box files and bundles. */
export function fileShelves(r: Raster, x: number, y: number, w: number, h: number, rng: Rng): void {
  r.rect(x, y, w, h, N(PAL.woodDark, 0.4));
  for (let sy = y + 4; sy < y + h - 6; sy += 30) {
    r.rect(x + 2, sy + 24, w - 4, 3, N(PAL.wood, 0.35));
    for (let fx = x + 4; fx < x + w - 10; ) {
      const fw = rng.int(6, 12);
      const tone = rng.pick([PAL.paperShadow, PAL.wood, PAL.green, PAL.stampRed, PAL.paper]);
      r.rect(fx, sy + 4 + rng.int(0, 4), fw, 20 - rng.int(0, 4), N(mix(tone, PAL.paperShadow, 0.3), 0.45));
      r.rect(fx + 2, sy + 10, fw - 4, 2, N(PAL.paperLight, 0.5));
      fx += fw + 1;
    }
  }
  bevelEdges(r, x, y, w, h, N(PAL.woodLight, 0.4), N(PAL.black, 0.25));
}

/** A worn rug on the floor, in perspective. */
export function rug(r: Raster, x: number, y: number, w: number, h: number, base: number = PAL.stampRed): void {
  r.poly([[x + 12, y], [x + w - 12, y], [x + w, y + h], [x, y + h]], N(mix(base, PAL.woodDark, 0.45), 0.42));
  r.poly([[x + 18, y + 3], [x + w - 18, y + 3], [x + w - 8, y + h - 3], [x + 8, y + h - 3]], N(mix(base, PAL.paperShadow, 0.2), 0.48));
  r.rect(x + w / 2 - 14, y + h / 2 - 2, 28, 4, N(mix(base, PAL.lamp, 0.3), 0.45));
}

/** Pipes along the ceiling (basements), with brackets. */
export function ceilingPipes(r: Raster, x0: number, x1: number, y: number): void {
  for (const [dy, c] of [[0, PAL.steel], [9, mix(PAL.brass, PAL.steelDark, 0.4)]] as [number, number][]) {
    r.rect(x0, y + dy, x1 - x0, 5, N(c, 0.45));
    r.rect(x0, y + dy, x1 - x0, 1, N(PAL.paperLight, 0.6));
    for (let x = x0 + 30; x < x1; x += 80) r.rect(x, y + dy - 3, 4, 10, N(PAL.steelDark, 0.35));
  }
}

/** A narrow door (a stair door, an iron door). */
function narrowDoor(r: Raster, x: number, y: number, w: number, h: number, iron = false): void {
  const p = iron ? N(PAL.steelDark, 0.35) : N(mix(PAL.woodDark, PAL.green, 0.2), 0.4);
  r.rect(x - 3, y - 3, w + 6, h + 3, N(PAL.sootDark, 0.3));
  r.rect(x, y, w, h, p);
  bevelEdges(r, x, y, w, h, mix(p, PAL.paperLight, 0.2), mix(p, PAL.black, 0.45));
  if (iron) for (let ry = y + 10; ry < y + h; ry += 22) for (const rx of [x + 5, x + w - 6]) r.circle(rx, ry, 1.5, N(PAL.steel, 0.3));
  else {
    r.rect(x + 6, y + 10, w - 12, h * 0.35, mix(p, PAL.paperLight, 0.06));
    r.rect(x + 6, y + h * 0.55, w - 12, h * 0.35, mix(p, PAL.paperLight, 0.06));
  }
  r.circle(x + w - 8, y + h * 0.55, 2, N(PAL.brass, 0.25));
}

// ---------------------------------------------------------------------------- the clock room

export function paintNightClock(w: number, h: number, rng: Rng): Raster {
  const r = new Raster(w, h);
  // brick behind, timber beams, a sloping roof
  bricks(r, 0, 0, w, 262, rng, { base: N(PAL.brick, 0.5), dark: N(PAL.brickDark, 0.5), light: N(PAL.brickLight, 0.5), mortar: N(PAL.sootDark, 0.45) });
  r.poly([[0, 0], [w, 0], [w, 26], [0, 46]], N(PAL.woodDark, 0.45));
  for (const bx of [150, 460, 600]) {
    r.rect(bx, 0, 14, 262, N(PAL.woodDark, 0.4));
    r.rect(bx, 0, 2, 262, N(PAL.woodLight, 0.45));
  }
  r.line(164, 40, 236, 160, N(PAL.woodDark, 0.4));
  r.line(165, 40, 237, 160, N(PAL.woodDark, 0.4));
  // the great dial, from behind: milky glass lit by the quay lamps (clock.view [262, 70, 116, 116])
  const cx = 320,
    cy = 112,
    R = 84;
  glow(r, cx, cy, R * 2.2, R * 1.8, MOON, 60);
  r.circle(cx, cy, R + 6, N(PAL.steelDark, 0.3));
  r.circle(cx, cy, R, mix(MOON, PAL.paperLight, 0.3));
  r.circle(cx, cy, R - 10, mix(MOON, PAL.paperLight, 0.5));
  r.ring(cx, cy, R, N(PAL.steelDark, 0.25), 2);
  for (let i = 0; i < 12; i++) {
    // the numerals, backwards from in here: heavy ticks
    const a = (-i / 12) * Math.PI * 2 - Math.PI / 2;
    const x0 = cx + Math.cos(a) * (R - 6),
      y0 = cy + Math.sin(a) * (R - 6);
    const x1 = cx + Math.cos(a) * (R - 18),
      y1 = cy + Math.sin(a) * (R - 18);
    r.line(x0, y0, x1, y1, N(PAL.ink, 0.35));
    r.line(x0 + 1, y0, x1 + 1, y1, N(PAL.ink, 0.35));
  }
  for (let k = 0; k < 4; k++) r.line(cx - R + 8, cy - 30 + k * 20, cx + R - 8, cy - 30 + k * 20, mix(MOON, PAL.cold, 0.2), 60); // glazing bars
  r.line(cx, cy - R, cx, cy + R, N(PAL.steelDark, 0.3), 120);
  // the arbour, the hands hanging loose, and the brass setting plate below (clock.face [236, 196, 168, 38])
  r.circle(cx, cy, 6, N(PAL.brass, 0.25));
  r.rect(cx - 1, cy, 3, 70, N(PAL.ink, 0.3));
  r.rect(cx + 3, cy, 2, 52, N(PAL.ink, 0.3));
  r.rect(cx - 2, cy + 6, 6, 196 - cy - 6, N(PAL.steelDark, 0.35), 160);
  r.rect(240, 200, 160, 30, N(PAL.woodDark, 0.4));
  r.rect(262, 206, 116, 16, N(PAL.brass, 0.3));
  bevelEdges(r, 262, 206, 116, 16, N(PAL.lamp, 0.3), N(PAL.black, 0.3));
  for (let k = 0; k < 3; k++) r.rect(272, 211 + k * 4, 96 - k * 14, 1, N(PAL.ink, 0.3));
  // the movement: a frame of gears on the left, the weights on chains (hide [70, 150, 90, 150])
  r.rect(170, 110, 64, 78, N(PAL.steelDark, 0.35));
  for (const [gx, gy, gr] of [[186, 128, 12], [214, 140, 16], [192, 166, 10], [220, 172, 8]] as [number, number, number][]) {
    r.circle(gx, gy, gr, N(PAL.brass, 0.3));
    r.ring(gx, gy, gr, N(PAL.lamp, 0.25), 1);
    r.circle(gx, gy, 2, N(PAL.ink, 0.2));
    for (let t = 0; t < 10; t++) {
      const a = (t / 10) * Math.PI * 2;
      r.set(Math.round(gx + Math.cos(a) * (gr + 1)), Math.round(gy + Math.sin(a) * (gr + 1)), N(PAL.brass, 0.25));
    }
  }
  r.line(234, 150, cx - 6, cy + 4, N(PAL.steelDark, 0.3));
  for (const [wx, wy] of [[92, 196], [128, 234]] as [number, number][]) {
    r.rect(wx + 6, 46, 1, wy - 46, N(PAL.steel, 0.4));
    r.rect(wx, wy, 14, 44, N(PAL.steelDark, 0.3));
    bevelEdges(r, wx, wy, 14, 44, N(PAL.steel, 0.3), N(PAL.black, 0.2));
  }
  // the winder's book on a shelf under the movement (clock.log [176, 214, 96, 26])
  r.rect(170, 230, 110, 6, N(PAL.wood, 0.4));
  r.rect(182, 220, 40, 10, N(mix(PAL.stampRed, PAL.woodDark, 0.4), 0.4));
  r.rect(224, 222, 34, 8, N(PAL.paperLight, 0.45));
  r.rect(226, 225, 28, 1, N(PAL.inkSoft, 0.4));
  // the cutting, pinned to the beam (clock.cutting [470, 64, 82, 58])
  r.rect(476, 68, 70, 50, N(mix(PAL.paperLight, PAL.lamp, 0.25), 0.4));
  r.rect(480, 72, 62, 6, N(PAL.ink, 0.35));
  for (let ly = 82; ly < 114; ly += 4) r.rect(480, ly, rng.int(30, 60), 1, N(PAL.inkSoft, 0.4));
  r.circle(511, 69, 1.5, N(PAL.stampRed, 0.2));
  // the chime levers, and their card (clock.chimes [470, 176, 120, 40])
  r.rect(474, 150, 110, 18, N(PAL.paperLight, 0.45));
  r.rect(478, 154, 80, 2, N(PAL.ink, 0.35));
  r.rect(478, 160, 96, 1, N(PAL.inkSoft, 0.4));
  r.rect(470, 206, 120, 8, N(PAL.woodDark, 0.35));
  for (let k = 0; k < 5; k++) {
    r.rect(480 + k * 22, 178, 4, 30, N(PAL.steel, 0.35));
    r.circle(482 + k * 22, 178, 4, N(PAL.brass, 0.3));
  }
  // light from the dial on the floor
  shaft(r, [[cx - 60, 200], [cx + 60, 200], [cx + 150, 316], [cx - 150, 316]], MOON, 40, 200, 316);
  narrowDoor(r, 6, 114, 40, 190);
  planks(r, 0, 262, w, h - 262, rng, { base: N(PAL.wood, 0.5), dark: N(PAL.woodDark, 0.5), light: N(PAL.woodLight, 0.5) }, 10);
  r.speckle(0, 0, w, 262, N(PAL.paperLight, 0.5), 0.004, rng, 120); // dust in the light
  vignette(r, 150);
  return r;
}

// ---------------------------------------------------------------------------- the boiler room

export function paintNightBoiler(w: number, h: number, rng: Rng): Raster {
  const r = new Raster(w, h);
  bricks(r, 0, 0, w, 270, rng, { base: N(PAL.brick, 0.48), dark: N(PAL.brickDark, 0.5), light: N(PAL.brickLight, 0.5), mortar: N(PAL.sootDark, 0.45) });
  r.vgrad(0, 0, w, 40, N(PAL.black, 0.2), N(PAL.brick, 0.48), 5);
  ceilingPipes(r, 0, w, 14);
  // the chalk chart (boiler.chart [64, 40, 150, 84])
  r.rect(62, 38, 154, 88, N(PAL.sootDark, 0.25));
  for (let ly = 48; ly < 120; ly += 12) r.rect(70, ly, rng.int(70, 138), 2, mix(PAL.paperLight, PAL.paperShadow, 0.3), 170);
  // the flue pipe and the porter's note (boiler.note [372, 58, 62, 34])
  r.rect(390, 20, 24, 110, N(PAL.steelDark, 0.35));
  r.rect(390, 20, 3, 110, N(PAL.steel, 0.3));
  r.line(392, 62, 380, 66, N(PAL.paperShadow, 0.4));
  r.rect(376, 64, 46, 24, N(PAL.paperLight, 0.4));
  for (let ly = 69; ly < 86; ly += 4) r.rect(380, ly, rng.int(20, 38), 1, N(PAL.inkSoft, 0.4));
  // the boiler: a riveted drum on its brick bed, the firebox glowing
  glow(r, 300, 268, 220, 90, EMBER, 70);
  r.rect(196, 236, 270, 34, N(PAL.brickDark, 0.4));
  r.ellipse(330, 180, 140, 62, N(PAL.steelDark, 0.32));
  r.ellipse(330, 172, 132, 50, N(PAL.steel, 0.36));
  r.rect(200, 160, 260, 4, N(PAL.paperLight, 0.55), 90);
  for (let x = 210; x < 456; x += 16) for (const y of [134, 222]) r.circle(x, y, 1.5, N(PAL.steel, 0.25));
  // the firebox door, embers behind its bars
  r.rect(228, 238, 56, 28, N(PAL.sootDark, 0.25));
  r.rect(234, 244, 44, 18, EMBER);
  for (let x = 236; x < 278; x += 6) r.rect(x, 244, 2, 18, N(PAL.sootDark, 0.2));
  // the maker's plate (boiler.plate [248, 236, 76, 22]) sits by the door
  r.rect(290, 240, 34, 16, N(PAL.brass, 0.3));
  bevelEdges(r, 290, 240, 34, 16, N(PAL.lamp, 0.3), N(PAL.black, 0.3));
  // the manifold and three valve wheels (boiler.valves [322, 150, 128, 64])
  r.rect(326, 176, 120, 8, N(mix(PAL.brass, PAL.steelDark, 0.3), 0.35));
  for (let k = 0; k < 3; k++) {
    const vx = 346 + k * 40,
      vy = 170;
    r.rect(vx - 1, vy, 3, 10, N(PAL.steelDark, 0.3));
    r.ring(vx, vy - 6, 12, N(PAL.stampRed, 0.3), 3);
    for (let s = 0; s < 4; s++) {
      const a = (s / 4) * Math.PI * 2 + 0.3;
      r.line(vx, vy - 6, vx + Math.cos(a) * 11, vy - 6 + Math.sin(a) * 11, N(PAL.stampRed, 0.3));
    }
    r.circle(vx, vy - 6, 2.5, N(PAL.brass, 0.25));
    r.rect(vx - 10, vy + 14, 20, 6, N(PAL.paperLight, 0.45));
  }
  // a pressure gauge
  r.circle(470, 120, 12, N(PAL.paperLight, 0.4));
  r.ring(470, 120, 12, N(PAL.brass, 0.3), 2);
  r.line(470, 120, 476, 113, N(PAL.stampRed, 0.2));
  // the coal bunker, its door with the sweep's card, and the chute hatch above (hide [470, 170, 150, 140])
  r.rect(478, 150, 156, 130, N(PAL.woodDark, 0.38));
  bevelEdges(r, 478, 150, 156, 130, N(PAL.woodLight, 0.4), N(PAL.black, 0.2));
  r.poly([[484, 280], [520, 214], [560, 196], [600, 214], [630, 280]], N(PAL.sootDark, 0.15));
  r.speckle(490, 210, 136, 70, N(PAL.steel, 0.4), 0.04, rng, 200);
  r.rect(522, 120, 68, 36, N(PAL.paperLight, 0.45));
  for (let ly = 126; ly < 152; ly += 5) r.rect(526, ly, rng.int(30, 60), 1, N(PAL.inkSoft, 0.4));
  r.rect(482, 34, 112, 52, N(PAL.steelDark, 0.3));
  bevelEdges(r, 482, 34, 112, 52, N(PAL.steel, 0.3), N(PAL.black, 0.3));
  r.line(482, 86, 538, 34, N(PAL.steel, 0.35));
  r.rect(530, 86, 2, 28, N(PAL.steel, 0.35)); // the chain
  // the stoker's book on its nail (boiler.book [590, 52, 44, 44])
  r.rect(596, 56, 32, 36, N(mix(PAL.woodDark, PAL.stampRed, 0.3), 0.4));
  r.rect(600, 60, 24, 3, N(PAL.paperLight, 0.5));
  narrowDoor(r, 4, 120, 40, 192, true);
  r.rect(0, 270, w, h - 270, N(PAL.stoneDark, 0.4));
  r.speckle(0, 270, w, h - 270, N(PAL.sootDark, 0.3), 0.06, rng);
  vignette(r, 140);
  return r;
}

// ---------------------------------------------------------------------------- dressing the other rooms

const ochre = (rx: number, ry: number, rw: number, rh: number, r: Raster) => r.rect(rx, ry, rw, rh, N(mix(PAL.lamp, PAL.paperShadow, 0.5), 0.45));

export function dressHall(r: Raster, rng: Rng): void {
  pendant(r, 360, 30);
  pendant(r, 500, 30);
  frame(r, 330, 60, 90, 60, (x, y, w, h) => notice(r, x, y, w, h, rng, PAL.stampRed));
  radiator(r, 470, 212, 60);
}

export function dressLodge(r: Raster, rng: Rng): void {
  // Arno's stove and kettle, glowing (clear of the board, the photograph and the caddy)
  glow(r, 570, 230, 90, 60, EMBER, 60);
  r.rect(548, 170, 46, 80, N(PAL.sootDark, 0.25));
  r.rect(556, 222, 30, 14, EMBER);
  r.rect(560, 156, 8, 16, N(PAL.steelDark, 0.3));
  r.ellipse(572, 166, 12, 7, N(PAL.steel, 0.35));
  frame(r, 410, 50, 44, 34, (x, y, w, h) => notice(r, x, y, w, h, rng));
  pendant(r, 400, 24);
}

export function dressClerks(r: Raster, rng: Rng): void {
  pendant(r, 220, 26);
  pendant(r, 470, 26);
  frame(r, 360, 54, 70, 50, (x, y, w, h) => notice(r, x, y, w, h, rng, PAL.stampRed));
  radiator(r, 62, 212, 70);
  fileShelves(r, 540, 60, 50, 130, rng);
}

export function dressTube(r: Raster, rng: Rng): void {
  pendant(r, 250, 24);
  frame(r, 30, 60, 70, 50, (x, y, w, h) => notice(r, x, y, w, h, rng));
}

export function dressLanding(r: Raster, rng: Rng): void {
  pendant(r, 320, 22);
  frame(r, 430, 46, 76, 92, (x, y, w, h) => {
    // a founder of the Registry, in oils, gone dark
    r.rect(x, y, w, h, N(mix(PAL.greenDark, PAL.woodDark, 0.5), 0.4));
    r.ellipse(x + w / 2, y + h * 0.38, 12, 15, N(mix(PAL.paperShadow, PAL.lamp, 0.2), 0.45));
    r.rect(x + w / 2 - 18, y + h * 0.6, 36, h * 0.4, N(PAL.sootDark, 0.3));
  }, PAL.brass);
  r.rect(450, 232, 110, 8, N(PAL.wood, 0.4));
  r.rect(456, 240, 6, 22, N(PAL.woodDark, 0.4));
  r.rect(548, 240, 6, 22, N(PAL.woodDark, 0.4));
  void rng;
}

export function dressOske(r: Raster, rng: Rng): void {
  frame(r, 160, 60, 80, 56, (x, y, w, h) => {
    r.rect(x, y, w, h, N(PAL.paperLight, 0.45));
    r.ring(x + w - 14, y + h - 14, 8, N(PAL.stampRed, 0.35), 1);
    for (let ly = y + 6; ly < y + h - 20; ly += 5) r.rect(x + 6, ly, rng.int(30, w - 12), 1, N(PAL.inkSoft, 0.45));
  }, PAL.brass);
  rug(r, 170, 272, 300, 30);
  // a standard lamp by the curtain, unlit
  r.rect(458, 90, 2, 170, N(PAL.brass, 0.35));
  r.poly([[446, 90], [472, 90], [466, 70], [452, 70]], N(mix(PAL.lamp, PAL.paperShadow, 0.5), 0.4));
}

export function dressMaps(r: Raster, rng: Rng): void {
  pendant(r, 300, 22);
  narrowDoor(r, 432, 98, 40, 188);
  // the narrow stair door's sign
  r.rect(436, 86, 32, 8, N(PAL.brass, 0.3));
  ochre(440, 89, 24, 2, r);
  void rng;
}

export function dressCellar(r: Raster, rng: Rng): void {
  ceilingPipes(r, 0, 640, 10);
  cagedBulb(r, 380, 60);
  // the iron door to the boiler room, warm at its foot
  glow(r, 609, 318, 50, 20, EMBER, 60);
  narrowDoor(r, 586, 150, 46, 166, true);
  void rng;
}

export function dressStrong(r: Raster, rng: Rng): void {
  cagedBulb(r, 320, 40);
  fileShelves(r, 420, 60, 180, 130, rng);
}
