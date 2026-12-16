/**
 * The Customs House after hours (Round 9, docs/ROUND9.md §3): the cutaway the clerk plans on, and each
 * room's own picture at night. Every rectangle a hotspot, a door or a hiding place uses in
 * content/night/night.yaml is drawn here at the same place (comments give the rect).
 */
import { Raster } from './raster';
import { Rng } from '../../src/sim/rng/rng';
import { PAL, mix } from '../../src/ui/palette';
import { bricks, planks, person, vignette } from './paint';
import { bevelEdges, contactShadow, glow } from './rooms';
import { dressCellar, dressClerks, dressHall, dressLanding, dressLodge, dressMaps, dressOske, dressStrong, dressTube } from './night2';

/** Night: everything indoors sinks toward a cold blue-black (Round 14: a little less, so things read). */
const N = (c: number, k = 0.42) => mix(c, PAL.night, k);
const MOON = mix(PAL.coldLight, PAL.paperLight, 0.3);

function nightWall(r: Raster, rng: Rng, y0 = 0, y1 = 250, base = mix(PAL.paperShadow, PAL.green, 0.32)): void {
  r.rect(0, y0, r.w, y1 - y0, N(base, 0.54));
  // Old wallpaper: a faint stripe and a small repeat between, gone soft with years of coal smoke (Round 14).
  const stripe = N(mix(base, PAL.black, 0.12), 0.54);
  for (let x = 6; x < r.w; x += 18) {
    r.rect(x, y0 + 10, 2, y1 - y0 - 10, stripe);
    for (let y = y0 + 18; y < y1 - 6; y += 22) r.set(x + 9, y, N(mix(base, PAL.paperLight, 0.12), 0.54)).set(x + 9, y + 1, stripe);
  }
  r.speckle(0, y0, r.w, y1 - y0, N(mix(base, PAL.black, 0.15)), 0.03, rng);
  // the cornice and the picture rail
  r.rect(0, y0, r.w, 6, N(mix(base, PAL.paperLight, 0.1), 0.5));
  r.rect(0, y0 + 6, r.w, 1, N(PAL.black, 0.3));
  r.rect(0, y0 + 30, r.w, 2, N(PAL.woodDark, 0.45));
  r.rect(0, y0 + 30, r.w, 1, N(PAL.woodLight, 0.5));
  r.vgrad(0, y0 + 7, r.w, 36, N(mix(base, PAL.black, 0.35)), N(base, 0.54), 5);
}

function nightFloor(r: Raster, rng: Rng, y0 = 250): void {
  planks(r, 0, y0, r.w, r.h - y0, rng, { base: N(PAL.wood, 0.6), dark: N(PAL.woodDark, 0.6), light: N(PAL.woodLight, 0.6) }, 12);
  r.vgrad(0, y0, r.w, 12, N(PAL.black, 0.2), N(PAL.wood, 0.6), 4);
}

function skirting(r: Raster, y: number): void {
  r.rect(0, y, r.w, 8, N(PAL.woodDark));
  r.rect(0, y, r.w, 1, N(PAL.woodLight));
}

/** A panelled door (x, y, w, h), and the light that comes under it. */
function door(r: Raster, x: number, y: number, w: number, h: number, paint = mix(PAL.woodDark, PAL.green, 0.25), glass = false): void {
  const p = N(paint, 0.45);
  r.rect(x - 4, y - 4, w + 8, h + 4, N(mix(PAL.paperShadow, PAL.woodDark, 0.4)));
  r.rect(x, y, w, h, p);
  bevelEdges(r, x, y, w, h, mix(p, PAL.paperLight, 0.18), mix(p, PAL.black, 0.45));
  const pw = Math.floor((w - 18) / 2);
  for (const [px, py, ph] of [[x + 6, y + 8, glass ? 0 : h * 0.4], [x + 12 + pw, y + 8, glass ? 0 : h * 0.4], [x + 6, y + h * 0.52, h * 0.42], [x + 12 + pw, y + h * 0.52, h * 0.42]] as [number, number, number][]) {
    if (ph <= 0) continue;
    r.rect(px, py, pw, ph, mix(p, PAL.paperLight, 0.06));
    bevelEdges(r, px, py, pw, ph, mix(p, PAL.black, 0.4), mix(p, PAL.paperLight, 0.15));
  }
  if (glass) {
    r.rect(x + 6, y + 8, w - 12, h * 0.4, N(mix(PAL.paperLight, PAL.cold, 0.4), 0.35));
    r.ditherOver(x + 6, y + 8, w - 12, Math.floor(h * 0.4), N(PAL.paperShadow, 0.4), 0.2);
  }
  r.circle(x + w - 9, y + h * 0.55, 2, N(PAL.brass, 0.3));
}

/** A tall window full of moonlight, and the light it lays on the floor. */
function moonWindow(r: Raster, x: number, y: number, w: number, h: number, floorY: number): void {
  r.rect(x - 3, y - 3, w + 6, h + 6, N(PAL.woodDark));
  r.vgrad(x, y, w, h, mix(PAL.nightBlue, MOON, 0.35), PAL.night, 6);
  for (let i = 0; i < 6; i++) r.set(x + 3 + ((i * 17) % (w - 6)), y + 4 + ((i * 11) % Math.max(4, h / 3)), PAL.paperLight, 200);
  r.rect(x + Math.floor(w / 2) - 1, y, 2, h, N(PAL.woodDark));
  for (let yy = y + Math.floor(h / 3); yy < y + h; yy += Math.floor(h / 3)) r.rect(x, yy, w, 2, N(PAL.woodDark));
  // the shaft on the floor
  glow(r, x + w / 2 + 30, floorY + 30, w * 1.1, 26, MOON, 55);
}

/** The finished cutaway: three floors of the Customs House by night. */
export function paintCutaway(w: number, h: number, rng: Rng): Raster {
  const r = new Raster(w, h);
  // sky and the Rise behind
  r.vgrad(0, 0, w, 140, PAL.night, PAL.nightBlue, 8);
  for (let i = 0; i < 40; i++) r.set(rng.int(0, w), rng.int(0, 60), PAL.paperLight, rng.int(60, 200));
  const ridge: [number, number][] = [[0, 80]];
  for (let x = 0; x <= w; x += 20) ridge.push([x, 52 - Math.sin(x / 120) * 10]);
  ridge.push([w, 80]);
  r.poly(ridge, mix(PAL.night, PAL.greenDark, 0.25));
  for (let i = 0; i < 7; i++) r.set(400 + i * 24, 46 - Math.sin((400 + i * 24) / 120) * 10, PAL.lamp);
  // the building's shell: brick, a cornice, the roof
  const bx = 8,
    bw = 624;
  r.rect(bx, 30, bw, 286, N(PAL.brickDark, 0.35));
  bricks(r, bx, 30, bw, 286, rng, { base: N(PAL.brick, 0.5), dark: N(PAL.brickDark, 0.5), light: N(PAL.brickLight, 0.5), mortar: N(PAL.sootDark, 0.4) });
  r.poly([[bx - 6, 34], [bx + bw + 6, 34], [bx + bw - 30, 14], [bx + 30, 14]], N(PAL.steelDark, 0.4));
  r.rect(bx - 6, 32, bw + 12, 4, N(PAL.stone, 0.35));
  // the ground: the quay and the canal
  r.rect(0, 312, w, 48, N(PAL.stoneDark, 0.4));
  r.rect(0, 312, w, 2, N(PAL.stone, 0.3));
  // floor slabs between storeys
  for (const y of [130, 222]) {
    r.rect(bx, y, bw, 6, N(PAL.stoneDark, 0.3));
    r.rect(bx, y, bw, 1, N(PAL.stone, 0.2));
  }
  r.rect(bx, 312, bw, 4, N(PAL.stoneDark, 0.3));
  // rooms are cut open: each a lit box (drawn as interiors are, small)
  const room = (x: number, y: number, rw: number, rh: number, wall: number, lit: number) => {
    r.rect(x, y, rw, rh, N(wall, 0.7));
    r.vgrad(x, y, rw, 16, N(PAL.black, 0.3), N(wall, 0.7), 4);
    r.rect(x, y + rh - 10, rw, 10, N(PAL.wood, 0.55));
    r.rect(x, y + rh - 11, rw, 1, N(PAL.woodLight, 0.5));
    if (lit) glow(r, x + rw / 2, y + rh - 20, rw * 0.6, rh * 0.6, PAL.lamp, lit, x, y, x + rw, y + rh);
    bevelEdges(r, x, y, rw, rh, N(PAL.black, 0.2), N(PAL.stone, 0.3));
  };
  const green = mix(PAL.paperShadow, PAL.green, 0.32);
  // upper: Oske's office, landing, the Map Room
  room(40, 44, 190, 84, mix(green, PAL.woodDark, 0.3), 0);
  room(234, 44, 150, 84, green, 40);
  room(388, 44, 120, 84, mix(PAL.paperShadow, PAL.cold, 0.3), 0);
  room(512, 44, 88, 84, mix(PAL.brickDark, PAL.woodDark, 0.3), 0); // the clock room (Round 15)
  // ground: the Lodge, the Hall, the Clerks' Room, the Tube Room
  room(16, 136, 110, 84, mix(PAL.paperShadow, PAL.woodDark, 0.3), 70);
  room(130, 136, 254, 84, mix(PAL.paperShadow, PAL.cold, 0.4), 18);
  room(388, 136, 120, 84, green, 0);
  room(512, 136, 112, 84, mix(PAL.paperShadow, PAL.brass, 0.15), 0);
  // basement: the Archive, the passage, the Strongroom
  room(40, 228, 190, 84, mix(PAL.brickDark, PAL.soot, 0.4), 60);
  room(234, 228, 150, 84, mix(PAL.brickDark, PAL.soot, 0.3), 0);
  room(388, 228, 96, 84, mix(PAL.brickDark, PAL.stampRed, 0.15), 30); // the boiler room (Round 15)
  room(488, 228, 112, 84, mix(PAL.steelDark, PAL.soot, 0.4), 0);
  // the stairs in the middle column: a dog-leg flight from cellar to landing
  for (let k = 0; k < 2; k++) {
    const y0 = 128 + k * 92;
    for (let s = 0; s < 9; s++) r.rect(250 + s * 12, y0 - s * 9, 14, 3, N(PAL.woodLight, 0.45));
  }
  // furniture silhouettes so each room reads
  const sil = N(PAL.sootDark, 0.1);
  r.rect(120, 100, 70, 18, sil); // Oske's desk
  r.rect(60, 54, 30, 64, sil); // his bookcase
  r.rect(400, 104, 96, 14, sil); // plan chest
  r.rect(404, 60, 80, 34, N(PAL.paperShadow, 0.5)); // a framed map
  // the clock room: the back of the great dial, lit from the quay, and its weights
  r.circle(556, 84, 30, mix(MOON, PAL.paperLight, 0.3));
  r.ring(556, 84, 30, N(PAL.steelDark, 0.3), 2);
  r.rect(555, 62, 2, 24, N(PAL.ink, 0.3));
  r.rect(522, 60, 3, 50, N(PAL.steel, 0.4));
  // the boiler: a drum and its fire
  glow(r, 430, 300, 60, 24, mix(PAL.lamp, PAL.stampRed, 0.45), 80, 388, 228, 484, 312);
  r.ellipse(430, 278, 34, 18, N(PAL.steelDark, 0.35));
  r.rect(420, 290, 18, 8, mix(PAL.lamp, PAL.stampRed, 0.45));
  // the great clock on the gable over the quay
  r.circle(556, 22, 13, mix(MOON, PAL.paperLight, 0.4));
  r.ring(556, 22, 13, N(PAL.steelDark, 0.2), 2);
  r.rect(555, 13, 2, 9, N(PAL.ink, 0.2));
  r.rect(555, 22, 2, 7, N(PAL.ink, 0.2));
  r.rect(24, 160, 50, 34, N(PAL.brass, 0.6)); // key board
  r.rect(160, 200, 150, 6, sil); // benches
  r.rect(400, 196, 40, 14, sil);
  r.rect(460, 196, 40, 14, sil); // two desks
  for (let x = 520; x < 620; x += 10) r.rect(x, 140, 3, 40, N(PAL.brass, 0.4)); // tubes
  for (let s = 0; s < 4; s++) r.rect(50 + s * 44, 244, 36, 58, N(PAL.wood, 0.55)); // archive cabinets
  r.rect(530, 250, 40, 50, N(PAL.steel, 0.5)); // strongroom safe
  for (const [px, py] of [[134, 44], [310, 44], [448, 44], [70, 136], [256, 136], [448, 136], [568, 136]] as [number, number][]) {
    r.rect(px, py, 1, 12, N(PAL.sootDark, 0.3));
    r.rect(px - 4, py + 12, 9, 3, N(PAL.green, 0.4));
  }
  // windows on the façade at each floor end, moonlit
  for (const y of [56, 148]) {
    r.rect(12, y, 6, 40, MOON);
    r.rect(626, y, 6, 40, MOON);
  }
  vignette(r, 120);
  return r;
}

// ---------------------------------------------------------------------------
// Rooms
// ---------------------------------------------------------------------------

export function paintNightHall(w: number, h: number, rng: Rng): Raster {
  const r = new Raster(w, h);
  nightWall(r, rng, 0, 280, mix(PAL.paperShadow, PAL.cold, 0.4));
  // pilasters
  for (const x of [36, 120, 196, 290, 370, 456, 576]) {
    r.rect(x, 0, 8, 280, N(mix(PAL.coldLight, PAL.paperShadow, 0.35)));
    r.rect(x, 0, 1, 280, N(PAL.paperLight, 0.5));
  }
  // tall windows (hotspot hall.windows [48, 52, 64, 112])
  moonWindow(r, 50, 54, 60, 108, 282);
  // the porter's notice (hall.round [128, 98, 64, 54])
  r.rect(130, 100, 60, 50, N(PAL.cork, 0.4));
  r.outline(129, 99, 62, 52, N(PAL.woodDark, 0.4));
  r.rect(136, 106, 48, 38, N(PAL.paperLight, 0.35));
  for (let y = 112; y < 140; y += 5) r.rect(140, y, 40, 1, N(PAL.ink, 0.4));
  r.circle(160, 106, 1.5, PAL.stampRed);
  // the back of window two (hall.window2 [206, 108, 74, 60])
  r.rect(204, 104, 78, 66, N(PAL.woodDark, 0.4));
  r.rect(208, 108, 70, 58, N(mix(PAL.paperLight, PAL.cold, 0.4), 0.5));
  r.line(212, 160, 230, 112, PAL.white, 30);
  r.rect(208, 166, 70, 8, N(PAL.wood, 0.4));
  // the quay door: double doors, a fanlight, moonlight under them (the way out)
  r.rect(292, 130, 76, 150, N(PAL.woodDark, 0.4));
  door(r, 296, 146, 34, 134, mix(PAL.woodDark, PAL.green, 0.2));
  door(r, 330, 146, 34, 134, mix(PAL.woodDark, PAL.green, 0.2));
  r.ellipse(330, 140, 34, 10, N(MOON, 0.2));
  r.rect(296, 278, 68, 2, MOON, 160);
  // the cellar door, stairs going down (door to cellar [378, 168, 68, 152])
  door(r, 382, 172, 60, 108);
  r.rect(396, 160, 32, 8, N(PAL.paperLight, 0.4));
  // the staircase going up (door to landing [462, 96, 92, 224])
  for (let s = 0; s < 12; s++) {
    const sx = 466 + s * 7,
      sy = 272 - s * 15;
    r.rect(sx, sy, 84 - s * 7, 8, N(PAL.woodLight, 0.45));
    r.rect(sx, sy + 8, 84 - s * 7, 7, N(PAL.woodDark, 0.45));
  }
  r.line(462, 280, 550, 100, N(PAL.brass, 0.35));
  r.line(462, 281, 550, 101, N(PAL.brass, 0.5));
  // doors: to the Lodge (left), to the Clerks' Room (right)
  door(r, 0, 124, 42, 156);
  door(r, 598, 124, 42, 156);
  skirting(r, 280);
  // the tiled floor, and the benches
  r.rect(0, 288, w, h - 288, N(PAL.stoneDark, 0.45));
  for (let row = 0; row < 6; row++) for (let x = (row % 2) * 24; x < w; x += 48) r.rect(x, 288 + row * 12, 24, 12, N(PAL.stone, 0.55), 120);
  for (const bx of [60, 170]) {
    r.rect(bx, 250, 90, 8, N(PAL.woodDark, 0.4));
    r.rect(bx + 4, 258, 4, 22, N(PAL.woodDark, 0.45));
    r.rect(bx + 82, 258, 4, 22, N(PAL.woodDark, 0.45));
  }
  // a street lamp outside throws a square of yellow through the fanlight
  glow(r, 330, 300, 80, 20, PAL.lamp, 40);
  dressHall(r, rng); // Round 15
  vignette(r, 150);
  return r;
}

export function paintNightLodge(w: number, h: number, rng: Rng): Raster {
  const r = new Raster(w, h);
  nightWall(r, rng, 0, 250, mix(PAL.paperShadow, PAL.woodDark, 0.25));
  // Arno's lamp is left burning: this room is warm
  glow(r, 440, 160, 260, 160, PAL.lamp, 90);
  // the key board (lodge.board [96, 66, 208, 118]): forty hooks with brass tags
  r.rect(98, 68, 204, 114, N(PAL.woodDark, 0.15));
  bevelEdges(r, 98, 68, 204, 114, N(PAL.woodLight, 0.2), N(PAL.black, 0.1));
  for (let row = 0; row < 4; row++)
    for (let col = 0; col < 10; col++) {
      const kx = 108 + col * 19,
        ky = 78 + row * 26;
      r.rect(kx, ky, 2, 4, N(PAL.steel, 0.2));
      if ((row * 10 + col) % 7 !== 3) {
        r.rect(kx - 2, ky + 4, 6, 8, N(PAL.brass, 0.15));
        r.rect(kx, ky + 12, 2, 6, N(PAL.steelDark, 0.2));
      }
    }
  // a window to the quay, and the clock
  moonWindow(r, 28, 64, 50, 90, 250);
  r.circle(244, 40, 14, N(PAL.woodDark, 0.2));
  r.circle(244, 40, 12, N(PAL.cream, 0.2));
  r.line(244, 40, 244, 32, PAL.ink);
  r.line(244, 40, 250, 42, PAL.ink);
  // Dilys's photograph (lodge.photo [338, 86, 44, 54]) in a matchstick frame
  r.rect(340, 88, 40, 50, N(PAL.sepia, 0.2));
  r.outline(338, 86, 44, 54, N(PAL.sepiaLight, 0.2));
  person(r, 360, 134, 40, N(PAL.sepiaDark, 0.2), { dress: true });
  // the table: kettle, cup, tea caddy (lodge.caddy [466, 184, 44, 22]), the crossword
  r.rect(372, 204, 200, 10, N(PAL.wood, 0.25));
  r.rect(372, 204, 200, 1, N(PAL.woodLight, 0.2));
  r.rect(380, 214, 6, 46, N(PAL.woodDark, 0.25));
  r.rect(558, 214, 6, 46, N(PAL.woodDark, 0.25));
  r.ellipse(420, 196, 14, 10, N(PAL.steel, 0.2)); // kettle
  r.rect(432, 188, 8, 3, N(PAL.steel, 0.2));
  r.rect(468, 186, 40, 18, N(PAL.stampRed, 0.25)); // caddy
  r.rect(468, 186, 40, 3, N(PAL.gold, 0.25));
  r.rect(520, 198, 40, 6, N(PAL.paperLight, 0.2)); // crossword
  contactShadow(r, 372, 214, 200, 60);
  // his chair, his coat on it
  r.rect(520, 220, 40, 6, N(PAL.woodDark, 0.25));
  r.rect(552, 170, 6, 56, N(PAL.woodDark, 0.25));
  r.poly([[530, 176], [560, 176], [566, 230], [526, 230]], N(PAL.inkBlue, 0.35));
  door(r, 598, 124, 42, 156);
  skirting(r, 250);
  nightFloor(r, rng, 258);
  dressLodge(r, rng); // Round 15
  vignette(r, 120);
  return r;
}

export function paintNightClerks(w: number, h: number, rng: Rng): Raster {
  const r = new Raster(w, h);
  nightWall(r, rng, 0, 240);
  // the dado rail and the green below
  r.rect(0, 150, w, 3, N(PAL.woodDark));
  r.rect(0, 153, w, 87, N(mix(PAL.green, PAL.greenDark, 0.45)));
  for (let x = 2; x < w; x += 7) r.rect(x, 153, 1, 87, N(mix(PAL.greenDark, PAL.black, 0.3)));
  // window with moonlight
  moonWindow(r, 60, 34, 80, 100, 250);
  // the hatch to the hall (clerks.hatch [248, 88, 84, 54])
  r.rect(248, 88, 84, 54, N(PAL.woodDark, 0.4));
  r.rect(254, 94, 72, 42, N(PAL.soot, 0.3));
  r.rect(254, 132, 72, 4, N(PAL.wood, 0.4));
  // his own desk (clerks.own-desk [156, 196, 128, 22]; the pen tray clerks.rule [288, 188, 44, 14])
  const desk = (x: number, y: number, dw: number) => {
    r.rect(x, y, dw, 12, N(PAL.wood, 0.45));
    r.rect(x, y, dw, 2, N(PAL.woodLight, 0.4));
    r.rect(x + 4, y + 12, 8, 60, N(PAL.woodDark, 0.45));
    r.rect(x + dw - 12, y + 12, 8, 60, N(PAL.woodDark, 0.45));
    r.rect(x + dw - 70, y + 12, 58, 34, N(PAL.wood, 0.5));
    bevelEdges(r, x + dw - 70, y + 12, 58, 34, N(PAL.woodLight, 0.45), N(PAL.black, 0.2));
  };
  desk(150, 202, 190);
  r.rect(170, 194, 110, 10, N(mix(PAL.greenDark, PAL.soot, 0.2), 0.4)); // blotter
  r.rect(290, 190, 40, 10, N(PAL.steelDark, 0.4)); // pen tray
  r.rect(294, 194, 30, 1, N(PAL.steel, 0.2)); // the rule
  r.rect(296, 192, 2, 4, N(PAL.stampRed, 0.3));
  // his chair
  r.rect(200, 236, 40, 6, N(PAL.woodDark, 0.4));
  r.rect(204, 242, 4, 30, N(PAL.woodDark, 0.4));
  r.rect(232, 242, 4, 30, N(PAL.woodDark, 0.4));
  // Pim's desk (clerks.pim-blotter [418, 184, 94, 18]; clerks.pim-drawer [438, 216, 68, 28])
  desk(400, 202, 150);
  r.rect(420, 188, 90, 12, N(mix(PAL.greenDark, PAL.soot, 0.2), 0.35));
  r.rect(494, 186, 12, 6, N(PAL.paperLight, 0.4)); // the note's corner
  r.rect(440, 218, 64, 24, N(PAL.wood, 0.45));
  bevelEdges(r, 440, 218, 64, 24, N(PAL.woodLight, 0.4), N(PAL.black, 0.2));
  r.rect(466, 226, 12, 8, N(PAL.brass, 0.3)); // the lock
  for (let k = 0; k < 3; k++) r.rect(468 + k * 3, 228, 2, 4, N(PAL.black, 0.2));
  // doors
  door(r, 0, 124, 44, 156);
  door(r, 596, 124, 44, 156, mix(PAL.woodDark, PAL.green, 0.25), true);
  skirting(r, 240);
  nightFloor(r, rng, 248);
  dressClerks(r, rng); // Round 15
  vignette(r, 160);
  return r;
}

export function paintNightTube(w: number, h: number, rng: Rng): Raster {
  const r = new Raster(w, h);
  nightWall(r, rng, 0, 240, mix(PAL.paperShadow, PAL.brass, 0.12));
  // the manifold: brass pipes along the wall and up into the ceiling
  const brass = N(PAL.brass, 0.35);
  for (const x of [70, 96, 122, 248, 274, 300, 440]) {
    r.rect(x, 0, 10, 180, brass);
    r.rect(x + 1, 0, 1, 180, N(mix(PAL.brass, PAL.white, 0.3), 0.35));
  }
  r.rect(60, 90, 380, 12, brass);
  r.rect(60, 90, 380, 1, N(mix(PAL.brass, PAL.white, 0.3), 0.35));
  // the diverter dials (tube.diverter [318, 102, 114, 72])
  r.rect(320, 104, 110, 68, N(PAL.steelDark, 0.3));
  bevelEdges(r, 320, 104, 110, 68, N(PAL.steel, 0.3), N(PAL.black, 0.2));
  for (const cx of [350, 400]) {
    r.circle(cx, 138, 20, N(PAL.brass, 0.25));
    r.circle(cx, 138, 16, N(PAL.cream, 0.4));
    r.line(cx, 138, cx, 124, N(PAL.ink, 0.2));
  }
  // the outlet hatch (tube.send [330, 184, 84, 42])
  r.rect(334, 186, 76, 38, N(PAL.brass, 0.4));
  r.rect(340, 192, 64, 26, N(PAL.soot, 0.2));
  r.ellipse(372, 205, 18, 8, N(PAL.black, 0.1));
  // the routing chart (tube.chart [448, 54, 114, 96])
  r.rect(450, 56, 110, 92, N(PAL.woodDark, 0.4));
  r.rect(454, 60, 102, 84, N(PAL.paperLight, 0.45));
  for (let y = 66; y < 140; y += 8) r.rect(460, y, 70 + ((y * 7) % 20), 1, N(PAL.ink, 0.45));
  r.rect(458, 132, 90, 3, N(PAL.paperShadow, 0.4)); // the scraped line
  // Mrs Wendle's desk (tube.book [128, 186, 80, 22]; tube.tin [218, 190, 32, 16])
  r.rect(110, 204, 170, 10, N(PAL.wood, 0.45));
  r.rect(110, 204, 170, 2, N(PAL.woodLight, 0.4));
  r.rect(116, 214, 8, 50, N(PAL.woodDark, 0.45));
  r.rect(266, 214, 8, 50, N(PAL.woodDark, 0.45));
  r.rect(132, 190, 72, 14, N(PAL.stampBlue, 0.45)); // the book
  r.rect(166, 190, 2, 14, N(PAL.paperLight, 0.4));
  r.rect(220, 194, 28, 10, N(PAL.stampRed, 0.35)); // the tin
  r.rect(220, 194, 28, 2, N(PAL.gold, 0.35));
  // the sorting rack (hide [556, 150, 74, 150])
  r.rect(560, 150, 70, 150, N(PAL.wood, 0.45));
  for (let y = 156; y < 296; y += 14) for (let x = 564; x < 626; x += 16) r.rect(x, y, 13, 11, N(PAL.woodDark, 0.4));
  door(r, 0, 124, 44, 156);
  skirting(r, 240);
  nightFloor(r, rng, 248);
  dressTube(r, rng); // Round 15
  vignette(r, 160);
  return r;
}

export function paintNightLanding(w: number, h: number, rng: Rng): Raster {
  const r = new Raster(w, h);
  nightWall(r, rng, 0, 300);
  // the gas jet turned low between the doors
  r.rect(316, 60, 8, 12, N(PAL.brass, 0.3));
  r.circle(320, 56, 3, 0x6a8ad8);
  glow(r, 320, 60, 160, 120, 0x4a6ab8, 40);
  // Oske's door (door to oske [96, 116, 98, 204]; the plate landing.plate [122, 146, 46, 16])
  door(r, 100, 120, 90, 180, mix(PAL.woodDark, PAL.brickDark, 0.3));
  r.rect(124, 148, 42, 12, N(PAL.brass, 0.15));
  r.rect(126, 150, 38, 8, N(mix(PAL.brass, PAL.white, 0.2), 0.2));
  // the Map Room door
  door(r, 450, 120, 90, 180, mix(PAL.woodDark, PAL.cold, 0.25), true);
  // the stairwell going down (door to hall [266, 150, 108, 180])
  r.rect(266, 150, 108, 150, N(PAL.soot, 0.3));
  for (let s = 0; s < 8; s++) r.rect(266 + s * 6, 290 - s * 16, 108 - s * 12, 6, N(PAL.woodLight, 0.5));
  r.line(266, 150, 374, 150, N(PAL.brass, 0.4));
  skirting(r, 300);
  nightFloor(r, rng, 308);
  dressLanding(r, rng); // Round 15
  vignette(r, 150);
  return r;
}

export function paintNightOske(w: number, h: number, rng: Rng): Raster {
  const r = new Raster(w, h);
  nightWall(r, rng, 0, 250, mix(PAL.green, PAL.woodDark, 0.35));
  // the window with the long curtain (hide [500, 60, 92, 200])
  moonWindow(r, 486, 50, 110, 170, 250);
  r.poly([[500, 46], [592, 46], [586, 262], [508, 262]], N(PAL.stampRed, 0.55));
  for (let x = 510; x < 586; x += 9) r.rect(x, 50, 2, 210, N(mix(PAL.stampRed, PAL.black, 0.4), 0.55));
  // the bookcase (oske.shelf [48, 58, 86, 206])
  r.rect(48, 58, 86, 206, N(PAL.woodDark, 0.4));
  for (let y = 70; y < 260; y += 38) {
    r.rect(52, y + 30, 78, 4, N(PAL.wood, 0.4));
    for (let x = 54; x < 126; x += 6 + ((x * 3) % 5)) r.rect(x, y + 6 + ((x * 7) % 8), 5, 24 - ((x * 7) % 8), N(mix(PAL.greenDark, PAL.stampRed, (x % 3) / 3), 0.45));
  }
  // the desk (calendar [232, 182, 46, 20]; photo [376, 164, 40, 34]; drawer [286, 218, 78, 26])
  r.rect(210, 200, 240, 12, N(PAL.wood, 0.4));
  r.rect(210, 200, 240, 2, N(PAL.woodLight, 0.35));
  r.rect(216, 212, 60, 60, N(PAL.woodDark, 0.4));
  r.rect(384, 212, 60, 60, N(PAL.woodDark, 0.4));
  r.rect(286, 216, 78, 26, N(PAL.wood, 0.4));
  bevelEdges(r, 286, 216, 78, 26, N(PAL.woodLight, 0.35), N(PAL.black, 0.2));
  r.rect(316, 222, 18, 12, N(PAL.brass, 0.25)); // the letter rings
  for (let k = 0; k < 5; k++) r.rect(317 + k * 3.4, 224, 2, 8, N(PAL.black, 0.2));
  r.rect(236, 186, 38, 14, N(PAL.paperLight, 0.4)); // calendar
  r.rect(236, 186, 38, 3, N(PAL.stampRed, 0.4));
  r.rect(380, 166, 32, 32, N(PAL.steel, 0.2)); // silver frame
  r.rect(384, 170, 24, 24, N(PAL.sepia, 0.3));
  person(r, 396, 192, 18, N(PAL.sepiaDark, 0.3), { dress: true, child: true });
  r.rect(300, 192, 40, 8, N(PAL.paper, 0.4)); // papers
  r.ellipse(440, 196, 6, 3, N(PAL.paperLight, 0.4)); // his cup
  contactShadow(r, 210, 212, 240, 60);
  // the coat stand with the grey scarf
  r.rect(160, 70, 4, 190, N(PAL.woodDark, 0.35));
  r.poly([[150, 84], [174, 84], [178, 150], [146, 150]], N(PAL.steelDark, 0.45));
  door(r, 0, 124, 44, 156);
  skirting(r, 250);
  nightFloor(r, rng, 258);
  // a red carpet, worn
  r.rect(180, 276, 300, 60, N(mix(PAL.stampRed, PAL.wood, 0.4), 0.55));
  r.outline(184, 280, 292, 52, N(PAL.gold, 0.6));
  dressOske(r, rng); // Round 15
  vignette(r, 160);
  return r;
}

export function paintNightMaps(w: number, h: number, rng: Rng): Raster {
  const r = new Raster(w, h);
  nightWall(r, rng, 0, 250, mix(PAL.paperShadow, PAL.cold, 0.3));
  // Revision 11, framed (maps.wall [176, 36, 248, 112])
  r.rect(176, 36, 248, 112, N(PAL.woodDark, 0.4));
  r.rect(182, 42, 236, 100, N(PAL.paperLight, 0.45));
  r.poly([[200, 142], [230, 100], [300, 110], [360, 92], [410, 142]], N(PAL.green, 0.45));
  r.rect(182, 42, 236, 40, N(PAL.paperLight, 0.4)); // the white above the Rise
  r.line(300, 110, 320, 84, N(PAL.ink, 0.4));
  r.line(330, 102, 350, 82, N(PAL.ink, 0.4));
  // the plan chest (maps.chest [164, 198, 252, 36]; drawer 7 maps.drawer7 [246, 236, 88, 14])
  r.rect(160, 196, 260, 90, N(PAL.wood, 0.4));
  bevelEdges(r, 160, 196, 260, 90, N(PAL.woodLight, 0.35), N(PAL.black, 0.2));
  for (let i = 0; i < 6; i++) {
    const dy = 200 + i * 14;
    for (let c = 0; c < 2; c++) {
      const dx = 166 + c * 124;
      r.rect(dx, dy, 120, 12, N(PAL.woodLight, 0.45));
      bevelEdges(r, dx, dy, 120, 12, N(PAL.woodLight, 0.35), N(PAL.black, 0.25));
      r.rect(dx + 52, dy + 5, 16, 2, N(PAL.brass, 0.3));
    }
  }
  r.rect(248, 238, 84, 10, N(PAL.paperLight, 0.5)); // drawer 7, an inch open
  // the light table (maps.table [478, 168, 124, 62]; hide behind it [520, 150, 104, 150])
  r.rect(480, 170, 120, 14, N(mix(PAL.paperLight, PAL.cold, 0.3), 0.4));
  r.rect(486, 184, 6, 100, N(PAL.woodDark, 0.4));
  r.rect(588, 184, 6, 100, N(PAL.woodDark, 0.4));
  r.circle(520, 175, 1.5, PAL.stampRed);
  r.circle(548, 176, 1.5, PAL.stampRed);
  for (let i = 0; i < 6; i++) r.rect(530 + i * 12, 200 + (i % 2) * 6, 8, 80, N(PAL.paperShadow, 0.45)); // rolled maps
  moonWindow(r, 60, 50, 80, 120, 250);
  door(r, 0, 124, 44, 156);
  skirting(r, 250);
  nightFloor(r, rng, 258);
  dressMaps(r, rng); // Round 15
  vignette(r, 160);
  return r;
}

export function paintNightCellar(w: number, h: number, rng: Rng): Raster {
  const r = new Raster(w, h);
  bricks(r, 0, 0, w, 300, rng, { base: N(PAL.brickDark, 0.45), dark: N(PAL.sootDark, 0.3), light: N(PAL.brick, 0.5), mortar: N(PAL.sootDark, 0.2) });
  r.vgrad(0, 0, w, 60, PAL.black, N(PAL.brickDark, 0.45), 5);
  // the Archive door, Brannock's light under it (door to archive [58, 126, 104, 194]; cellar.archive [76, 140, 64, 16])
  door(r, 62, 130, 96, 170, mix(PAL.woodDark, PAL.soot, 0.3));
  r.rect(78, 142, 60, 12, N(PAL.paperLight, 0.35));
  r.rect(62, 298, 96, 3, PAL.lamp, 180);
  glow(r, 110, 304, 70, 10, PAL.lamp, 70);
  // the coal recess under the stairs (hide [176, 196, 80, 120])
  r.rect(178, 198, 76, 102, N(PAL.sootDark, 0.1));
  for (let i = 0; i < 10; i++) r.circle(190 + i * 6, 292 - (i % 3) * 4, 5, N(PAL.soot, 0.15));
  // the stairs up (door to hall [274, 116, 92, 204])
  // (Round 18: treads with a lit nosing, dark risers under them, a stringer each side and an iron handrail.)
  r.poly([[274, 304], [282, 304], [302, 122], [296, 122]], N(PAL.stoneDark, 0.35));
  r.poly([[362, 304], [370, 304], [352, 122], [346, 122]], N(PAL.stoneDark, 0.35));
  for (let s = 0; s < 10; s++) {
    const x = 278 + s * 2,
      y = 300 - s * 18,
      w2 = 84 - s * 4;
    r.rect(x, y + 7, w2, 11, N(mix(PAL.stoneDark, PAL.black, 0.3), 0.4)); // the riser
    r.rect(x, y, w2, 7, N(PAL.stone, 0.45)); // the tread
    r.rect(x, y, w2, 1, N(mix(PAL.stone, 0xffffff, 0.3), 0.4)); // its worn nosing
    r.rect(x + w2 / 2 - 10, y + 2, 20, 2, N(mix(PAL.stone, PAL.black, 0.15), 0.4)); // worn in the middle
  }
  for (let s = 0; s < 9; s++) r.rect(372 - s * 2, 268 - s * 18, 2, 24, N(PAL.steelDark, 0.3)); // balusters
  r.poly([[372, 262], [376, 262], [356, 104], [352, 104]], N(PAL.steel, 0.35)); // the rail
  // the strongroom door: steel, studded, four bell dials (door to strong [436, 126, 126, 194]; cellar.bells [462, 164, 72, 28])
  r.rect(440, 130, 118, 170, N(PAL.steelDark, 0.3));
  bevelEdges(r, 440, 130, 118, 170, N(PAL.steel, 0.3), N(PAL.black, 0.2));
  for (let y = 140; y < 296; y += 16) for (const x of [446, 552]) r.circle(x, y, 2, N(PAL.steel, 0.25));
  r.rect(462, 166, 72, 24, N(PAL.soot, 0.2));
  for (let k = 0; k < 4; k++) {
    const bx = 471 + k * 17;
    r.poly([[bx - 5, 184], [bx + 5, 184], [bx + 3, 172], [bx - 3, 172]], N(PAL.brass, 0.2));
    r.circle(bx, 186, 1.5, N(PAL.brass, 0.2));
  }
  r.rect(490, 220, 20, 40, N(PAL.steel, 0.3)); // the wheel's spindle
  r.ring(500, 240, 18, N(PAL.steel, 0.3), 2);
  // a single bulb, off; the pipes
  r.rect(0, 20, w, 4, N(PAL.steelDark, 0.3));
  r.rect(0, 30, w, 3, N(PAL.brass, 0.5));
  r.rect(0, 300, w, 60, N(PAL.stoneDark, 0.45));
  for (let x = 0; x < w; x += 40) r.rect(x, 300, 1, 60, N(PAL.sootDark, 0.3));
  dressCellar(r, rng); // Round 15
  vignette(r, 170);
  return r;
}

export function paintNightStrong(w: number, h: number, rng: Rng): Raster {
  const r = new Raster(w, h);
  r.fill(N(PAL.steelDark, 0.45));
  for (let y = 0; y < 270; y += 30) r.rect(0, y, w, 1, N(PAL.black, 0.3));
  for (let x = 0; x < w; x += 60) r.rect(x, 0, 1, 270, N(PAL.black, 0.3));
  // the seal presses under dust sheets (strong.presses [60, 70, 180, 150])
  // (Round 18: draped cloth — folds falling from the press's shoulders, a lever poking up under it, a hem that
  // pools on the floor, the sheet's own shadow — not three flat cut-outs.)
  for (let i = 0; i < 3; i++) {
    const px = 64 + i * 58;
    const cloth = i === 2 ? PAL.paperLight : PAL.paperShadow;
    r.ellipse(px + 26, 216, 34, 6, N(PAL.black, 0.25)); // its shadow on the floor
    r.poly([[px - 4, 216], [px + 56, 216], [px + 47, 112], [px + 5, 112]], N(cloth, 0.45));
    r.ellipse(px + 26, 110, 22, 8, N(cloth, 0.45));
    // the lever under the sheet
    r.poly([[px + 30, 104], [px + 40, 84], [px + 44, 86], [px + 36, 106]], N(cloth, 0.4));
    // folds: shadowed valleys from the shoulders down, lit ridges beside them
    for (let f = 0; f < 5; f++) {
      const top = px + 9 + f * 8,
        bot = px + 1 + f * 13;
      r.poly([[top, 116], [top + 2, 116], [bot + 4, 214], [bot, 214]], N(mix(cloth, PAL.black, 0.35), 0.4));
      r.poly([[top + 3, 118], [top + 4, 118], [bot + 7, 212], [bot + 5, 212]], N(mix(cloth, 0xffffff, 0.25), 0.4));
    }
    // the hem, pooled and scalloped on the floor
    for (let k = 0; k < 6; k++) r.ellipse(px + 2 + k * 10, 215, 6, 3, N(mix(cloth, PAL.black, 0.15), 0.4));
    // dust along the top
    r.ellipse(px + 24, 106, 14, 3, N(mix(cloth, 0xffffff, 0.35), 0.35));
  }
  // shelves of dies, numbered
  r.rect(300, 60, 300, 120, N(PAL.steel, 0.5));
  for (let y = 70; y < 180; y += 26) {
    r.rect(304, y + 18, 292, 3, N(PAL.steel, 0.3));
    for (let x = 310; x < 590; x += 18) r.rect(x, y + 4, 10, 14, N(mix(PAL.woodDark, PAL.brass, (x % 4) / 6), 0.35));
  }
  // the table and the case (strong.case [266, 196, 108, 36])
  r.rect(240, 226, 160, 10, N(PAL.wood, 0.4));
  r.rect(248, 236, 8, 50, N(PAL.woodDark, 0.4));
  r.rect(384, 236, 8, 50, N(PAL.woodDark, 0.4));
  r.rect(270, 198, 100, 28, N(PAL.woodDark, 0.25));
  bevelEdges(r, 270, 198, 100, 28, N(PAL.woodLight, 0.3), N(PAL.black, 0.2));
  r.rect(274, 202, 92, 6, N(PAL.verdigris, 0.35));
  r.rect(314, 212, 12, 8, N(PAL.brass, 0.2));
  door(r, 0, 124, 44, 156, PAL.steelDark);
  r.rect(0, 286, w, 74, N(PAL.stoneDark, 0.45));
  // a torch-pool of cold light from the open door
  glow(r, 60, 300, 180, 40, MOON, 40);
  void rng;
  dressStrong(r, rng); // Round 15
  vignette(r, 170);
  return r;
}
