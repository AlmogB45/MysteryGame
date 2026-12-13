/**
 * Round 11 (docs/ROUND11.md): the Ostrel cemetery and the family's headstone, brought up to the finish of the
 * rooms. Everything the Cemetery scene draws over keeps its place (src/scenes/Cemetery.ts):
 *   bg.cemetery (640×360) — the centre (x 180..470, y 150..360) left clear for the headstone (drawn at
 *            196,150), the mourner stands at x ≈ 480 with his feet at 352.
 *   img.headstone (250×200) — the stone's face (names engraved at runtime, centred on x 125, from y ≈ 46,
 *            no wider than 168) stays plain dressed granite; the carving and weathering keep to the border.
 */
import { Raster } from './raster';
import { Rng } from '../../src/sim/rng/rng';
import { PAL, mix } from '../../src/ui/palette';
import { heron, tree, vignette } from './paint';
import { glow } from './rooms';

const FOG = 0x9aa0a6;
const WET = 0x2c3236;

/** A headstone in the rows: rounded, square, a cross, an obelisk, or leaning; weathered and wet. */
function stone(r: Raster, x: number, foot: number, s: number, kind: number, rng: Rng, tone: number, lean = 0): void {
  const w = Math.max(4, Math.round(12 * s)),
    h = Math.max(6, Math.round(22 * s));
  const base = mix(PAL.stoneDark, PAL.stone, tone);
  const dark = mix(PAL.coldDark, base, 0.35);
  const light = mix(base, PAL.stoneLight, 0.55);
  const top = foot - h;
  const sh = (yy: number) => Math.round(lean * (foot - yy));
  // its shadow on the wet grass, and a darker wet ring at its foot
  r.ellipse(x + w / 2 + 2, foot + 1, w * 0.7, Math.max(1, s * 1.6), WET, 110);
  if (kind === 2) {
    // a cross
    const t = Math.max(2, Math.round(w * 0.32));
    for (let yy = top; yy < foot; yy++) r.rect(x + w / 2 - t / 2 + sh(yy), yy, t, 1, base);
    r.rect(x + sh(top + h * 0.3), top + Math.round(h * 0.22), w, t, base);
    r.rect(x + w / 2 - t / 2 + sh(top), top, 1, h, light, 160);
  } else if (kind === 3) {
    // an obelisk on a little plinth
    r.rect(x - 1, foot - Math.round(h * 0.18), w + 2, Math.round(h * 0.18), dark);
    r.poly([[x + 1, foot - h * 0.18], [x + w - 1, foot - h * 0.18], [x + w * 0.62, top - h * 0.5], [x + w * 0.38, top - h * 0.5]], base);
    r.poly([[x + w * 0.38, top - h * 0.5], [x + w * 0.62, top - h * 0.5], [x + w / 2, top - h * 0.7]], light);
    r.line(x + 1, foot - h * 0.18, x + w * 0.38, top - h * 0.5, light, 150);
  } else {
    const rad = kind === 1 ? 0 : Math.floor(w / 2);
    for (let yy = top + rad; yy < foot; yy++) r.rect(x + sh(yy), yy, w, 1, base);
    if (rad) r.ellipse(x + w / 2 + sh(top + rad), top + rad, w / 2, rad, base);
    else r.rect(x + sh(top) - 1, top - 1, w + 2, 2, dark);
    // lit left edge (the light is from the west, over the Rise), dark right edge
    for (let yy = top + rad; yy < foot; yy++) {
      r.set(x + sh(yy), yy, light, 200);
      r.set(x + w - 1 + sh(yy), yy, dark, 220);
    }
    // weathering: a few rain-streaks down the face, lichen
    for (let i = 0; i < Math.ceil(w / 4); i++) {
      const sx = x + rng.int(2, Math.max(2, w - 3));
      r.line(sx + sh(top + rad), top + rad + 1, sx + sh(foot), top + rad + rng.int(2, Math.max(3, h - rad)), dark, 70);
    }
    if (s > 0.8 && rng.chance(0.6)) r.speckle(x + 1, foot - Math.round(h * 0.35), w - 2, Math.round(h * 0.3), 0x8a8a4a, 0.18, rng, 150);
  }
  // grass grown up round its foot
  for (let i = 0; i < w + 4; i++) if (rng.chance(0.6)) r.line(x - 2 + i, foot + 1, x - 2 + i + rng.int(-1, 1), foot - rng.int(1, Math.max(2, Math.round(3 * s))), mix(PAL.greenDark, PAL.green, rng.float(0, 0.5)), 220);
}

/** A yew: a dark, close, soft cone. */
function yew(r: Raster, x: number, foot: number, h: number, rng: Rng): void {
  const c = mix(0x1e2a22, PAL.coldDark, 0.3);
  for (let i = 0; i < 26; i++) {
    const t = i / 25;
    const yy = foot - h * t;
    const rw = (1 - t) * h * 0.24 + 2;
    r.ellipse(x + rng.float(-1.5, 1.5), yy, rw, h * 0.07, c);
  }
  for (let i = 0; i < 40; i++) r.set(x + rng.int(-h * 0.2, h * 0.2), foot - rng.int(4, h - 6), mix(c, PAL.green, 0.3), 180);
  r.rect(x - 1, foot - 3, 3, 4, 0x1a1612);
}

export function paintCemetery(w: number, h: number, rng: Rng): Raster {
  const r = new Raster(w, h);
  // ---- sky: low, layered overcast, a little paler toward the horizon
  r.vgrad(0, 0, w, 190, 0x2a3038, mix(PAL.coldLight, FOG, 0.5), 12);
  for (let i = 0; i < 22; i++) {
    const cy = rng.int(10, 120);
    glow(r, rng.int(-40, w + 40), cy, rng.int(60, 160), rng.int(10, 24), cy < 60 ? 0x20262e : 0x6a7078, rng.int(40, 90));
  }
  // ---- the Rise in fog: three layers, the far one with the ghost of roofs on its crest
  r.poly([[0, 150], [90, 118], [220, 96], [330, 88], [430, 94], [560, 108], [640, 116], [640, 190], [0, 190]], mix(PAL.cold, FOG, 0.55));
  // the ghost of roofs on the crest: pitched, uneven, barely there in the fog
  for (let x = 262; x < 410; x += rng.int(9, 16)) {
    const ry = 91 - Math.round(Math.sin(((x - 250) / 170) * Math.PI) * 4);
    const rw = rng.int(6, 11),
      rh = rng.int(2, 4);
    r.poly([[x, ry], [x + rw / 2, ry - rh], [x + rw, ry]], mix(PAL.cold, FOG, 0.35), 90);
    if (rng.chance(0.3)) r.rect(x + 2, ry - rh - 2, 1, 3, mix(PAL.cold, FOG, 0.3), 80);
  }
  r.poly([[0, 168], [140, 140], [300, 132], [460, 138], [640, 150], [640, 195], [0, 195]], mix(PAL.cold, FOG, 0.3));
  // a mist band lying along the valley
  for (let x = 0; x < w; x += 4) r.rect(x, 150 + Math.round(Math.sin(x / 40) * 3), 4, 14, FOG, 70);
  // ---- the cemetery wall: dressed stone, coping, a gate of iron rails with a lamp-less post either side
  const wallY = 172;
  r.rect(0, wallY, w, 24, mix(PAL.stoneDark, PAL.coldDark, 0.25));
  for (let row = 0; row < 3; row++)
    for (let x = (row % 2) * 9 - 9; x < w; x += 18) {
      const by = wallY + 2 + row * 7;
      r.rect(x + 1, by, 16, 6, mix(PAL.stoneDark, PAL.stone, rng.float(0.1, 0.4)));
      r.rect(x + 1, by, 16, 1, PAL.stoneLight, 60);
    }
  r.rect(0, wallY - 3, w, 4, PAL.stone);
  r.rect(0, wallY - 3, w, 1, PAL.stoneLight, 150);
  // the gate, left of centre
  const gx = 96;
  r.rect(gx - 6, wallY - 16, 8, 40, PAL.stoneDark);
  r.rect(gx + 46, wallY - 16, 8, 40, PAL.stoneDark);
  r.rect(gx - 7, wallY - 18, 10, 3, PAL.stone);
  r.rect(gx + 45, wallY - 18, 10, 3, PAL.stone);
  r.rect(gx + 2, wallY - 3, 44, 27, mix(PAL.cold, FOG, 0.3));
  for (let x = gx + 4; x < gx + 46; x += 4) {
    r.rect(x, wallY - 8 - Math.round(Math.sin(((x - gx) / 46) * Math.PI) * 5), 1, 34, 0x1c1e22);
    r.set(x, wallY - 9 - Math.round(Math.sin(((x - gx) / 46) * Math.PI) * 5), 0x1c1e22);
  }
  r.rect(gx + 2, wallY + 4, 44, 1, 0x1c1e22);
  r.rect(gx + 2, wallY + 16, 44, 1, 0x1c1e22);
  // ---- trees: yews by the wall, and the bare tree on the right
  yew(r, 30, wallY + 22, 70, rng);
  yew(r, 176, wallY + 20, 52, rng);
  yew(r, 612, wallY + 22, 64, rng);
  tree(r, 560, 252, 160, 0x262a2e, null, rng);
  // ---- the ground: wet grass, darker toward us
  r.vgrad(0, wallY + 22, w, h - wallY - 22, mix(PAL.greenDark, PAL.cold, 0.45), mix(PAL.greenDark, 0x1a2018, 0.55), 10);
  for (let i = 0; i < 2600; i++) {
    const y = rng.int(wallY + 24, h);
    const x = rng.int(0, w);
    const k = (y - wallY) / (h - wallY);
    r.line(x, y, x + rng.int(-1, 1), y - Math.round(1 + k * 3), mix(PAL.greenDark, PAL.green, rng.float(0.1, 0.7)), Math.round(90 + k * 100));
  }
  // a gravel path from the gate, widening toward us, that stops at the family's grave
  r.poly([[gx + 14, wallY + 23], [gx + 34, wallY + 23], [250, 300], [196, 300]], mix(PAL.stone, PAL.coldDark, 0.45), 200);
  r.speckle(gx, wallY + 24, 200, 80, PAL.stoneLight, 0.05, rng, 90);
  // ---- the rows of stones, receding; the middle kept clear for his stone
  const kinds = [0, 0, 0, 1, 1, 2, 3];
  for (let row = 0; row < 5; row++) {
    const foot = wallY + 34 + row * 22;
    const s = 0.45 + row * 0.2;
    for (let x = rng.int(-12, 14); x < w; x += Math.floor(36 * s) + rng.int(4, 24)) {
      if (row >= 1 && x > 184 - 10 * s && x < 470) continue;
      if (row === 0 && x > gx - 12 && x < gx + 56) continue;
      stone(r, x, foot, s, kinds[rng.int(0, kinds.length - 1)]!, rng, 0.35 + row * 0.1 + rng.float(-0.1, 0.1), rng.chance(0.18) ? rng.float(-0.12, 0.12) : 0);
      // a jar of flowers at the odd stone, long dead
      if (row >= 3 && rng.chance(0.2)) {
        r.rect(x + 2, foot - 3, 3, 3, 0x6a7478, 200);
        r.line(x + 3, foot - 3, x + 2, foot - 8, 0x4a4a34);
        r.set(x + 2, foot - 9, 0x7a6a3a);
      }
    }
  }
  // ---- puddles holding the sky
  for (let i = 0; i < 9; i++) {
    const px = rng.int(0, w),
      py = rng.int(300, 356),
      pw = rng.int(14, 38);
    if (px > 180 && px < 470 && py < 345) continue;
    r.ellipse(px, py, pw, 2, mix(PAL.coldLight, FOG, 0.4), 150);
    r.ellipse(px - pw * 0.3, py, pw * 0.4, 1, 0xc8ccd0, 120);
  }
  // ---- rain haze and a low mist over the near stones
  for (let i = 0; i < 1100; i++) {
    const x = rng.int(0, w),
      y = rng.int(0, h);
    r.line(x, y, x - 1, y + rng.int(4, 7), PAL.rain, rng.int(30, 70));
  }
  for (let x = 0; x < w; x += 6) glow(r, x, 236 + Math.sin(x / 55) * 6, 40, 10, FOG, 40);
  vignette(r, 170);
  return r;
}

export function paintHeadstone(w: number, h: number, rng: Rng): Raster {
  const r = new Raster(w, h);
  const granite = mix(PAL.stone, 0x8c8a84, 0.5);
  const dark = mix(PAL.stoneDark, PAL.coldDark, 0.3);
  const light = PAL.stoneLight;
  // ---- the plinth: two steps, bevelled, wet on top
  r.rect(0, h - 12, w, 12, mix(PAL.stoneDark, PAL.coldDark, 0.2));
  r.rect(0, h - 12, w, 2, light, 170);
  r.rect(8, h - 20, w - 16, 9, PAL.stoneDark);
  r.rect(8, h - 20, w - 16, 2, light, 190);
  r.rect(w - 10, h - 20, 2, 9, dark);
  // ---- the stone: shoulders and a round arch, its face dressed flat
  const x0 = 18,
    x1 = w - 18,
    sw = x1 - x0,
    top = 4,
    rad = Math.floor(sw / 2);
  const faceBottom = h - 20;
  r.rect(x0, top + rad, sw, faceBottom - top - rad, granite);
  r.ellipse(x0 + rad, top + rad, rad, rad, granite);
  // granite grain: three tones, fine
  for (let y = top; y < faceBottom; y++)
    for (let x = x0; x < x1; x++) {
      const inside = y >= top + rad || Math.hypot(x - (x0 + rad), y - (top + rad)) <= rad - 0.5;
      if (!inside) continue;
      // finer where the names are cut, so the letters read
      const face = x > x0 + 26 && x < x1 - 26 && y > top + 38 && y < faceBottom - 16;
      const n = rng.float(0, 1) * (face ? 1.8 : 1);
      if (n < 0.035) r.set(x, y, dark, face ? 80 : 120);
      else if (n < 0.06) r.set(x, y, light, face ? 70 : 110);
      else if (n < 0.07) r.set(x, y, 0x6a6660, 140);
    }
  // ---- carved border: a double line following the arch and the sides
  const inset = 7;
  const ringR = rad - inset;
  for (const [off, c, a] of [[0, dark, 230], [1, light, 140], [4, dark, 150], [5, light, 90]] as [number, number, number][]) {
    const rr = ringR - off;
    for (let t = Math.PI; t <= Math.PI * 2; t += 0.004) r.set(Math.round(x0 + rad + Math.cos(t) * rr), Math.round(top + rad + Math.sin(t) * rr), c, a);
    r.rect(x0 + inset + off, top + rad, 1, faceBottom - top - rad - inset - off, c, a);
    r.rect(x1 - inset - 1 - off, top + rad, 1, faceBottom - top - rad - inset - off, c, a);
    r.rect(x0 + inset + off, faceBottom - inset - 1 - off, sw - inset * 2 - off * 2, 1, c, a);
  }
  // ---- a small carved heron in the arch, beak up the hill (nobody who ordered the stone chose it)
  const hx = w / 2 - 11,
    hy = top + 14;
  heron(r, hx + 1, hy + 1, 22, light, 150);
  heron(r, hx, hy, 22, dark, 220);
  // ---- weather: lit left edge and wet top, a darker right side, rain run-off from the shoulders
  for (let y = top + rad; y < faceBottom; y++) {
    r.rect(x0, y, 2, 1, light, 200);
    r.rect(x1 - 3, y, 3, 1, dark, 200);
  }
  for (let t = Math.PI; t <= Math.PI * 1.5; t += 0.004) r.set(Math.round(x0 + rad + Math.cos(t) * (rad - 1)), Math.round(top + rad + Math.sin(t) * (rad - 1)), light, 210);
  for (let t = Math.PI * 1.5; t <= Math.PI * 2; t += 0.004) r.set(Math.round(x0 + rad + Math.cos(t) * (rad - 1)), Math.round(top + rad + Math.sin(t) * (rad - 1)), dark, 200);
  for (let i = 0; i < 14; i++) {
    const sx = rng.chance(0.5) ? x0 + rng.int(2, 22) : x1 - rng.int(3, 24);
    const sy = top + rad + rng.int(-10, 20);
    r.line(sx, Math.max(top + 8, sy), sx + rng.int(-1, 1), sy + rng.int(20, 70), dark, rng.int(40, 80));
  }
  // lichen: yellow-grey and rust, on the shoulders and the lower corners, never on the face
  const lichen = (cx: number, cy: number, n: number) => {
    for (let i = 0; i < n; i++) {
      const lx = cx + rng.int(-7, 7),
        ly = cy + rng.int(-5, 5);
      r.set(lx, ly, rng.chance(0.7) ? 0xa8a46a : 0x9a6a42, rng.int(120, 220));
    }
  };
  lichen(x0 + 12, top + rad - 18, 60);
  lichen(x1 - 14, top + rad - 10, 45);
  lichen(x0 + 9, faceBottom - 10, 55);
  lichen(x1 - 10, faceBottom - 14, 40);
  // a chip off the right shoulder
  r.poly([[x1 - 22, top + 32], [x1 - 14, top + 30], [x1 - 16, top + 38]], mix(granite, light, 0.4));
  // moss creeping up from the plinth
  for (let i = 0; i < 160; i++) r.set(rng.int(x0, x1), faceBottom - rng.int(0, Math.max(1, rng.int(0, 9))), mix(PAL.greenDark, PAL.green, rng.float(0, 0.6)), rng.int(150, 240));
  // ---- at its foot, a jam jar of last year's flowers, gone brown
  const jx = x1 - 36;
  r.rect(jx, h - 30, 9, 10, 0x8a949a, 170);
  r.rect(jx, h - 30, 9, 1, 0xd0d4d8, 200);
  for (let i = 0; i < 5; i++) {
    const sx = jx + 2 + i * 1.4;
    r.line(Math.round(sx), h - 30, Math.round(sx + rng.int(-4, 4)), h - 30 - rng.int(9, 16), 0x5a5238);
    r.circle(Math.round(sx + rng.int(-4, 4)), h - 30 - rng.int(14, 17), 1.4, 0x6a4a2a);
  }
  return r;
}

/**
 * fig.mourner (40×100): the clerk from behind, at the grave. A long overcoat with the collar up, a belt, the
 * hat brim wet; head a little bowed; daffodils held low in his left hand, the only warm thing in the scene.
 */
export function paintMourner(w: number, h: number): Raster {
  const r = new Raster(w, h);
  const cx = Math.round(w / 2) - 2;
  const coat = 0x23262a,
    coatLit = 0x4a5058,
    coatDark = 0x15171a,
    hat = 0x141518;
  const foot = h - 1;
  // boots and trouser hems under the coat
  r.rect(cx - 6, foot - 5, 5, 5, 0x101112);
  r.rect(cx + 2, foot - 5, 5, 5, 0x101112);
  r.rect(cx - 6, foot - 16, 4, 11, 0x1c1e22);
  r.rect(cx + 2, foot - 16, 4, 11, 0x1c1e22);
  // the coat: shoulders slightly forward, a long skirt to the shins, the vent at the back
  const shoulderY = 26;
  r.poly([[cx - 10, shoulderY], [cx + 10, shoulderY], [cx + 12, foot - 14], [cx - 12, foot - 14]], coat);
  r.poly([[cx - 11, shoulderY + 2], [cx - 10, shoulderY], [cx - 12, foot - 14], [cx - 13, foot - 15]], coatLit, 200);
  r.rect(cx, shoulderY + 34, 1, foot - 14 - shoulderY - 34, coatDark);
  // belt
  r.rect(cx - 11, shoulderY + 24, 23, 2, coatDark);
  // arms: right hangs, left holds the flowers forward and low
  r.rect(cx + 10, shoulderY + 2, 3, 26, coat);
  r.rect(cx - 13, shoulderY + 2, 3, 24, coat);
  r.rect(cx - 14, shoulderY + 2, 1, 22, coatLit, 200);
  // collar turned up, a scarf end showing
  r.rect(cx - 7, shoulderY - 4, 14, 5, coat);
  r.rect(cx - 7, shoulderY - 4, 2, 5, coatLit, 180);
  r.rect(cx + 4, shoulderY - 1, 3, 9, 0x4a3a34);
  // head, a little bowed: the back of the neck and the hat
  r.circle(cx + 0.5, shoulderY - 8, 5, 0x1e1c1a);
  r.rect(cx - 4, shoulderY - 6, 9, 3, 0x2a2622);
  r.rect(cx - 9, shoulderY - 12, 19, 2, hat);
  r.rect(cx - 5, shoulderY - 18, 11, 7, hat);
  r.rect(cx - 5, shoulderY - 13, 11, 1, 0x3a3030);
  // rain beaded along the brim, a wet sheen on the shoulders
  for (const x of [cx - 8, cx - 4, cx + 1, cx + 6, cx + 9]) r.set(x, shoulderY - 13, 0xb8c0c8, 170);
  r.rect(cx - 9, shoulderY, 6, 1, 0x7a828a, 140);
  // daffodils, held low at his left hand: stems, trumpets, a paper twist
  const hx = cx - 13,
    hy = shoulderY + 26;
  r.poly([[hx - 2, hy - 1], [hx + 3, hy - 1], [hx + 1, hy + 6]], 0xb8ae96);
  for (const [dx, dy] of [[-4, -9], [-1, -11], [2, -8], [-6, -6]] as [number, number][]) {
    r.line(hx, hy, hx + dx, hy + dy, 0x4a6a3a);
    r.circle(hx + dx, hy + dy - 1, 1.8, 0xd8b440);
    r.set(hx + dx, hy + dy - 1, 0xe8902a);
  }
  return r;
}
