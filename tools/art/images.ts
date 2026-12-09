/**
 * Placeholder image generators keyed by manifest key. Each draws at exactly (w, h).
 * Style: restrained Ostrel sepia/soot; Upper Ostrel in saturated greens and golds.
 */
import { Raster, tintTo } from './raster';
import { Rng } from '../../src/sim/rng/rng';
import { PAL, mix } from '../../src/ui/palette';
import { bricks, planks, terraces, smoke, person, tree, headstoneShape, paper, heron, vignette } from './paint';
import {
  PORTRAIT_W,
  PORTRAIT_H,
  PORTRAIT_LAYERS,
  PORTRAIT_COUNTS,
  PORTRAIT_SHEET_COLS,
  PORTRAIT_TOTAL_FRAMES,
  type PortraitSpec,
  type PortraitLayer,
} from '../../src/ui/portraitLayout';

export type ImageGen = (w: number, h: number, rng: Rng) => Raster;

// ---------------------------------------------------------------------------
// Shared scenery
// ---------------------------------------------------------------------------

function ostrelSkyline(r: Raster, rng: Rng, o: { sky: [number, number]; rise: number; wall: number; roof: number; lit: number; window: number; baseY: number; riseLights?: boolean }) {
  r.vgrad(0, 0, r.w, o.baseY, o.sky[0], o.sky[1], 8);
  // the Rise: a long ridge
  const ridge: [number, number][] = [[0, o.baseY]];
  for (let x = 0; x <= r.w; x += 20) ridge.push([x, o.baseY - 70 - Math.sin(x / 140) * 14 - Math.sin(x / 37) * 3]);
  ridge.push([r.w, o.baseY]);
  r.poly(ridge, o.rise);
  if (o.riseLights) {
    for (let i = 0; i < 7; i++) {
      const x = 380 + i * 22 + rng.int(-4, 4);
      const y = o.baseY - 78 - Math.sin(x / 140) * 14;
      r.set(x, y, PAL.lamp);
      r.set(x, y - 1, PAL.lamp, 120);
    }
  }
  terraces(r, o.baseY + 40, rng, { wall: o.wall, roof: o.roof, window: o.window, lit: o.lit, chimney: o.roof }, { minH: 70, maxH: 120 });
  for (let i = 0; i < 6; i++) smoke(r, rng.int(20, r.w - 20), o.baseY - 50 + rng.int(0, 30), rng, mix(o.sky[1], PAL.white, 0.15), 60);
}

function roomWindow(r: Raster, x: number, y: number, w: number, h: number, outside: [number, number], frame: number) {
  r.vgrad(x, y, w, h, outside[0], outside[1], 6);
  r.outline(x - 2, y - 2, w + 4, h + 4, frame);
  r.outline(x - 1, y - 1, w + 2, h + 2, frame);
  r.rect(x + Math.floor(w / 2) - 1, y, 2, h, frame);
  r.rect(x, y + Math.floor(h / 2) - 1, w, 2, frame);
  r.rect(x - 4, y + h + 2, w + 8, 3, frame); // sill
}

// ---------------------------------------------------------------------------
// Backgrounds
// ---------------------------------------------------------------------------

const bgTitle: ImageGen = (w, h, rng) => {
  const r = new Raster(w, h);
  ostrelSkyline(r, rng, {
    sky: [PAL.nightBlue, mix(PAL.soot, PAL.lampDim, 0.25)],
    rise: mix(PAL.night, PAL.soot, 0.5),
    wall: mix(PAL.sootDark, PAL.brickDark, 0.3),
    roof: PAL.sootDark,
    lit: PAL.lampDim,
    window: mix(PAL.sootDark, PAL.nightBlue, 0.5),
    baseY: 250,
    riseLights: true,
  });
  // canal band
  r.vgrad(0, 290, w, 70, mix(PAL.nightBlue, PAL.soot, 0.4), PAL.night, 6);
  for (let i = 0; i < 60; i++) r.rect(rng.int(0, w), rng.int(295, 355), rng.int(4, 18), 1, PAL.lampDim, rng.int(30, 90));
  vignette(r, 170);
  return r;
};

const bgPortraitTable: ImageGen = (w, h, rng) => {
  const r = new Raster(w, h);
  planks(r, 0, 0, w, h, rng, { base: mix(PAL.woodLight, PAL.sepiaLight, 0.3), dark: PAL.wood, light: PAL.sepiaLight }, 22);
  // lace runner under the frame
  r.rect(20, 270, 336, 70, PAL.cream, 90);
  for (let x = 20; x < 356; x += 6) r.circle(x + 3, 340, 3, PAL.cream, 90);
  // vase with daisies (warm)
  r.rect(420, 40, 26, 40, mix(PAL.sepia, PAL.ink, 0.2));
  r.ellipse(433, 40, 13, 4, mix(PAL.sepia, PAL.ink, 0.3));
  for (let i = 0; i < 9; i++) {
    const fx = 420 + rng.int(-14, 40),
      fy = 10 + rng.int(-6, 22);
    r.line(433, 40, fx, fy, PAL.green);
    r.circle(fx, fy, 3, PAL.sepiaHighlight);
    r.set(fx, fy, PAL.gold);
  }
  // warm light wash from top-left
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const d = Math.hypot(x - 100, y - 40) / 700;
    if (d < 1) r.set(x, y, PAL.sepiaHighlight, Math.floor((1 - d) * 50));
  }
  vignette(r, 110);
  return r;
};

const imgPortraitPhoto: ImageGen = (w, h, rng) => {
  const r = new Raster(w, h);
  const horizon = Math.floor(h * 0.52);
  r.vgrad(0, 0, w, horizon, PAL.sky, PAL.skyLight, 6);
  r.circle(w * 0.82, h * 0.18, 14, 0xfff4d0);
  for (let i = 0; i < 4; i++) {
    const cx = rng.int(20, w - 40),
      cy = rng.int(10, 50);
    for (let k = 0; k < 5; k++) r.ellipse(cx + k * 9, cy + rng.int(-2, 2), 10, 5, 0xffffff, 200);
  }
  // distant hills and meadow
  r.poly([[0, horizon], [0, horizon - 20], [80, horizon - 34], [170, horizon - 18], [260, horizon - 30], [w, horizon - 12], [w, horizon]], PAL.grassDark);
  r.vgrad(0, horizon, w, h - horizon, PAL.grass, mix(PAL.grass, PAL.quince, 0.4), 6);
  for (let i = 0; i < 260; i++) r.set(rng.int(0, w), rng.int(horizon + 4, h), rng.chance(0.5) ? PAL.quince : 0xffffff);
  tree(r, w * 0.12, horizon + 30, 90, PAL.woodDark, PAL.grassDark, rng);
  // picnic blanket
  r.poly([[w * 0.25, h - 18], [w * 0.75, h - 18], [w * 0.7, h - 40], [w * 0.3, h - 40]], 0xe8d8b0);
  for (let x = w * 0.3; x < w * 0.72; x += 8) r.line(x, h - 40, x - 4, h - 18, PAL.stampRed, 120);
  // sepia grade, as an old photograph
  r.map((c) => tintTo(c, PAL.sepiaDark, PAL.sepiaHighlight));
  r.speckle(0, 0, w, h, PAL.sepiaHighlight, 0.004, rng, 160);
  vignette(r, 110);
  return r;
};

const imgPhotoFrame: ImageGen = (w, h, rng) => {
  const r = new Raster(w, h);
  const b = 12;
  r.rect(0, 0, w, h, PAL.woodDark);
  r.rect(2, 2, w - 4, h - 4, PAL.wood);
  r.rect(4, 4, w - 8, h - 8, PAL.brass);
  r.rect(6, 6, w - 12, h - 12, PAL.woodLight);
  r.rect(b - 2, b - 2, w - b * 2 + 4, h - b * 2 + 4, PAL.brass);
  r.rect(b, b, w - b * 2, h - b * 2, 0, 0);
  // clear centre (transparent)
  for (let y = b; y < h - b; y++) for (let x = b; x < w - b; x++) {
    const i = (y * w + x) * 4;
    r.data[i + 3] = 0;
  }
  // carved corners
  for (const [cx, cy] of [[6, 6], [w - 7, 6], [6, h - 7], [w - 7, h - 7]] as [number, number][]) r.circle(cx, cy, 4, PAL.brass);
  r.speckle(0, 0, w, 6, PAL.woodDark, 0.1, rng);
  return r;
};

/** Sheet: man, woman, tall child, mid child, small child (48×96 frames), sepia. */
const figFamily: ImageGen = (w, h) => {
  const r = new Raster(w, h);
  const fw = 48;
  const ink = PAL.sepiaDark;
  person(r, fw * 0 + 24, 95, 86, ink, { hat: true, coatColor: mix(PAL.sepiaDark, PAL.sepia, 0.3) });
  person(r, fw * 1 + 24, 95, 78, ink, { dress: true, coatColor: mix(PAL.sepia, PAL.sepiaDark, 0.2) });
  person(r, fw * 2 + 24, 95, 56, ink, { child: true, coatColor: mix(PAL.sepia, PAL.sepiaDark, 0.4) });
  person(r, fw * 3 + 24, 95, 46, ink, { child: true, dress: true, coatColor: mix(PAL.sepia, PAL.sepiaDark, 0.1) });
  person(r, fw * 4 + 24, 95, 34, ink, { child: true, coatColor: mix(PAL.sepia, PAL.sepiaDark, 0.3) });
  return r;
};

const bgCemetery: ImageGen = (w, h, rng) => {
  const r = new Raster(w, h);
  r.vgrad(0, 0, w, 200, PAL.coldDark, PAL.coldLight, 8);
  // the Rise in fog
  r.poly([[0, 170], [120, 120], [300, 110], [480, 118], [640, 130], [640, 200], [0, 200]], mix(PAL.cold, PAL.coldLight, 0.4));
  // cemetery wall
  r.rect(0, 175, w, 20, PAL.stoneDark);
  for (let x = 0; x < w; x += 14) r.rect(x, 173, 12, 3, PAL.stone);
  // ground
  r.vgrad(0, 195, w, h - 195, mix(PAL.greenDark, PAL.cold, 0.5), mix(PAL.greenDark, PAL.coldDark, 0.6), 6);
  // rows of headstones receding
  for (let row = 0; row < 4; row++) {
    const y = 200 + row * 18;
    const s = 0.5 + row * 0.22;
    for (let x = rng.int(-10, 20); x < w; x += Math.floor(40 * s) + rng.int(0, 20)) {
      if (row >= 2 && x > 220 && x < 420) continue; // keep the centre clear
      const hw = Math.floor(12 * s),
        hh = Math.floor(22 * s);
      headstoneShape(r, x, y - hh, hw, hh, { base: mix(PAL.stoneDark, PAL.stone, 0.4 + row * 0.1), dark: PAL.coldDark, light: PAL.stoneLight });
    }
  }
  tree(r, 560, 250, 150, PAL.coldDark, null, rng);
  // puddles
  for (let i = 0; i < 6; i++) r.ellipse(rng.int(0, w), rng.int(300, 355), rng.int(10, 30), 2, PAL.coldLight, 120);
  // rain haze
  for (let i = 0; i < 900; i++) {
    const x = rng.int(0, w),
      y = rng.int(0, h);
    r.line(x, y, x - 1, y + 5, PAL.rain, 60);
  }
  vignette(r, 150);
  return r;
};

const imgHeadstone: ImageGen = (w, h, rng) => {
  const r = new Raster(w, h);
  // base plinth
  r.rect(4, h - 18, w - 8, 18, PAL.stoneDark);
  r.rect(4, h - 18, w - 8, 2, PAL.stone);
  headstoneShape(r, 14, 0, w - 28, h - 16, { base: PAL.stone, dark: PAL.stoneDark, light: PAL.stoneLight });
  r.speckle(14, 10, w - 28, h - 30, PAL.stoneDark, 0.025, rng, 70);
  r.speckle(14, 10, w - 28, h - 30, PAL.stoneLight, 0.02, rng, 70);
  // carved border line
  const inset = 8;
  const rad = Math.floor((w - 28) / 2) - inset;
  r.ring(w / 2, rad + inset, rad, PAL.stoneDark, 1);
  r.rect(14 + inset, rad + inset, 1, h - 16 - rad - inset * 2, PAL.stoneDark);
  r.rect(w - 15 - inset, rad + inset, 1, h - 16 - rad - inset * 2, PAL.stoneDark);
  r.rect(14 + inset, h - 16 - inset, w - 28 - inset * 2, 1, PAL.stoneDark);
  // clear the upper half of the ring interior so text sits on stone
  // moss at the base
  for (let i = 0; i < 80; i++) r.set(rng.int(14, w - 14), h - 18 - rng.int(0, 8), mix(PAL.greenDark, PAL.cold, 0.3));
  // rain streaks
  for (let i = 0; i < 18; i++) {
    const x = rng.int(18, w - 18);
    r.rect(x, rng.int(10, 40), 1, rng.int(10, 60), PAL.stoneDark, 50);
  }
  return r;
};

const figMourner: ImageGen = (w, h) => {
  const r = new Raster(w, h);
  // from behind: long coat, hat, holding flowers at his side
  person(r, w / 2, h - 1, h - 4, PAL.sootDark, { hat: true, coatColor: mix(PAL.sootDark, PAL.coldDark, 0.3) });
  // flowers
  r.line(w / 2 + 8, h * 0.55, w / 2 + 14, h * 0.42, PAL.greenDark);
  r.line(w / 2 + 8, h * 0.55, w / 2 + 11, h * 0.4, PAL.greenDark);
  for (const [fx, fy] of [[w / 2 + 14, h * 0.4], [w / 2 + 11, h * 0.38], [w / 2 + 16, h * 0.44]] as [number, number][]) {
    r.circle(fx, fy, 2, mix(PAL.gold, PAL.cold, 0.35));
  }
  return r;
};

function flat(w: number, h: number, rng: Rng, night: boolean): Raster {
  const r = new Raster(w, h);
  const wall = night ? mix(PAL.green, PAL.night, 0.6) : mix(PAL.green, PAL.paperShadow, 0.35);
  const wallDark = mix(wall, PAL.black, 0.25);
  r.rect(0, 0, w, 250, wall);
  // wallpaper stripes
  for (let x = 0; x < w; x += 12) r.rect(x, 0, 1, 250, wallDark);
  // floor
  planks(r, 0, 250, w, 110, rng, night ? { base: mix(PAL.wood, PAL.night, 0.5), dark: PAL.woodDark, light: mix(PAL.woodLight, PAL.night, 0.4) } : undefined, 14);
  r.rect(0, 246, w, 4, PAL.woodDark);
  // window: the sky, and the roofs across Coalgate (rain is the scene's own, only on wet days)
  const sky: [number, number] = night ? [PAL.night, PAL.nightBlue] : [PAL.coldLight, mix(PAL.paperShadow, PAL.coldLight, 0.4)];
  r.vgrad(60, 50, 110, 120, sky[0], sky[1], 6);
  if (night) for (let i = 0; i < 6; i++) r.set(rng.int(70, 160), rng.int(56, 96), PAL.lampDim);
  else {
    // a smudge of cloud
    r.ellipse(92, 72, 18, 5, mix(PAL.paperLight, PAL.coldLight, 0.4), 150);
    r.ellipse(140, 84, 14, 4, mix(PAL.paperLight, PAL.coldLight, 0.5), 120);
  }
  const roofFar = night ? mix(PAL.night, PAL.sootDark, 0.4) : mix(PAL.coldDark, PAL.coldLight, 0.45);
  const roofNear = night ? PAL.sootDark : mix(PAL.coldDark, PAL.soot, 0.35);
  // far roofs, then near ones with chimney stacks
  for (let x = 60; x < 170; x += 22) r.poly([[x, 140], [x + 11, 128 + (x % 3) * 2], [x + 22, 140]], roofFar);
  r.rect(60, 140, 110, 30, roofFar);
  r.rect(60, 150, 110, 20, roofNear);
  for (const cx of [72, 104, 146]) {
    r.rect(cx, 141, 6, 10, roofNear);
    r.rect(cx - 1, 140, 8, 2, mix(roofNear, PAL.black, 0.2));
  }
  for (const [wx, wy] of [[80, 156], [118, 158], [154, 155]] as [number, number][]) r.rect(wx, wy, 4, 4, night ? PAL.lampDim : mix(roofNear, PAL.coldLight, 0.3));
  r.outline(58, 48, 114, 124, PAL.woodDark);
  r.outline(59, 49, 112, 122, PAL.woodDark);
  r.rect(60 + 55 - 1, 50, 2, 120, PAL.woodDark);
  r.rect(60, 50 + 60 - 1, 110, 2, PAL.woodDark);
  r.rect(56, 172, 118, 3, PAL.woodDark); // sill
  // curtain
  r.rect(48, 44, 16, 140, night ? mix(PAL.stampRed, PAL.night, 0.6) : mix(PAL.stampRed, PAL.paper, 0.3));
  r.rect(166, 44, 16, 140, night ? mix(PAL.stampRed, PAL.night, 0.6) : mix(PAL.stampRed, PAL.paper, 0.3));
  // stove (left back)
  r.rect(200, 170, 50, 76, PAL.sootDark);
  r.rect(206, 190, 38, 24, night ? mix(PAL.sootDark, PAL.lamp, 0.3) : PAL.soot);
  r.rect(218, 60, 14, 110, PAL.sootDark);
  // table + chair (centre)
  r.rect(290, 190, 170, 8, PAL.woodDark);
  r.rect(296, 198, 6, 60, PAL.woodDark);
  r.rect(448, 198, 6, 60, PAL.woodDark);
  r.rect(470, 170, 6, 90, PAL.woodDark);
  r.rect(470, 200, 34, 6, PAL.woodDark);
  r.rect(498, 200, 6, 60, PAL.woodDark);
  // letter box on table
  r.rect(390, 176, 40, 14, mix(PAL.wood, PAL.brass, 0.3));
  r.rect(390, 176, 40, 2, PAL.brass);
  // radio on shelf
  r.rect(520, 100, 90, 4, PAL.woodDark);
  r.rect(530, 70, 60, 30, PAL.wood);
  r.circle(545, 85, 8, PAL.paperShadow);
  r.rect(560, 76, 24, 18, night ? PAL.lampDim : PAL.paperDark);
  // door with letter mat
  r.rect(560, 120, 70, 126, PAL.woodDark);
  r.rect(566, 126, 58, 114, PAL.wood);
  r.circle(572, 186, 2, PAL.brass);
  r.rect(560, 252, 70, 10, mix(PAL.stampRed, PAL.soot, 0.5));
  // the foot of his bed (left foreground): an iron frame, a patched quilt, a blanket over the rail
  const dim = (c: number) => (night ? mix(c, PAL.night, 0.55) : c);
  const quiltA = dim(mix(PAL.inkBlue, PAL.paperShadow, 0.55));
  const quiltB = dim(mix(PAL.stampRed, PAL.paperShadow, 0.6));
  const quiltC = dim(mix(PAL.paper, PAL.paperShadow, 0.3));
  r.rect(0, 284, 136, 76, quiltC);
  for (let qy = 0; qy < 4; qy++)
    for (let qx = 0; qx < 6; qx++) {
      const c = (qx + qy) % 3 === 0 ? quiltA : (qx + qy) % 3 === 1 ? quiltB : quiltC;
      r.rect(qx * 23, 290 + qy * 18, 22, 17, c);
      r.rect(qx * 23, 290 + qy * 18 + 16, 22, 1, dim(mix(c, PAL.black, 0.25)));
    }
  // the turned-down hem, and the quilt's soft shadow toward the frame
  r.rect(0, 282, 136, 8, dim(PAL.paperLight));
  r.rect(0, 289, 136, 1, dim(PAL.paperShadow));
  r.rect(126, 284, 10, 76, dim(mix(quiltC, PAL.black, 0.3)), 140);
  // iron footboard: two posts and rails
  const iron = dim(mix(PAL.sootDark, PAL.steel, 0.3));
  const ironLight = dim(PAL.steel);
  r.rect(136, 262, 5, 98, iron);
  r.rect(137, 262, 1, 98, ironLight);
  r.circle(138, 260, 4, iron);
  r.set(137, 258, ironLight);
  r.rect(0, 270, 138, 3, iron);
  r.rect(0, 270, 138, 1, ironLight);
  for (let bx = 12; bx < 132; bx += 16) r.rect(bx, 273, 2, 10, iron);
  // a grey army blanket folded over the rail
  const wool = dim(mix(PAL.soot, PAL.paperShadow, 0.45));
  r.rect(96, 266, 34, 34, wool);
  r.rect(96, 272, 34, 2, dim(mix(PAL.stampRed, wool, 0.5)));
  r.rect(96, 292, 34, 2, dim(mix(PAL.stampRed, wool, 0.5)));
  r.rect(96, 299, 34, 2, dim(mix(wool, PAL.black, 0.3)));
  // lamp on table
  r.rect(320, 160, 4, 30, PAL.brass);
  r.poly([[308, 160], [336, 160], [330, 146], [314, 146]], night ? PAL.lamp : PAL.lampDim);
  if (night) {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const d = Math.hypot(x - 322, y - 170) / 260;
      if (d < 1) r.set(x, y, PAL.lamp, Math.floor((1 - d) * (1 - d) * 90));
      else r.set(x, y, PAL.night, 70);
    }
  }
  vignette(r, night ? 180 : 110);
  return r;
}

const bgHomeMorning: ImageGen = (w, h, rng) => flat(w, h, rng, false);
const bgHomeNight: ImageGen = (w, h, rng) => flat(w, h, rng, true);

const bgStreet: ImageGen = (w, h, rng) => {
  const r = new Raster(w, h);
  r.vgrad(0, 0, w, 160, mix(PAL.coldLight, PAL.paperShadow, 0.3), PAL.cold, 6);
  // the Rise behind, with the chained road
  r.poly([[0, 150], [200, 92], [420, 80], [640, 100], [640, 160], [0, 160]], mix(PAL.cold, PAL.greenDark, 0.4));
  r.line(470, 150, 520, 92, PAL.coldDark); // Rise Road climbing
  r.rect(516, 88, 10, 6, PAL.sootDark); // the chained gate
  // distant terraces and the canal wall behind the street
  terraces(r, 250, rng, { wall: mix(PAL.cold, PAL.brickDark, 0.35), roof: mix(PAL.coldDark, PAL.soot, 0.5), window: mix(PAL.cold, PAL.coldDark, 0.4), lit: PAL.lampDim, chimney: mix(PAL.coldDark, PAL.soot, 0.5) }, { minH: 70, maxH: 100, litChance: 0.05 });
  r.rect(250, 236, 390, 14, mix(PAL.stoneDark, PAL.cold, 0.3));
  // terraces left
  bricks(r, 0, 60, 260, 190, rng, { base: PAL.brick, dark: PAL.brickDark, light: PAL.brickLight, mortar: mix(PAL.soot, PAL.brick, 0.3) });
  for (let x = 14; x < 250; x += 56) {
    r.rect(x, 80, 26, 34, PAL.sootDark);
    r.rect(x + 2, 82, 22, 30, mix(PAL.cold, PAL.coldDark, 0.5));
    r.rect(x, 150, 26, 34, PAL.sootDark);
    r.rect(x + 2, 152, 22, 30, mix(PAL.cold, PAL.coldDark, 0.5));
  }
  r.rect(200, 190, 34, 60, PAL.woodDark); // a door
  // poster wall (blank posters are placed at runtime)
  r.rect(270, 120, 120, 100, mix(PAL.brick, PAL.soot, 0.4));
  // pavement + road
  r.rect(0, 250, w, 20, PAL.stoneDark);
  for (let x = 0; x < w; x += 24) r.rect(x, 250, 1, 20, PAL.coldDark);
  r.rect(0, 270, w, 90, mix(PAL.soot, PAL.cold, 0.3));
  for (let i = 0; i < 400; i++) r.set(rng.int(0, w), rng.int(272, 360), PAL.sootDark);
  // the Murmur kiosk (right)
  r.rect(440, 140, 80, 112, PAL.inkBlue);
  r.rect(436, 132, 88, 12, mix(PAL.inkBlue, PAL.black, 0.3));
  r.rect(452, 160, 56, 40, PAL.terminalBg);
  r.rect(455, 163, 50, 34, mix(PAL.terminalBg, PAL.terminalGreen, 0.25));
  // the keyboard plate: three rows of worn keys
  r.rect(452, 206, 56, 14, PAL.steel);
  r.rect(452, 206, 56, 1, PAL.paperShadow);
  for (let row = 0; row < 3; row++)
    for (let k = 0; k < 9; k++) r.rect(455 + k * 6 + (row % 2) * 2, 208 + row * 4, 4, 3, rng.chance(0.12) ? PAL.paperShadow : PAL.paperLight);
  // the coin box: a slot, a returned-coin cup, a printed card ("ONE FARTHING A QUERY")
  r.rect(456, 230, 48, 22, PAL.steelDark);
  r.rect(462, 234, 10, 2, PAL.black);
  r.rect(462, 242, 10, 6, mix(PAL.steelDark, PAL.black, 0.4));
  r.rect(480, 233, 20, 14, PAL.paperLight);
  for (let ln = 0; ln < 4; ln++) r.rect(482, 236 + ln * 3, 16 - (ln % 2) * 5, 1, PAL.inkFaded);
  // lamp post
  r.rect(600, 110, 4, 140, PAL.sootDark);
  r.rect(594, 104, 16, 10, PAL.sootDark);
  r.rect(597, 112, 10, 4, PAL.lampDim);
  // canal edge at the far right
  r.rect(530, 262, 110, 8, PAL.stone);
  vignette(r, 120);
  return r;
};

const bgKiosk: ImageGen = (w, h, rng) => {
  const r = new Raster(w, h);
  r.fill(PAL.inkBlue);
  for (let i = 0; i < 800; i++) r.set(rng.int(0, w), rng.int(0, h), mix(PAL.inkBlue, PAL.black, 0.3));
  r.bevel(20, 16, w - 40, h - 32, mix(PAL.inkBlue, PAL.black, 0.4), PAL.steel, PAL.black);
  r.rect(30, 26, w - 60, h - 52, PAL.terminalBg);
  // scanlines
  for (let y = 26; y < h - 26; y += 2) r.rect(30, y, w - 60, 1, PAL.black, 40);
  // brass plate + rivets
  r.rect(w / 2 - 60, 4, 120, 10, PAL.brass);
  for (const [x, y] of [[26, 22], [w - 27, 22], [26, h - 23], [w - 27, h - 23]] as [number, number][]) r.circle(x, y, 2, PAL.brass);
  return r;
};

const deskBooth: ImageGen = (w, h, rng) => {
  const r = new Raster(w, h);
  // office wall
  r.rect(0, 0, w, h, mix(PAL.green, PAL.paperShadow, 0.25));
  r.rect(0, 96, w, h - 96, PAL.green);
  r.rect(0, 94, w, 3, PAL.woodDark);
  // the public hall seen through the window (x 12..332, y 6..122)
  const wx = 12,
    wy = 6,
    ww = 320,
    wh = 116;
  r.vgrad(wx, wy, ww, wh, mix(PAL.paperShadow, PAL.cold, 0.4), mix(PAL.soot, PAL.cold, 0.4), 6);
  for (let k = 0; k < 4; k++) {
    // tall arched windows in the hall
    const ax = wx + 30 + k * 76;
    r.rect(ax, wy + 14, 26, 50, mix(PAL.coldLight, PAL.paperLight, 0.4));
    r.ellipse(ax + 13, wy + 14, 13, 10, mix(PAL.coldLight, PAL.paperLight, 0.4));
    r.rect(ax + 12, wy + 6, 2, 58, PAL.soot);
  }
  r.rect(wx, wy + 80, ww, wh - 80, mix(PAL.soot, PAL.stoneDark, 0.5)); // hall floor
  for (let i = 0; i < 3; i++) r.rect(wx + 20 + i * 100, wy + 74, 60, 6, PAL.woodDark); // benches
  // distant queue silhouettes
  for (let i = 0; i < 5; i++) person(r, wx + 230 + i * 16, wy + 100, 30 + rng.int(-3, 3), mix(PAL.soot, PAL.cold, 0.2), { hat: rng.chance(0.4) });
  // window frame, bars and glass glare
  r.outline(wx - 3, wy - 3, ww + 6, wh + 6, PAL.woodDark);
  r.outline(wx - 2, wy - 2, ww + 4, wh + 4, PAL.wood);
  for (let x = wx + 40; x < wx + ww; x += 80) r.rect(x, wy, 2, 40, PAL.steelDark);
  for (let i = 0; i < 6; i++) r.line(wx + 20 + i * 50, wy + wh - 4, wx + 60 + i * 50, wy + 4, PAL.white, 22);
  // speaking grille
  r.rect(wx + ww / 2 - 18, wy + 4, 36, 10, PAL.steel);
  for (let x = wx + ww / 2 - 16; x < wx + ww / 2 + 16; x += 3) r.rect(x, wy + 6, 1, 6, PAL.steelDark);
  // counter ledge
  r.rect(0, 122, 340, 22, PAL.wood);
  r.rect(0, 122, 340, 2, PAL.woodLight);
  r.rect(wx + 100, 124, 120, 4, PAL.woodDark); // document slot
  // right wall: clock face (hands drawn at runtime)
  r.circle(392, 42, 24, PAL.woodDark);
  r.circle(392, 42, 21, PAL.cream);
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    r.set(392 + Math.cos(a) * 18, 42 + Math.sin(a) * 18, PAL.ink);
    r.set(392 + Math.cos(a) * 17, 42 + Math.sin(a) * 17, PAL.ink);
  }
  // calendar (date drawn at runtime)
  r.rect(434, 14, 52, 64, PAL.paperLight);
  r.rect(434, 14, 52, 14, PAL.stampRed);
  r.rect(440, 10, 3, 6, PAL.steel);
  r.rect(477, 10, 3, 6, PAL.steel);
  // notice board
  r.rect(500, 10, 92, 70, PAL.woodDark);
  r.rect(503, 13, 86, 64, PAL.cork);
  r.speckle(503, 13, 86, 64, PAL.corkDark, 0.15, rng);
  r.rect(510, 20, 30, 36, PAL.paperLight);
  r.rect(548, 26, 34, 24, PAL.paper);
  r.circle(525, 22, 2, PAL.stampRed);
  r.circle(565, 28, 2, PAL.stampBlue);
  // pneumatic tube: pipe from ceiling into an outlet with a wire basket
  r.rect(612, 0, 10, 92, PAL.brass);
  r.rect(611, 0, 1, 92, mix(PAL.brass, PAL.white, 0.3));
  r.rect(604, 88, 26, 10, mix(PAL.brass, PAL.woodDark, 0.3));
  r.outline(596, 100, 40, 24, PAL.steelDark);
  for (let x = 600; x < 636; x += 4) r.rect(x, 100, 1, 24, PAL.steelDark);
  // Oske's door (frosted glass)
  r.rect(346, 76, 40, 68, PAL.woodDark);
  r.rect(350, 80, 32, 30, mix(PAL.paperLight, PAL.cold, 0.4));
  return r;
};

const deskSurface: ImageGen = (w, h, rng) => {
  const r = new Raster(w, h);
  planks(r, 0, 0, w, h, rng, { base: PAL.wood, dark: PAL.woodDark, light: PAL.woodLight }, 26);
  // desk front edge highlight
  r.rect(0, 0, w, 3, PAL.woodLight);
  r.rect(0, 3, w, 2, PAL.woodDark);
  // green leather blotter
  r.rect(150, 14, 330, 192, mix(PAL.greenDark, PAL.soot, 0.2));
  r.outline(150, 14, 330, 192, PAL.brass);
  r.outline(152, 16, 326, 188, mix(PAL.greenDark, PAL.black, 0.3));
  r.speckle(154, 18, 322, 184, mix(PAL.greenDark, PAL.green, 0.5), 0.05, rng);
  // old ink stains
  for (let i = 0; i < 3; i++) r.ellipse(rng.int(170, 460), rng.int(30, 190), rng.int(3, 7), rng.int(2, 4), PAL.inkBlue, 70);
  return r;
};

const deskTerminal: ImageGen = (w, h, rng) => {
  const r = new Raster(w, h);
  r.bevel(4, 0, w - 8, h - 26, mix(PAL.paperShadow, PAL.steel, 0.4), PAL.paperLight, PAL.steelDark);
  r.rect(14, 8, w - 28, h - 44, PAL.sootDark);
  r.rect(16, 10, w - 32, h - 48, PAL.terminalBg);
  for (let y = 10; y < h - 38; y += 2) r.rect(16, y, w - 32, 1, PAL.black, 50);
  r.rect(w - 30, h - 34, 12, 4, PAL.stampRed); // power lamp
  r.rect(20, h - 34, 40, 5, PAL.brass); // TELLMARK plate
  // keyboard
  r.bevel(0, h - 24, w, 24, mix(PAL.paperShadow, PAL.steel, 0.5), PAL.paperLight, PAL.steelDark);
  for (let row = 0; row < 3; row++)
    for (let k = 0; k < 14; k++) r.rect(6 + k * 8 + row * 2, h - 21 + row * 6, 6, 4, rng.chance(0.1) ? PAL.paperDark : PAL.paperLight);
  return r;
};

const deskBinderClosed: ImageGen = (w, h, rng) => {
  const r = new Raster(w, h);
  r.bevel(0, 0, w, h, PAL.inkBlue, mix(PAL.inkBlue, PAL.white, 0.25), mix(PAL.inkBlue, PAL.black, 0.4));
  r.speckle(0, 0, w, h, mix(PAL.inkBlue, PAL.black, 0.2), 0.08, rng);
  r.rect(0, 0, 8, h, mix(PAL.inkBlue, PAL.black, 0.3)); // spine
  r.rect(16, 18, w - 26, 26, PAL.paperLight);
  r.outline(16, 18, w - 26, 26, PAL.ink);
  r.rect(22, 25, w - 38, 2, PAL.ink);
  r.rect(22, 31, w - 46, 2, PAL.ink);
  r.rect(22, 37, w - 52, 1, PAL.inkSoft);
  return r;
};

const deskBinderOpen: ImageGen = (w, h, rng) => {
  const r = new Raster(w, h);
  r.bevel(0, 0, w, h, PAL.inkBlue, mix(PAL.inkBlue, PAL.white, 0.25), mix(PAL.inkBlue, PAL.black, 0.4));
  const pw = Math.floor((w - 24) / 2);
  for (const px of [8, 16 + pw]) {
    const page = new Raster(pw, h - 16);
    paper(page, rng, { base: PAL.paperLight, edge: PAL.paperShadow, fibre: PAL.paperShadow });
    r.blit(page, px, 8);
  }
  for (let k = 0; k < 3; k++) r.ring(w / 2, 50 + k * ((h - 100) / 2), 6, PAL.steel, 2);
  return r;
};

/** Stamp handles: approve, amend, reject, refer, seal, heron. */
const deskStamps: ImageGen = (w, h) => {
  const r = new Raster(w, h);
  const colors = [PAL.stampGreen, PAL.stampBlue, PAL.stampRed, PAL.stampBlack, PAL.brass, PAL.verdigris];
  colors.forEach((c, i) => {
    const x = i * 28;
    r.circle(x + 14, 8, 7, c);
    r.circle(x + 12, 6, 2, mix(c, PAL.white, 0.4));
    r.rect(x + 11, 13, 6, 10, PAL.woodLight);
    r.rect(x + 11, 13, 1, 10, PAL.woodDark);
    r.rect(x + 4, 23, 20, 6, PAL.woodDark);
    r.rect(x + 5, 29, 18, 4, mix(c, PAL.black, 0.4));
    if (i === 5) r.set(x + 14, 8, PAL.gold);
  });
  return r;
};

const deskStampRack: ImageGen = (w, h, rng) => {
  const r = new Raster(w, h);
  planks(r, 0, 0, w, h, rng, { base: PAL.woodDark, dark: mix(PAL.woodDark, PAL.black, 0.3), light: PAL.wood }, 40);
  r.rect(0, 0, w, 2, PAL.wood);
  return r;
};

const deskPhone: ImageGen = (w, h) => {
  const r = new Raster(w, h);
  r.poly([[6, h - 2], [w - 6, h - 2], [w - 12, 14], [12, 14]], PAL.sootDark);
  r.circle(w / 2, 26, 9, PAL.soot);
  r.ring(w / 2, 26, 9, PAL.steel, 1);
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * Math.PI * 1.6 + 0.6;
    r.set(w / 2 + Math.cos(a) * 6, 26 + Math.sin(a) * 6, PAL.paperLight);
  }
  // handset
  r.rect(4, 6, w - 8, 6, PAL.sootDark);
  r.ellipse(8, 9, 6, 5, PAL.sootDark);
  r.ellipse(w - 8, 9, 6, 5, PAL.sootDark);
  r.rect(6, 6, w - 12, 1, PAL.soot);
  return r;
};

const deskCapsule: ImageGen = (w, h) => {
  const r = new Raster(w, h);
  r.rect(2, 1, w - 4, h - 2, PAL.brass);
  r.rect(2, 1, w - 4, 2, mix(PAL.brass, PAL.white, 0.4));
  r.rect(0, 2, 3, h - 4, mix(PAL.brass, PAL.black, 0.3));
  r.rect(w - 3, 2, 3, h - 4, mix(PAL.brass, PAL.black, 0.3));
  r.rect(w / 2 - 1, 1, 2, h - 2, PAL.stampRed);
  return r;
};

const deskTray: ImageGen = (w, h) => {
  const r = new Raster(w, h);
  r.rect(0, h - 8, w, 8, PAL.steelDark);
  r.rect(2, 0, w - 4, h - 6, 0, 0);
  r.outline(0, 0, w, h - 4, PAL.steel);
  r.rect(0, h - 10, w, 2, PAL.steel);
  return r;
};

/** Tool icons: magnifier, uv, carbon, handwriting, map, typewriter, notebook, tube form. 32×32 each. */
const deskTools: ImageGen = (w, h) => {
  const r = new Raster(w, h);
  const ox = (i: number) => i * 32;
  // magnifier
  r.ring(ox(0) + 13, 13, 9, PAL.brass, 2);
  r.circle(ox(0) + 13, 13, 7, PAL.skyLight, 110);
  r.line(ox(0) + 19, 19, ox(0) + 28, 28, PAL.woodDark);
  r.line(ox(0) + 20, 19, ox(0) + 29, 28, PAL.woodDark);
  // uv lamp
  r.rect(ox(1) + 6, 8, 20, 10, PAL.sootDark);
  r.rect(ox(1) + 8, 10, 16, 6, 0x8a5ad0);
  r.rect(ox(1) + 14, 18, 4, 10, PAL.steel);
  r.rect(ox(1) + 8, 27, 16, 3, PAL.sootDark);
  // carbon tray
  r.rect(ox(2) + 4, 10, 24, 16, 0x2a3048);
  r.rect(ox(2) + 6, 8, 24, 16, 0x3a4468);
  r.line(ox(2) + 9, 13, ox(2) + 25, 13, 0x8090c0);
  r.line(ox(2) + 9, 17, ox(2) + 22, 17, 0x8090c0);
  // handwriting overlay (two signatures)
  r.rect(ox(3) + 4, 6, 24, 20, PAL.paperLight);
  r.line(ox(3) + 7, 14, ox(3) + 12, 10, PAL.inkBlue);
  r.line(ox(3) + 12, 10, ox(3) + 16, 15, PAL.inkBlue);
  r.line(ox(3) + 16, 15, ox(3) + 24, 11, PAL.inkBlue);
  r.line(ox(3) + 7, 20, ox(3) + 13, 17, PAL.stampRed);
  r.line(ox(3) + 13, 17, ox(3) + 24, 21, PAL.stampRed);
  // map
  r.poly([[ox(4) + 4, 8], [ox(4) + 12, 6], [ox(4) + 20, 8], [ox(4) + 28, 6], [ox(4) + 28, 26], [ox(4) + 20, 28], [ox(4) + 12, 26], [ox(4) + 4, 28]], PAL.paper);
  r.line(ox(4) + 12, 6, ox(4) + 12, 26, PAL.paperShadow);
  r.line(ox(4) + 20, 8, ox(4) + 20, 28, PAL.paperShadow);
  r.line(ox(4) + 6, 20, ox(4) + 26, 12, PAL.inkBlue);
  // typewriter
  r.rect(ox(5) + 4, 14, 24, 12, PAL.sootDark);
  r.rect(ox(5) + 8, 8, 16, 8, PAL.paperLight);
  for (let k = 0; k < 5; k++) r.rect(ox(5) + 7 + k * 4, 22, 2, 2, PAL.paperLight);
  // notebook
  r.rect(ox(6) + 7, 4, 18, 24, PAL.brickDark);
  r.rect(ox(6) + 9, 6, 14, 20, PAL.paperLight);
  r.line(ox(6) + 11, 10, ox(6) + 21, 10, PAL.inkFaded);
  r.line(ox(6) + 11, 14, ox(6) + 21, 14, PAL.inkFaded);
  r.line(ox(6) + 11, 18, ox(6) + 19, 18, PAL.inkFaded);
  // tube request form
  r.rect(ox(7) + 6, 4, 20, 24, PAL.paper);
  r.rect(ox(7) + 6, 4, 20, 5, PAL.stampRed);
  r.rect(ox(7) + 10, 20, 12, 6, PAL.brass);
  return r;
};

const deskTypewriter: ImageGen = (w, h, rng) => {
  const r = new Raster(w, h);
  r.poly([[10, h - 4], [w - 10, h - 4], [w - 20, 34], [20, 34]], PAL.sootDark);
  r.rect(14, 20, w - 28, 16, PAL.soot);
  r.rect(4, 22, w - 8, 6, PAL.steelDark); // platen
  r.rect(30, 4, w - 60, 20, PAL.paperLight); // paper
  for (let row = 0; row < 4; row++)
    for (let k = 0; k < 11; k++) {
      const kx = 26 + k * 10 + row * 3,
        ky = 42 + row * 10;
      r.circle(kx, ky, 3, PAL.paperLight);
      r.circle(kx, ky, 2, rng.chance(0.15) ? PAL.paperShadow : PAL.cream);
    }
  r.rect(50, h - 12, w - 100, 5, PAL.paperLight); // space bar
  r.rect(w - 26, 18, 18, 4, PAL.steel); // return lever
  return r;
};

// ---------------------------------------------------------------------------
// Documents (paper stocks; text is rendered at runtime)
// ---------------------------------------------------------------------------

const docForm: ImageGen = (w, h, rng) => {
  const r = new Raster(w, h);
  paper(r, rng);
  r.rect(8, 8, w - 16, 18, PAL.paperShadow, 120); // header band
  r.outline(w - 46, 27, 38, 18, PAL.inkFaded); // form number box (two lines: the code and the revision)
  for (let y = 56; y < h - 30; y += 16) r.rect(10, y, w - 20, 1, PAL.inkFaded, 70);
  r.rect(0, Math.floor(h * 0.48), w, 1, PAL.paperShadow, 90); // fold
  return r;
};

const docSlip: ImageGen = (w, h, rng) => {
  const r = new Raster(w, h);
  paper(r, rng, { base: 0xe4e2d0, edge: PAL.paperShadow, fibre: PAL.paperShadow });
  for (let y = 10; y < h - 4; y += 16) r.rect(14, y, w - 28, 8, 0xc8dcc0); // greenbar
  for (let y = 6; y < h; y += 10) {
    r.circle(6, y, 2, PAL.wood);
    r.circle(w - 7, y, 2, PAL.wood);
  }
  return r;
};

const docId: ImageGen = (w, h, rng) => {
  const r = new Raster(w, h);
  r.rect(0, 0, w, h, PAL.brickDark);
  const pw = Math.floor((w - 6) / 2);
  for (const px of [3, 3 + pw]) {
    const page = new Raster(pw, h - 6);
    paper(page, rng, { base: 0xe2d8c0, edge: PAL.paperShadow, fibre: PAL.paperShadow });
    // guilloche wave background
    for (let x = 0; x < pw; x++) for (let k = 0; k < 5; k++) page.set(x, 10 + k * 16 + Math.round(Math.sin(x / 6 + k) * 3), 0xc8b8a0);
    r.blit(page, px, 3);
  }
  r.rect(w / 2 - 1, 3, 2, h - 6, PAL.brickDark);
  r.outline(10, 18, 40, 50, PAL.inkFaded); // photo box
  return r;
};

const docCertificate: ImageGen = (w, h, rng) => {
  const r = new Raster(w, h);
  paper(r, rng, { base: PAL.cream, edge: PAL.paperShadow, fibre: PAL.paperShadow });
  r.outline(4, 4, w - 8, h - 8, PAL.inkBlue);
  r.outline(6, 6, w - 12, h - 12, PAL.inkBlue);
  for (let x = 8; x < w - 8; x += 4) {
    r.set(x, 9 + ((x / 4) % 2), PAL.inkFaded);
    r.set(x, h - 10 - ((x / 4) % 2), PAL.inkFaded);
  }
  r.ring(w - 34, h - 32, 18, PAL.inkFaded, 1);
  return r;
};

const docLetter: ImageGen = (w, h, rng) => {
  const r = new Raster(w, h);
  paper(r, rng, { base: 0xece0c4, edge: 0xc8b48c, fibre: 0xc8b48c }, { ruled: 14, ruleColor: 0x8aa0c0 });
  // age spots and a fold
  for (let i = 0; i < 6; i++) r.circle(rng.int(10, w - 10), rng.int(10, h - 10), rng.int(2, 6), 0xc8a878, 40);
  r.rect(0, Math.floor(h / 3), w, 1, 0xc0ac88, 120);
  r.rect(0, Math.floor((h * 2) / 3), w, 1, 0xc0ac88, 120);
  return r;
};

const docHeron: ImageGen = (w, h, rng) => {
  const r = new Raster(w, h);
  paper(r, rng, { base: 0xe6ead0, edge: 0xb8c4a0, fibre: 0xc8d4b0 }, { deckle: true });
  r.rect(8, 8, w - 16, 16, 0xd0dcb8);
  for (let y = 52; y < h - 26; y += 16) r.rect(10, y, w - 20, 1, PAL.verdigris, 60);
  return r;
};

const docHeronWatermark: ImageGen = (w, h) => {
  const r = new Raster(w, h);
  heron(r, 0, 0, Math.min(w, h), 0xd8c8ff, 200);
  r.ring(w / 2, h / 2, Math.min(w, h) / 2 - 1, 0xd8c8ff, 1, 200);
  return r;
};

const docMemo: ImageGen = (w, h, rng) => {
  const r = new Raster(w, h);
  paper(r, rng, { base: PAL.paperLight, edge: PAL.paperShadow, fibre: PAL.paperShadow }, { margin: 22 });
  r.rect(8, 30, w - 16, 1, PAL.ink, 140);
  return r;
};

const docCarbon: ImageGen = (w, h, rng) => {
  const r = new Raster(w, h);
  paper(r, rng, { base: 0xd8dce4, edge: 0xa8b0c0, fibre: 0xb8c0d0 });
  for (let i = 0; i < 30; i++) r.ellipse(rng.int(0, w), rng.int(0, h), rng.int(4, 20), rng.int(2, 6), 0x3a4468, rng.int(10, 30));
  return r;
};

const docPhoto: ImageGen = (w, h) => {
  const r = new Raster(w, h);
  r.fill(0xf0ece0);
  r.outline(0, 0, w, h, PAL.paperShadow);
  r.rect(8, 8, w - 16, h - 24, PAL.sootDark);
  return r;
};

const docNewspaper: ImageGen = (w, h, rng) => {
  const r = new Raster(w, h);
  paper(r, rng, { base: 0xd4d0c4, edge: 0xa8a498, fibre: 0xb0aca0 });
  r.rect(8, 40, w - 16, 1, PAL.ink);
  r.rect(8, 42, w - 16, 1, PAL.ink);
  const cols = 3;
  const cw = Math.floor((w - 16) / cols);
  for (let c = 1; c < cols; c++) r.rect(8 + c * cw, 92, 1, h - 100, PAL.inkSoft, 120);
  for (let c = 0; c < cols; c++)
    for (let y = 100; y < h - 10; y += 5) r.rect(12 + c * cw, y, cw - 10 - rng.int(0, 8), 2, 0x9a968c, 120);
  return r;
};

const docCard: ImageGen = (w, h, rng) => {
  const r = new Raster(w, h);
  paper(r, rng, { base: 0xf0e8d4, edge: PAL.paperShadow, fibre: PAL.paperShadow }, { ruled: 11, ruleColor: 0x8aa0c0 });
  r.rect(4, 14, w - 8, 1, PAL.stampRed);
  r.circle(w / 2, h - 7, 3, PAL.sootDark);
  return r;
};

const docManifest: ImageGen = (w, h, rng) => {
  const r = new Raster(w, h);
  paper(r, rng, { base: 0xe0d8c0, edge: PAL.paperShadow, fibre: PAL.paperShadow });
  r.rect(8, 30, w - 16, 1, PAL.ink);
  for (let y = 44; y < h - 10; y += 12) r.rect(8, y, w - 16, 1, PAL.inkFaded, 80);
  for (const x of [8, Math.floor(w * 0.4), Math.floor(w * 0.6), Math.floor(w * 0.8), w - 9]) r.rect(x, 30, 1, h - 40, PAL.inkFaded, 120);
  return r;
};

// ---------------------------------------------------------------------------
// Portraits
// ---------------------------------------------------------------------------

const SKIN = [0xf0d0b0, 0xe0b890, 0xc89870, 0xa87850, 0x885838, 0x684028];

function drawPart(r: Raster, layer: PortraitLayer, v: number, ox: number, oy: number, tint?: number) {
  const W = PORTRAIT_W,
    H = PORTRAIT_H;
  const cx = ox + W / 2;
  const G = (k: number) => tint ?? [0xd8d8d8, 0xb0b0b0, 0x909090, 0xc8c8c8][k % 4]; // grayscale for runtime tint
  switch (layer) {
    case 'clothes': {
      const col = tint ?? [0xb0b0b0, 0x989898, 0xc8c8c8, 0x888888][v % 4];
      const top = oy + 56;
      r.poly([[ox + 6, oy + H], [ox + W - 6, oy + H], [ox + W - 10, top + 6], [cx + 10, top], [cx - 10, top], [ox + 10, top + 6]], col as number);
      // collar / details per variant
      const d = mix(col as number, 0x000000, 0.35);
      if (v % 6 === 0) { r.poly([[cx - 8, top], [cx, top + 10], [cx + 8, top]], 0xf0f0f0); r.rect(cx - 1, top + 6, 2, 14, d); } // shirt + tie
      if (v % 6 === 1) { for (let y = top + 6; y < oy + H; y += 4) r.set(cx, y, d); } // buttons
      if (v % 6 === 2) { r.rect(ox + 12, top + 2, W - 24, 5, d); } // scarf band
      if (v % 6 === 3) { r.poly([[cx - 10, top], [cx - 2, top + 16], [cx, top]], d); r.poly([[cx + 10, top], [cx + 2, top + 16], [cx, top]], d); } // lapels
      if (v % 6 === 4) { for (let y = top + 4; y < oy + H; y += 3) for (let x = ox + 12; x < ox + W - 12; x += 4) r.set(x + (y % 2), y, d); } // knit
      if (v % 6 === 5) { r.rect(cx - 12, top, 24, 4, 0xf0f0f0); } // blouse collar
      if (v >= 6) { r.rect(ox + 8, oy + H - 6, W - 16, 1, d); r.rect(cx - 2, top + 2, 4, 3, PAL.brass); } // uniform badge
      return;
    }
    case 'head': {
      const skin = SKIN[v % SKIN.length] as number;
      const shade = mix(skin, 0x000000, 0.2);
      r.rect(cx - 5, oy + 48, 10, 10, shade); // neck
      r.ellipse(cx, oy + 34, 14 - (v % 3), 18, skin);
      r.ellipse(cx - 14 + (v % 3), oy + 35, 3, 4, shade); // ears
      r.ellipse(cx + 14 - (v % 3), oy + 35, 3, 4, shade);
      r.rect(cx - 1, oy + 34, 2, 6, shade); // nose
      r.set(cx + 1, oy + 40, shade);
      // jaw shadow
      for (let x = -10; x <= 10; x++) r.set(cx + x, oy + 49 - Math.abs(x) * 0.2, shade);
      return;
    }
    case 'eyes': {
      const e = 0x2a2420;
      const y = oy + 30;
      if (v === 0) { r.rect(cx - 7, y, 3, 2, e); r.rect(cx + 4, y, 3, 2, e); }
      if (v === 1) { r.rect(cx - 7, y, 3, 2, e); r.rect(cx + 4, y, 3, 2, e); r.rect(cx - 8, y + 3, 5, 1, 0x806050); r.rect(cx + 3, y + 3, 5, 1, 0x806050); } // tired
      if (v === 2) { r.rect(cx - 8, y + 1, 4, 1, e); r.rect(cx + 4, y + 1, 4, 1, e); } // narrow
      if (v === 3) { r.rect(cx - 8, y - 1, 4, 3, 0xf0f0f0); r.rect(cx + 4, y - 1, 4, 3, 0xf0f0f0); r.rect(cx - 7, y, 2, 2, e); r.rect(cx + 5, y, 2, 2, e); } // wide
      if (v === 4) { r.rect(cx - 8, y + 2, 4, 1, e); r.rect(cx + 4, y + 2, 4, 1, e); } // downcast
      if (v === 5) { r.rect(cx - 7, y, 3, 2, e); r.rect(cx + 4, y, 3, 2, e); r.set(cx - 10, y, 0x806050); r.set(cx + 9, y, 0x806050); r.set(cx - 10, y + 2, 0x806050); r.set(cx + 9, y + 2, 0x806050); } // crow's feet
      // brows
      r.rect(cx - 8, y - 3 - (v === 3 ? 1 : 0), 5, 1, 0x4a3a30);
      r.rect(cx + 3, y - 3 - (v === 1 ? -1 : 0), 5, 1, 0x4a3a30);
      return;
    }
    case 'mouth': {
      const m = 0x7a4038;
      const y = oy + 43;
      if (v === 0) r.rect(cx - 4, y, 8, 1, m);
      if (v === 1) { r.rect(cx - 4, y, 8, 1, m); r.set(cx - 5, y - 1, m); r.set(cx + 4, y - 1, m); }
      if (v === 2) { r.rect(cx - 4, y, 8, 1, m); r.set(cx - 5, y + 1, m); r.set(cx + 4, y + 1, m); }
      if (v === 3) { r.rect(cx - 3, y - 1, 6, 3, 0x3a2020); r.rect(cx - 3, y - 1, 6, 1, m); }
      if (v === 4) r.rect(cx - 3, y, 6, 1, mix(m, 0x000000, 0.3));
      if (v === 5) r.rect(cx - 2, y, 4, 2, m);
      return;
    }
    case 'hair': {
      const c = G(v) as number;
      const d = mix(c, 0x000000, 0.25);
      const top = oy + 14;
      if (v < 8) {
        // short styles
        r.ellipse(cx, top + 8, 15, 9 + (v % 3), c);
        r.rect(cx - 15, top + 8, 4, 12 - (v % 4) * 2, c);
        r.rect(cx + 11, top + 8, 4, 12 - (v % 4) * 2, c);
        if (v % 2) r.rect(cx - 12, top + 10, 10, 3, c); // fringe
        if (v === 4 || v === 5) for (let x = -12; x <= 12; x += 3) r.set(cx + x, top + 4, d); // parting texture
        if (v === 6) r.rect(cx - 2, top, 1, 10, d); // centre part
      } else if (v < 12) {
        // long
        r.ellipse(cx, top + 9, 16, 11, c);
        r.rect(cx - 17, top + 10, 6, 32 + (v % 2) * 8, c);
        r.rect(cx + 11, top + 10, 6, 32 + (v % 2) * 8, c);
        if (v === 10) r.circle(cx, top - 2, 6, c); // bun
        if (v === 11) { r.rect(cx - 17, top + 40, 6, 10, d); r.rect(cx + 11, top + 40, 6, 10, d); } // braids
        for (let x = -12; x <= 12; x += 4) r.line(cx + x, top + 2, cx + x + 1, top + 12, d);
      } else {
        // old: grey/bald/receding
        const g = tint ?? 0xd0d0d0;
        if (v === 12) { r.rect(cx - 15, top + 14, 4, 10, g); r.rect(cx + 11, top + 14, 4, 10, g); } // bald with sides
        if (v === 13) { r.ellipse(cx, top + 10, 14, 7, g); r.rect(cx - 15, top + 10, 4, 12, g); r.rect(cx + 11, top + 10, 4, 12, g); } // receding
        if (v === 14) { r.ellipse(cx, top + 8, 16, 10, g); r.circle(cx, top - 3, 7, g); r.rect(cx - 16, top + 8, 4, 16, g); r.rect(cx + 12, top + 8, 4, 16, g); } // grey bun
        if (v === 15) { r.ellipse(cx, top + 8, 15, 9, g); for (let x = -12; x <= 12; x += 2) r.set(cx + x, top + 2 + (x % 3), mix(g, 0xffffff, 0.4)); } // wiry white
      }
      return;
    }
    case 'extra': {
      const top = oy + 14;
      if (v === 1) { r.ellipse(cx, top + 6, 17, 6, 0x5a5048); r.rect(cx - 2, top + 9, 20, 3, 0x4a4038); } // flat cap
      if (v === 2) { r.ring(cx - 6, oy + 31, 4, 0x3a3a3a, 1); r.ring(cx + 6, oy + 31, 4, 0x3a3a3a, 1); r.rect(cx - 2, oy + 31, 4, 1, 0x3a3a3a); } // glasses
      if (v === 3) { r.rect(cx - 13, oy + 52, 26, 7, PAL.stampRed); r.rect(cx + 6, oy + 58, 5, 12, PAL.stampRed); } // scarf
      if (v === 4) { r.ellipse(cx, oy + 47, 11, 7, 0x5a4a3a); r.rect(cx - 4, oy + 43, 8, 1, 0x7a4038); } // beard
      if (v === 5) r.rect(cx - 6, oy + 41, 12, 2, 0x4a3a2a); // moustache
      if (v === 6) { r.ellipse(cx, top + 10, 18, 13, 0x8a5a4a); r.poly([[cx - 10, oy + 48], [cx + 10, oy + 48], [cx, oy + 56]], 0x8a5a4a); } // headscarf
      if (v === 7) { r.rect(cx - 20, top + 6, 40, 3, 0x3a3430); r.ellipse(cx, top + 2, 13, 8, 0x3a3430); r.rect(cx - 13, top + 3, 26, 2, PAL.stampRed); } // hat
      if (v === 8) { r.ring(cx - 6, oy + 31, 4, 0x8a7a40, 1); r.ring(cx + 6, oy + 31, 4, 0x8a7a40, 1); r.ellipse(cx, oy + 48, 10, 6, 0xd0d0d0); } // spectacles + white beard
      if (v === 9) { r.rect(cx - 15, top + 10, 30, 4, 0xf0f0e8); } // bandage
      return;
    }
  }
}

const portraitParts: ImageGen = (w, h) => {
  const r = new Raster(w, h);
  let frame = 0;
  for (const layer of PORTRAIT_LAYERS) {
    for (let v = 0; v < PORTRAIT_COUNTS[layer]; v++) {
      const ox = (frame % PORTRAIT_SHEET_COLS) * PORTRAIT_W;
      const oy = Math.floor(frame / PORTRAIT_SHEET_COLS) * PORTRAIT_H;
      drawPart(r, layer, v, ox, oy);
      frame++;
    }
  }
  return r;
};

export const PORTRAIT_SHEET_SIZE = {
  w: PORTRAIT_SHEET_COLS * PORTRAIT_W,
  h: Math.ceil(PORTRAIT_TOTAL_FRAMES / PORTRAIT_SHEET_COLS) * PORTRAIT_H,
};

/** Named-character placeholder portraits: fixed part picks + colours. */
export const NAMED_PORTRAITS: Record<string, { spec: PortraitSpec; hair: number; clothes: number; bg: number }> = {
  oske: { spec: { clothes: 3, head: 1, eyes: 5, mouth: 4, hair: 13, extra: 2 }, hair: 0xc8c8c0, clothes: 0x3a3e4a, bg: 0x4a5a48 },
  pim: { spec: { clothes: 0, head: 0, eyes: 3, mouth: 1, hair: 1, extra: 0 }, hair: 0x8a5a2a, clothes: 0x5a6a7a, bg: 0x4a5a48 },
  brannock: { spec: { clothes: 5, head: 0, eyes: 4, mouth: 0, hair: 14, extra: 8 }, hair: 0xe0e0e0, clothes: 0x4a3a4a, bg: 0x3a3428 },
  fisk: { spec: { clothes: 2, head: 2, eyes: 1, mouth: 4, hair: 12, extra: 1 }, hair: 0xb0b0b0, clothes: 0x4a4038, bg: 0x2a2e3a },
  wynn: { spec: { clothes: 5, head: 1, eyes: 1, mouth: 0, hair: 10, extra: 6 }, hair: 0x6a4a30, clothes: 0x6a5a48, bg: 0x4a5a48 },
  teo: { spec: { clothes: 4, head: 0, eyes: 2, mouth: 0, hair: 3, extra: 3 }, hair: 0x4a3a28, clothes: 0x6a6a5a, bg: 0x4a5a48 },
  tale: { spec: { clothes: 3, head: 2, eyes: 0, mouth: 1, hair: 15, extra: 5 }, hair: 0xe8e8e8, clothes: 0x2a2a2a, bg: 0x3a3428 },
  ashe: { spec: { clothes: 9, head: 1, eyes: 2, mouth: 4, hair: 0, extra: 7 }, hair: 0x2a2a2a, clothes: 0x6a6e72, bg: 0x3a3e44 },
  quill: { spec: { clothes: 11, head: 0, eyes: 1, mouth: 0, hair: 9, extra: 2 }, hair: 0x2a1a10, clothes: 0x3b4a6b, bg: 0x3a3e44 },
  marrow: { spec: { clothes: 5, head: 0, eyes: 4, mouth: 2, hair: 8, extra: 0 }, hair: 0x7a6a50, clothes: 0x5e6b52, bg: 0x4a5a48 },
  coyle: { spec: { clothes: 4, head: 2, eyes: 0, mouth: 1, hair: 14, extra: 6 }, hair: 0xb0a080, clothes: 0x7a6a3a, bg: 0x4a5a48 },
  penhallow: { spec: { clothes: 2, head: 3, eyes: 1, mouth: 0, hair: 4, extra: 1 }, hair: 0x2a2018, clothes: 0x3a3836, bg: 0x4a5a48 },
  rook: { spec: { clothes: 4, head: 1, eyes: 2, mouth: 3, hair: 5, extra: 4 }, hair: 0x6a5030, clothes: 0x3b4a6b, bg: 0x4a5a48 },
  garrity: { spec: { clothes: 7, head: 2, eyes: 5, mouth: 4, hair: 13, extra: 5 }, hair: 0xa0a0a0, clothes: 0x1e2838, bg: 0x4a5a48 },
  vane: { spec: { clothes: 5, head: 4, eyes: 1, mouth: 0, hair: 11, extra: 0 }, hair: 0x2a1a10, clothes: 0xe8e4dc, bg: 0x4a5a48 },
  babb: { spec: { clothes: 2, head: 3, eyes: 4, mouth: 2, hair: 12, extra: 1 }, hair: 0x9a9a9a, clothes: 0x4a4a3a, bg: 0x4a5a48 },
  toll: { spec: { clothes: 1, head: 5, eyes: 5, mouth: 0, hair: 14, extra: 3 }, hair: 0xd0d0d0, clothes: 0x5a4a3a, bg: 0x4a5a48 },
  harrow: { spec: { clothes: 2, head: 2, eyes: 0, mouth: 1, hair: 2, extra: 1 }, hair: 0xb08a50, clothes: 0x6a5a30, bg: 0x4a5a48 },
};

function namedPortrait(id: string): ImageGen {
  return (w, h) => {
    const p = NAMED_PORTRAITS[id];
    const r = new Raster(w, h);
    if (!p) return r;
    for (const layer of PORTRAIT_LAYERS) {
      const v = p.spec[layer];
      const tint = layer === 'hair' ? p.hair : layer === 'clothes' ? p.clothes : undefined;
      drawPart(r, layer, v, 0, 0, tint);
    }
    return r;
  };
}

// ---------------------------------------------------------------------------
// Evening / archive / wall / maps
// ---------------------------------------------------------------------------

const bgPinboard: ImageGen = (w, h, rng) => {
  const r = new Raster(w, h);
  r.fill(mix(PAL.green, PAL.night, 0.6));
  r.rect(10, 8, w - 20, h - 16, PAL.woodDark);
  r.rect(16, 14, w - 32, h - 28, PAL.cork);
  r.speckle(16, 14, w - 32, h - 28, PAL.corkDark, 0.18, rng);
  r.speckle(16, 14, w - 32, h - 28, mix(PAL.cork, PAL.paperLight, 0.3), 0.06, rng);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const d = Math.hypot(x - w * 0.5, y - h * 0.2) / 520;
    if (d < 1) r.set(x, y, PAL.lamp, Math.floor((1 - d) * (1 - d) * 60));
  }
  vignette(r, 150);
  return r;
};

const bgArchive: ImageGen = (w, h, rng) => {
  const r = new Raster(w, h);
  r.fill(mix(PAL.soot, PAL.sootDark, 0.5));
  bricks(r, 0, 0, w, 60, rng, { base: mix(PAL.brickDark, PAL.soot, 0.5), dark: PAL.sootDark, light: PAL.brickDark, mortar: PAL.sootDark });
  // card catalogue cabinets: 4 sections x drawers
  const sections = [PAL.paperShadow, PAL.gold, PAL.stampRed, PAL.verdigris];
  for (let s = 0; s < 4; s++) {
    const x0 = 20 + s * 150;
    r.bevel(x0, 70, 140, 220, PAL.wood, PAL.woodLight, PAL.woodDark);
    r.rect(x0 + 4, 74, 132, 10, sections[s] as number);
    for (let row = 0; row < 6; row++)
      for (let col = 0; col < 4; col++) {
        const dx = x0 + 8 + col * 32,
          dy = 90 + row * 32;
        r.bevel(dx, dy, 28, 28, PAL.woodLight, mix(PAL.woodLight, PAL.white, 0.2), PAL.woodDark);
        r.rect(dx + 8, dy + 6, 12, 7, PAL.paperLight);
        r.rect(dx + 11, dy + 18, 6, 3, PAL.brass);
      }
  }
  r.rect(0, 290, w, 70, PAL.woodDark);
  // hanging bulb
  r.rect(w / 2, 0, 1, 40, PAL.sootDark);
  r.circle(w / 2, 44, 5, PAL.lamp);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const d = Math.hypot(x - w / 2, y - 44) / 420;
    if (d < 1) r.set(x, y, PAL.lamp, Math.floor((1 - d) * (1 - d) * 50));
  }
  vignette(r, 160);
  return r;
};

const bgFicheReader: ImageGen = (w, h) => {
  const r = new Raster(w, h);
  r.fill(PAL.sootDark);
  r.bevel(30, 10, w - 60, h - 40, mix(PAL.paperShadow, PAL.steel, 0.5), PAL.paperLight, PAL.steelDark);
  r.rect(50, 24, w - 100, h - 80, PAL.black);
  r.rect(52, 26, w - 104, h - 84, 0x1a1a14);
  r.rect(w / 2 - 50, h - 50, 100, 14, PAL.steelDark);
  r.circle(w / 2 - 80, h - 43, 8, PAL.steel);
  r.circle(w / 2 + 80, h - 43, 8, PAL.steel);
  return r;
};

const bgWallNight: ImageGen = (w, h, rng) => {
  const r = new Raster(w, h);
  r.vgrad(0, 0, w, 120, PAL.night, PAL.nightBlue, 6);
  // the Rise with faint lights
  r.poly([[0, 120], [180, 70], [420, 60], [640, 80], [640, 120]], mix(PAL.night, PAL.soot, 0.4));
  for (let i = 0; i < 6; i++) r.set(380 + i * 24, 66 + rng.int(-2, 2), PAL.lampDim);
  // memorial wall panels
  r.rect(0, 120, w, 120, PAL.stoneDark);
  for (let p = 0; p < 8; p++) {
    const px = 6 + p * 80;
    r.bevel(px, 126, 74, 108, mix(PAL.stone, PAL.night, 0.35), mix(PAL.stoneLight, PAL.night, 0.3), mix(PAL.stoneDark, PAL.night, 0.4));
    for (let y = 134; y < 228; y += 4) r.rect(px + 6, y, 62 - rng.int(0, 20), 1, mix(PAL.stoneDark, PAL.night, 0.5));
  }
  // ribbons
  for (let i = 0; i < 40; i++) {
    const x = rng.int(10, w - 10);
    r.rect(x, 236, 2, rng.int(6, 14), rng.pick([PAL.stampRed, PAL.paperLight, PAL.stampBlue, PAL.gold]));
  }
  // towpath
  r.rect(0, 240, w, 26, PAL.stoneDark);
  // canal with lantern reflections
  r.vgrad(0, 266, w, 94, PAL.nightBlue, PAL.night, 6);
  for (let i = 0; i < 80; i++) r.rect(rng.int(0, w), rng.int(270, 358), rng.int(3, 10), 1, PAL.lampDim, rng.int(30, 110));
  vignette(r, 170);
  return r;
};

const imgWallPanel: ImageGen = (w, h, rng) => {
  const r = new Raster(w, h);
  r.bevel(0, 0, w, h, PAL.stone, PAL.stoneLight, PAL.stoneDark);
  r.speckle(2, 2, w - 4, h - 4, PAL.stoneDark, 0.02, rng, 70);
  r.speckle(2, 2, w - 4, h - 4, PAL.stoneLight, 0.015, rng, 70);
  for (let y = 10; y < h - 8; y += 9) for (let x = 10; x < w - 10; x += 2) if (rng.chance(0.3)) r.set(x, y, PAL.stoneDark, 50);
  return r;
};

const bgMapTable: ImageGen = (w, h, rng) => {
  const r = new Raster(w, h);
  planks(r, 0, 0, w, h, rng, { base: PAL.woodDark, dark: mix(PAL.woodDark, PAL.black, 0.3), light: PAL.wood }, 30);
  r.rect(30, 20, w - 60, h - 50, mix(PAL.wood, PAL.brass, 0.15));
  r.outline(30, 20, w - 60, h - 50, PAL.brass);
  return r;
};

const imgMapPaper: ImageGen = (w, h, rng) => {
  const r = new Raster(w, h);
  paper(r, rng, { base: 0xe0d4b4, edge: 0xb8a47c, fibre: 0xc4b48c });
  r.outline(6, 6, w - 12, h - 12, PAL.inkSoft);
  r.outline(8, 8, w - 16, h - 16, PAL.inkFaded);
  return r;
};

// ---------------------------------------------------------------------------
// Upper Ostrel (colour) and late-game scenes
// ---------------------------------------------------------------------------

function orchardScene(r: Raster, rng: Rng, o: { dawn?: boolean } = {}) {
  const w = r.w,
    h = r.h;
  r.vgrad(0, 0, w, 180, o.dawn ? 0xe8b0a0 : PAL.sky, o.dawn ? 0xf4dca0 : PAL.skyLight, 8);
  r.poly([[0, 180], [0, 150], [160, 130], [340, 145], [520, 125], [w, 140], [w, 180]], PAL.grassDark);
  r.vgrad(0, 178, w, h - 178, PAL.grass, mix(PAL.grass, PAL.quince, 0.3), 6);
  // quince rows
  for (let row = 0; row < 3; row++)
    for (let x = rng.int(-10, 20); x < w; x += 46 - row * 8) {
      const y = 200 + row * 30;
      tree(r, x, y, 50 + row * 12, PAL.wood, PAL.grassDark, rng);
      for (let k = 0; k < 4; k++) r.circle(x + rng.int(-12, 12), y - 30 - row * 6 + rng.int(-8, 8), 2, PAL.quince);
    }
  // bell tower of St. Wendel with the cracked bell
  r.rect(520, 60, 34, 130, PAL.stoneLight);
  r.poly([[516, 60], [558, 60], [537, 30]], PAL.brickLight);
  r.rect(528, 74, 18, 18, PAL.sootDark);
  r.ellipse(537, 86, 7, 6, PAL.gold);
  r.line(537, 81, 539, 91, PAL.sootDark); // the crack
}

const bgOrchardSquare: ImageGen = (w, h, rng) => {
  const r = new Raster(w, h);
  orchardScene(r, rng);
  // square paving + heron fountain
  r.ellipse(260, 300, 200, 50, PAL.stoneLight);
  r.ellipse(260, 296, 60, 16, PAL.stone);
  r.ellipse(260, 294, 54, 12, PAL.sky);
  r.rect(256, 250, 8, 44, PAL.stone);
  heron(r, 230, 200, 60, PAL.verdigris);
  for (let i = 0; i < 10; i++) r.set(250 + rng.int(-30, 30), 288 + rng.int(-6, 6), 0xffffff);
  return r;
};

const bgGateNine: ImageGen = (w, h, rng) => {
  const r = new Raster(w, h);
  r.vgrad(0, 0, w, 200, 0x3a3a58, 0xe8b090, 8);
  r.poly([[0, 200], [0, 120], [260, 90], [640, 110], [640, 200]], mix(PAL.greenDark, PAL.night, 0.4));
  // stair: nine steps up
  for (let s = 0; s < 9; s++) r.rect(250 + s * 4, 300 - s * 12, 140 - s * 8, 12, mix(PAL.stone, PAL.stoneLight, s / 9));
  // the green gate
  r.rect(270, 150, 100, 46, 0x2f7a3a);
  for (let x = 272; x < 370; x += 8) r.rect(x, 140, 3, 56, 0x2f7a3a);
  r.rect(316, 150, 8, 46, 0x1f5a2a);
  r.rect(240, 120, 20, 180, PAL.stoneDark);
  r.rect(380, 120, 20, 180, PAL.stoneDark);
  heron(r, 300, 100, 40, PAL.gold);
  // depot sheds
  r.rect(20, 200, 180, 100, PAL.soot);
  r.poly([[14, 200], [206, 200], [110, 170]], PAL.sootDark);
  r.rect(440, 210, 180, 90, PAL.soot);
  r.poly([[434, 210], [626, 210], [530, 180]], PAL.sootDark);
  r.vgrad(0, 300, w, 60, PAL.stoneDark, PAL.soot, 4);
  for (let i = 0; i < 30; i++) r.set(rng.int(0, w), rng.int(0, 60), 0xffffff, 120);
  return r;
};

/** Prologue: the Old Weir lock on a Sunday in 371 — sepia, warm, the heron by the second gate. */
const bgCanalLock: ImageGen = (w, h, rng) => {
  const r = new Raster(w, h);
  r.vgrad(0, 0, w, 170, PAL.sepiaHighlight, PAL.sepiaLight, 8);
  // far bank: terraces and the Rise
  r.poly([[0, 150], [180, 104], [420, 96], [640, 112], [640, 170], [0, 170]], mix(PAL.sepia, PAL.sepiaLight, 0.5));
  terraces(r, 190, rng, { wall: mix(PAL.sepia, PAL.sepiaDark, 0.3), roof: PAL.sepiaDark, window: mix(PAL.sepiaDark, PAL.sepia, 0.4), lit: PAL.sepiaHighlight, chimney: PAL.sepiaDark }, { minH: 30, maxH: 60, litChance: 0 });
  // towpath and grass
  r.rect(0, 190, w, 40, mix(PAL.sepiaLight, PAL.sepia, 0.35));
  for (let i = 0; i < 300; i++) r.set(rng.int(0, w), rng.int(190, 230), mix(PAL.sepia, PAL.sepiaDark, 0.3));
  // the canal and the lock chamber
  r.vgrad(0, 230, w, 130, mix(PAL.sepia, PAL.sepiaLight, 0.2), PAL.sepiaDark, 6);
  for (let i = 0; i < 70; i++) r.rect(rng.int(0, w), rng.int(236, 356), rng.int(6, 24), 1, PAL.sepiaHighlight, rng.int(40, 110));
  r.rect(0, 226, w, 6, PAL.sepiaDark);
  // lock gates (two pairs) with balance beams
  for (const gx of [150, 470]) {
    r.rect(gx, 214, 14, 110, mix(PAL.sepiaDark, PAL.wood, 0.4));
    r.rect(gx + 2, 214, 2, 110, PAL.sepiaDark);
    r.line(gx + 7, 214, gx - 70, 196, PAL.sepiaDark);
    r.line(gx + 7, 215, gx - 70, 197, PAL.sepiaDark);
  }
  // lock-keeper's cottage
  r.rect(540, 130, 80, 62, mix(PAL.sepiaLight, PAL.sepia, 0.2));
  r.poly([[532, 130], [628, 130], [580, 104]], PAL.sepiaDark);
  r.rect(560, 150, 14, 16, PAL.sepiaDark);
  r.rect(596, 160, 12, 32, PAL.sepiaDark);
  // the heron, by the second gate, standing in the water
  heron(r, 420, 236, 46, PAL.sepiaDark);
  // a willow
  tree(r, 70, 200, 120, PAL.sepiaDark, mix(PAL.sepia, PAL.sepiaDark, 0.2), rng);
  r.speckle(0, 0, w, h, PAL.sepiaHighlight, 0.004, rng, 140);
  vignette(r, 120);
  return r;
};

/** Prologue: St. Ide's Hospital on Mercy Street at night, railings in front, Ward C's blinds down. */
const bgStIdes: ImageGen = (w, h, rng) => {
  const r = new Raster(w, h);
  r.vgrad(0, 0, w, 280, PAL.night, mix(PAL.nightBlue, PAL.coldDark, 0.4), 8);
  // neighbouring terraces, dark
  r.rect(0, 120, 60, 160, mix(PAL.sootDark, PAL.night, 0.3));
  r.rect(580, 110, 60, 170, mix(PAL.sootDark, PAL.night, 0.3));
  // the hospital: a long brick front, three floors
  bricks(r, 60, 50, 520, 230, rng, { base: mix(PAL.brickDark, PAL.night, 0.35), dark: mix(PAL.brickDark, PAL.night, 0.6), light: mix(PAL.brick, PAL.night, 0.35), mortar: mix(PAL.soot, PAL.night, 0.4) });
  r.rect(52, 40, 536, 12, mix(PAL.stoneDark, PAL.night, 0.4));
  r.poly([[280, 40], [360, 40], [320, 14]], mix(PAL.stoneDark, PAL.night, 0.4));
  for (let floor = 0; floor < 3; floor++)
    for (let i = 0; i < 9; i++) {
      const x = 80 + i * 56,
        y = 70 + floor * 66;
      if (floor === 2 && i === 4) continue; // the door
      r.rect(x, y, 26, 40, mix(PAL.stone, PAL.night, 0.5));
      // blinds down; a few lit at the edges
      r.rect(x + 2, y + 2, 22, 36, mix(PAL.paperShadow, PAL.night, floor === 1 ? 0.55 : 0.35));
      if (rng.chance(0.3) && floor !== 1) r.rect(x + 2, y + 34, 22, 4, PAL.lampDim, 160);
    }
  // ST. IDE'S over the door
  r.rect(296, 226, 48, 54, mix(PAL.woodDark, PAL.night, 0.3));
  r.rect(292, 214, 56, 8, mix(PAL.stone, PAL.night, 0.3));
  // street, lamp, and the railings in front
  r.rect(0, 280, w, 80, mix(PAL.soot, PAL.night, 0.3));
  for (let i = 0; i < 200; i++) r.set(rng.int(0, w), rng.int(282, 360), mix(PAL.sootLight, PAL.night, 0.4));
  r.rect(0, 296, w, 3, PAL.sootDark);
  for (let x = 4; x < w; x += 9) {
    r.rect(x, 250, 2, 48, PAL.sootDark);
    r.poly([[x - 1, 250], [x + 3, 250], [x + 1, 244]], PAL.sootDark);
  }
  r.rect(0, 262, w, 2, PAL.sootDark);
  r.rect(600, 160, 4, 120, PAL.sootDark);
  r.rect(594, 152, 16, 10, PAL.sootDark);
  r.rect(597, 160, 10, 4, PAL.lamp);
  for (let y = 150; y < 300; y++) for (let x = 520; x < 640; x++) {
    const d = Math.hypot(x - 602, y - 165) / 90;
    if (d < 1) r.set(x, y, PAL.lamp, Math.floor((1 - d) * (1 - d) * 60));
  }
  vignette(r, 170);
  return r;
};

const bgSeedRoom: ImageGen = (w, h, rng) => {
  const r = new Raster(w, h);
  r.fill(0xe8d8a8);
  // window to the orchard
  roomWindow(r, 380, 50, 200, 140, [PAL.sky, PAL.grass], PAL.wood);
  for (let i = 0; i < 12; i++) tree(r, 400 + i * 16, 190, 30, PAL.wood, PAL.grassDark, rng);
  // seed drawers
  for (let row = 0; row < 7; row++)
    for (let col = 0; col < 9; col++) {
      const x = 20 + col * 36,
        y = 40 + row * 30;
      r.bevel(x, y, 32, 26, PAL.woodLight, mix(PAL.woodLight, PAL.white, 0.3), PAL.wood);
      r.rect(x + 8, y + 6, 16, 7, rng.pick([PAL.quince, PAL.grass, PAL.gold, 0xf0f0e0, PAL.blossom]));
      r.rect(x + 13, y + 17, 6, 3, PAL.brass);
    }
  r.rect(0, 270, w, 90, PAL.woodLight);
  planks(r, 0, 270, w, 90, rng, { base: PAL.woodLight, dark: PAL.wood, light: 0xb08a60 }, 18);
  // sunbeam
  for (let y = 190; y < h; y++) for (let x = 0; x < w; x++) if (Math.abs(x - 470 + (y - 190) * 0.9) < 70) r.set(x, y, 0xfff4c0, 40);
  return r;
};

const bgRiseRoadDawn: ImageGen = (w, h, rng) => {
  const r = new Raster(w, h);
  r.vgrad(0, 0, w, 160, 0x2a2e48, 0xc89080, 8);
  r.poly([[0, 300], [0, 140], [300, 90], [640, 70], [640, 300]], mix(PAL.greenDark, PAL.soot, 0.5));
  // road winding up
  r.poly([[120, 360], [260, 360], [380, 200], [470, 90], [455, 90], [350, 200]], mix(PAL.stoneDark, PAL.soot, 0.3));
  // the cart with lantern
  r.rect(300, 250, 60, 30, PAL.woodDark);
  r.rect(296, 246, 68, 6, PAL.wood);
  r.circle(310, 284, 8, PAL.sootDark);
  r.circle(350, 284, 8, PAL.sootDark);
  r.circle(370, 240, 3, PAL.lamp);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const d = Math.hypot(x - 370, y - 240) / 90; if (d < 1) r.set(x, y, PAL.lamp, Math.floor((1 - d) * 60)); }
  vignette(r, 170);
  for (let i = 0; i < 40; i++) r.set(rng.int(0, w), rng.int(0, 90), 0xffffff, 90);
  return r;
};

const photoPlaque: ImageGen = (w, h, rng) => {
  const r = new Raster(w, h);
  orchardScene(r, rng);
  // plaque on a low stone wall (names at runtime)
  r.rect(40, 120, w - 80, 70, PAL.stone);
  r.bevel(70, 40, w - 140, 110, 0x9a8a5a, PAL.gold, 0x6a5a3a);
  r.rect(78, 48, w - 156, 94, 0xb8a46a);
  heron(r, w / 2 - 10, 50, 20, 0x6a5a3a);
  // fresh flowers at the base
  for (let i = 0; i < 24; i++) {
    const fx = w / 2 + rng.int(-50, 50),
      fy = 160 + rng.int(-6, 6);
    r.line(fx, fy + 8, fx + rng.int(-2, 2), fy, PAL.grassDark);
    r.circle(fx, fy, 2, rng.pick([PAL.quince, PAL.blossom, 0xffffff, PAL.gold]));
  }
  r.speckle(0, 0, w, h, 0xffffff, 0.003, rng, 120);
  vignette(r, 90);
  return r;
};

const photoSeedPacket: ImageGen = (w, h, rng) => {
  const r = new Raster(w, h);
  r.fill(0xf4ecd0);
  r.outline(0, 0, w, h, 0xc8b88a);
  r.rect(6, 6, w - 12, h * 0.55, PAL.grass);
  for (let i = 0; i < 8; i++) r.circle(rng.int(14, w - 14), rng.int(14, h * 0.5), rng.int(4, 8), PAL.quince);
  heron(r, w / 2 - 12, h * 0.62, 24, PAL.verdigris);
  return r;
};

const bgCartYard: ImageGen = (w, h, rng) => {
  const r = new Raster(w, h);
  r.vgrad(0, 0, w, 200, PAL.night, mix(PAL.nightBlue, PAL.soot, 0.3), 6);
  bricks(r, 0, 120, w, 140, rng, { base: mix(PAL.brickDark, PAL.night, 0.5), dark: PAL.night, light: mix(PAL.brick, PAL.night, 0.5), mortar: PAL.night });
  r.rect(0, 260, w, 100, mix(PAL.soot, PAL.night, 0.4));
  for (let c = 0; c < 3; c++) {
    const x = 60 + c * 190;
    r.rect(x, 210, 120, 50, PAL.woodDark);
    r.rect(x - 4, 206, 128, 6, PAL.wood);
    r.circle(x + 20, 266, 12, PAL.sootDark);
    r.circle(x + 100, 266, 12, PAL.sootDark);
    r.rect(x + 30, 190, 40, 18, mix(PAL.paper, PAL.night, 0.4)); // crates
    r.circle(x + 126, 200, 3, PAL.lamp);
  }
  vignette(r, 180);
  return r;
};

const bgTypewriterDesk: ImageGen = (w, h, rng) => {
  const r = new Raster(w, h);
  planks(r, 0, 0, w, h, rng, { base: mix(PAL.wood, PAL.night, 0.4), dark: PAL.woodDark, light: PAL.wood }, 28);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const d = Math.hypot(x - w / 2, y - 60) / 500;
    if (d < 1) r.set(x, y, PAL.lamp, Math.floor((1 - d) * (1 - d) * 70));
  }
  vignette(r, 170);
  return r;
};

const bgEpilogueWall: ImageGen = (w, h, rng) => {
  const r = new Raster(w, h);
  r.vgrad(0, 0, w, 120, PAL.sky, PAL.skyLight, 6);
  // the Rise, open now, green on top
  r.poly([[0, 120], [180, 70], [420, 60], [640, 80], [640, 120]], PAL.grassDark);
  r.line(470, 120, 520, 66, PAL.stoneLight);
  r.rect(0, 120, w, 120, PAL.stone);
  for (let p = 0; p < 8; p++) {
    const px = 6 + p * 80;
    r.bevel(px, 126, 74, 108, PAL.stoneLight, 0xd0d2cc, PAL.stoneDark);
    for (let y = 134; y < 228; y += 4) r.rect(px + 6, y, 62 - rng.int(0, 20), 1, PAL.stoneDark, 120);
  }
  r.rect(0, 240, w, 26, PAL.stoneDark);
  r.vgrad(0, 266, w, 94, mix(PAL.sky, PAL.cold, 0.5), mix(PAL.cold, PAL.greenDark, 0.3), 6);
  // masons' ladder
  r.rect(330, 150, 2, 90, PAL.wood);
  r.rect(346, 150, 2, 90, PAL.wood);
  for (let y = 154; y < 240; y += 10) r.rect(330, y, 18, 1, PAL.wood);
  for (let i = 0; i < 30; i++) {
    const x = rng.int(10, w - 10);
    r.rect(x, 236, 2, rng.int(6, 14), rng.pick([PAL.quince, PAL.blossom, PAL.gold, PAL.paperLight]));
  }
  return r;
};

// ---------------------------------------------------------------------------
// FX and UI bits
// ---------------------------------------------------------------------------

const fxRain: ImageGen = (w, h) => {
  const r = new Raster(w, h);
  for (let y = 0; y < h; y++) r.set(Math.floor(w / 2), y, PAL.rain, 90 + y * 15);
  return r;
};
const fxLantern: ImageGen = (w, h) => {
  const r = new Raster(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const d = Math.hypot(x - w / 2 + 0.5, y - h / 2 + 0.5) / (w / 2);
    if (d < 1) r.set(x, y, PAL.lamp, Math.floor((1 - d) * 200));
  }
  r.rect(w / 2 - 2, h / 2 - 2, 4, 4, 0xfff0c0);
  return r;
};
const fxInkWear: ImageGen = (w, h, rng) => {
  const r = new Raster(w, h);
  r.speckle(0, 0, w, h, PAL.paper, 0.12, rng);
  for (let i = 0; i < 12; i++) r.ellipse(rng.int(0, w), rng.int(0, h), rng.int(1, 4), rng.int(1, 2), PAL.paper);
  return r;
};
const fxHeronEmblem: ImageGen = (w, h) => {
  const r = new Raster(w, h);
  r.ring(w / 2, h / 2, w / 2 - 1, PAL.verdigris, 2);
  heron(r, w * 0.18, h * 0.12, w * 0.64, PAL.verdigris);
  return r;
};
const fxVignette: ImageGen = (w, h) => {
  const r = new Raster(w, h);
  vignette(r, 200);
  return r;
};
const fxUvGlow: ImageGen = (w, h) => {
  const r = new Raster(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const d = Math.hypot(x - w / 2 + 0.5, y - h / 2 + 0.5) / (w / 2);
    if (d < 1) r.set(x, y, 0x7a4ad0, Math.floor(Math.min(1, (1 - d) * 1.6) * 110));
  }
  return r;
};
const fxLens: ImageGen = (w, h) => {
  const r = new Raster(w, h);
  r.ring(w / 2, h / 2, w / 2 - 1, PAL.brass, 4);
  r.ring(w / 2, h / 2, w / 2 - 5, mix(PAL.brass, PAL.black, 0.4), 1);
  return r;
};
const uiPin: ImageGen = (w, h) => {
  const r = new Raster(w, h);
  r.circle(w / 2, h / 2 - 1, w / 2 - 1, PAL.stampRed);
  r.circle(w / 2 - 1, h / 2 - 2, 1.5, mix(PAL.stampRed, PAL.white, 0.5));
  return r;
};
const uiCard: ImageGen = (w, h, rng) => {
  const r = new Raster(w, h);
  paper(r, rng, { base: 0xf0e8d4, edge: PAL.paperShadow, fibre: PAL.paperShadow });
  r.rect(0, h - 2, w, 2, PAL.paperDark, 120);
  return r;
};
const uiLogo: ImageGen = (w, h) => {
  const r = new Raster(w, h);
  heron(r, 0, 0, Math.min(w, h), PAL.paperShadow);
  return r;
};

// ---------------------------------------------------------------------------

export const IMAGE_GENERATORS: Record<string, ImageGen> = {
  'bg.title': bgTitle,
  'bg.portrait_table': bgPortraitTable,
  'img.portrait_photo': imgPortraitPhoto,
  'img.photo_frame': imgPhotoFrame,
  'fig.family': figFamily,
  'bg.cemetery': bgCemetery,
  'img.headstone': imgHeadstone,
  'fig.mourner': figMourner,
  'bg.home_morning': bgHomeMorning,
  'bg.home_night': bgHomeNight,
  'bg.street': bgStreet,
  'bg.kiosk': bgKiosk,
  'desk.booth': deskBooth,
  'desk.surface': deskSurface,
  'desk.terminal': deskTerminal,
  'desk.binder_closed': deskBinderClosed,
  'desk.binder_open': deskBinderOpen,
  'desk.stamps': deskStamps,
  'desk.stamp_rack': deskStampRack,
  'desk.phone': deskPhone,
  'desk.capsule': deskCapsule,
  'desk.tray': deskTray,
  'desk.tools': deskTools,
  'desk.typewriter': deskTypewriter,
  'doc.form': docForm,
  'doc.slip': docSlip,
  'doc.id': docId,
  'doc.certificate': docCertificate,
  'doc.letter': docLetter,
  'doc.heron': docHeron,
  'doc.heron_watermark': docHeronWatermark,
  'doc.memo': docMemo,
  'doc.carbon': docCarbon,
  'doc.photo': docPhoto,
  'doc.newspaper': docNewspaper,
  'doc.card': docCard,
  'doc.manifest': docManifest,
  'portrait.parts': portraitParts,
  ...Object.fromEntries(Object.keys(NAMED_PORTRAITS).map((id) => [`portrait.${id}`, namedPortrait(id)])),
  'bg.pinboard': bgPinboard,
  'bg.archive': bgArchive,
  'bg.fiche_reader': bgFicheReader,
  'bg.wall_night': bgWallNight,
  'img.wall_panel': imgWallPanel,
  'bg.map_table': bgMapTable,
  'img.map_paper': imgMapPaper,
  'bg.orchard_square': bgOrchardSquare,
  'bg.gate_nine': bgGateNine,
  'bg.seed_room': bgSeedRoom,
  'bg.canal_lock': bgCanalLock,
  'bg.st_ides': bgStIdes,
  'bg.rise_road_dawn': bgRiseRoadDawn,
  'photo.plaque': photoPlaque,
  'photo.seed_packet': photoSeedPacket,
  'bg.cart_yard': bgCartYard,
  'bg.typewriter_desk': bgTypewriterDesk,
  'bg.epilogue_wall': bgEpilogueWall,
  'fx.rain': fxRain,
  'fx.lantern': fxLantern,
  'fx.ink_wear': fxInkWear,
  'fx.heron_emblem': fxHeronEmblem,
  'fx.vignette': fxVignette,
  'fx.uv_glow': fxUvGlow,
  'fx.lens': fxLens,
  'ui.pin': uiPin,
  'ui.card': uiCard,
  'ui.logo': uiLogo,
};

/** Fallback for manifest entries without a generator: a labelled-looking neutral box. */
export const fallbackImage: ImageGen = (w, h, rng) => {
  const r = new Raster(w, h);
  paper(r, rng, { base: PAL.paperShadow, edge: PAL.paperDark, fibre: PAL.paperDark });
  r.line(0, 0, w - 1, h - 1, PAL.inkFaded);
  r.line(w - 1, 0, 0, h - 1, PAL.inkFaded);
  return r;
};
