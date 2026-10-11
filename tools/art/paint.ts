/**
 * Reusable painting motifs for placeholder art (bricks, planks, skies, people, trees, stones…).
 */
import { Raster } from './raster';
import { Rng } from '../../src/sim/rng/rng';
import { PAL, mix } from '../../src/ui/palette';

export function bricks(
  r: Raster,
  x: number,
  y: number,
  w: number,
  h: number,
  rng: Rng,
  c: { base: number; dark: number; light: number; mortar: number } = {
    base: PAL.brick,
    dark: PAL.brickDark,
    light: PAL.brickLight,
    mortar: PAL.soot,
  },
  bw = 12,
  bh = 5,
): void {
  r.rect(x, y, w, h, c.mortar);
  for (let row = 0; row * bh < h; row++) {
    const off = row % 2 ? Math.floor(bw / 2) : 0;
    for (let col = -1; col * bw < w + bw; col++) {
      const bx = x + col * bw + off;
      const by = y + row * bh;
      const shade = rng.next();
      const color = shade < 0.15 ? c.dark : shade > 0.85 ? c.light : c.base;
      const x0 = Math.max(x, bx),
        x1 = Math.min(x + w, bx + bw - 1);
      const y1 = Math.min(y + h, by + bh - 1);
      if (x1 > x0 && y1 > by) {
        r.rect(x0, by, x1 - x0, y1 - by, color);
        if (rng.chance(0.3)) r.set(x0 + rng.int(0, Math.max(0, x1 - x0 - 1)), by + rng.int(0, Math.max(0, y1 - by - 1)), c.dark);
      }
    }
  }
}

export function planks(
  r: Raster,
  x: number,
  y: number,
  w: number,
  h: number,
  rng: Rng,
  c: { base: number; dark: number; light: number } = { base: PAL.wood, dark: PAL.woodDark, light: PAL.woodLight },
  plank = 18,
  horizontal = true,
): void {
  r.rect(x, y, w, h, c.base);
  if (horizontal) {
    for (let py = y; py < y + h; py += plank) {
      r.rect(x, py, w, 1, c.dark);
      // grain lines
      for (let k = 0; k < 4; k++) {
        const gy = py + rng.int(2, plank - 2);
        let gx = x + rng.int(0, 40);
        while (gx < x + w) {
          const len = rng.int(20, 80);
          r.rect(gx, gy, Math.min(len, x + w - gx), 1, rng.chance(0.5) ? mix(c.base, c.dark, 0.5) : mix(c.base, c.light, 0.4));
          gx += len + rng.int(10, 60);
        }
      }
      // knots and seams
      if (rng.chance(0.5)) r.ellipse(x + rng.int(10, w - 10), py + plank / 2, 3, 1.5, c.dark);
      for (let sx = x + rng.int(60, 200); sx < x + w; sx += rng.int(150, 320)) r.rect(sx, py, 1, plank, c.dark);
    }
  } else {
    for (let px = x; px < x + w; px += plank) {
      r.rect(px, y, 1, h, c.dark);
      for (let k = 0; k < 3; k++) {
        const gx = px + rng.int(2, plank - 2);
        let gy = y + rng.int(0, 30);
        while (gy < y + h) {
          const len = rng.int(15, 60);
          r.rect(gx, gy, 1, Math.min(len, y + h - gy), mix(c.base, c.dark, 0.45));
          gy += len + rng.int(10, 40);
        }
      }
    }
  }
}

/** A row of terrace houses (roofline + chimneys + windows) as a silhouette band. */
export function terraces(
  r: Raster,
  baseY: number,
  rng: Rng,
  c: { wall: number; roof: number; window: number; lit: number; chimney: number },
  opts: { minH?: number; maxH?: number; litChance?: number } = {},
): void {
  let x = -rng.int(0, 20);
  while (x < r.w) {
    const w = rng.int(40, 70);
    const hgt = rng.int(opts.minH ?? 50, opts.maxH ?? 90);
    const top = baseY - hgt;
    r.rect(x, top, w, hgt, c.wall);
    // roof
    r.poly(
      [
        [x - 2, top + 1],
        [x + w + 2, top + 1],
        [x + w - 6, top - 10],
        [x + 6, top - 10],
      ],
      c.roof,
    );
    // chimneys
    for (let k = 0; k < rng.int(1, 2); k++) {
      const cx = x + rng.int(6, w - 12);
      r.rect(cx, top - 18, 6, 10, c.chimney);
      r.rect(cx - 1, top - 19, 8, 2, c.chimney);
    }
    // windows
    for (let wy = top + 8; wy < baseY - 14; wy += 18) {
      for (let wx = x + 6; wx < x + w - 10; wx += 16) {
        const lit = rng.chance(opts.litChance ?? 0.12);
        r.rect(wx, wy, 8, 10, lit ? c.lit : c.window);
        r.rect(wx + 3, wy, 1, 10, c.wall);
        r.rect(wx, wy + 4, 8, 1, c.wall);
      }
    }
    x += w;
  }
}

export function smoke(r: Raster, x: number, y: number, rng: Rng, color: number, a = 90): void {
  let cx = x,
    cy = y;
  for (let i = 0; i < 14; i++) {
    r.ellipse(cx, cy, 3 + i * 0.7, 2 + i * 0.5, color, Math.max(10, a - i * 6));
    cx += rng.float(1, 3);
    cy -= rng.float(2, 4);
  }
}

/** A simple standing figure. footY is the ground line. */
export function person(
  r: Raster,
  cx: number,
  footY: number,
  height: number,
  color: number,
  o: { hat?: boolean; dress?: boolean; child?: boolean; cap?: boolean; coatColor?: number; armOut?: number } = {},
): void {
  const head = Math.max(3, Math.round(height * (o.child ? 0.15 : 0.12)));
  const bodyTop = footY - height + head * 2;
  const shoulder = Math.max(4, Math.round(height * 0.14));
  const coat = o.coatColor ?? color;
  // legs
  const legTop = footY - Math.round(height * 0.42);
  if (!o.dress) {
    r.rect(cx - shoulder * 0.55, legTop, Math.max(2, shoulder * 0.45), footY - legTop, color);
    r.rect(cx + shoulder * 0.1, legTop, Math.max(2, shoulder * 0.45), footY - legTop, color);
  } else {
    r.rect(cx - shoulder * 0.4, footY - Math.round(height * 0.15), 2, Math.round(height * 0.15), color);
    r.rect(cx + shoulder * 0.2, footY - Math.round(height * 0.15), 2, Math.round(height * 0.15), color);
  }
  // body / coat / dress
  const bodyBottom = o.dress ? footY - Math.round(height * 0.14) : legTop + 2;
  r.poly(
    [
      [cx - shoulder, bodyTop],
      [cx + shoulder, bodyTop],
      [cx + shoulder * (o.dress ? 1.5 : 1.1), bodyBottom],
      [cx - shoulder * (o.dress ? 1.5 : 1.1), bodyBottom],
    ],
    coat,
  );
  // arms
  r.rect(cx - shoulder - 2, bodyTop + 1, 2, Math.round(height * 0.33), coat);
  r.rect(cx + shoulder, bodyTop + 1, 2, Math.round(height * 0.33), coat);
  if (o.armOut) r.line(cx + shoulder + 1, bodyTop + 3, cx + shoulder + o.armOut, bodyTop + Math.round(height * 0.2), coat);
  // neck + head
  r.rect(cx - 1, bodyTop - 2, 3, 3, color);
  r.circle(cx + 0.5, bodyTop - head, head, color);
  if (o.hat) {
    r.rect(cx - head - 2, bodyTop - head * 2 + 1, head * 2 + 5, 2, color);
    r.rect(cx - head + 1, bodyTop - head * 2 - 3, head * 2 - 1, 4, color);
  }
  if (o.cap) r.rect(cx - head, bodyTop - head * 2 + 1, head * 2 + 3, 2, color);
}

export function tree(r: Raster, x: number, footY: number, h: number, trunk: number, leaves: number | null, rng: Rng): void {
  r.rect(x - 2, footY - h * 0.5, 4, h * 0.5, trunk);
  if (leaves === null) {
    // bare branches
    const branch = (bx: number, by: number, len: number, ang: number, depth: number) => {
      const ex = bx + Math.cos(ang) * len,
        ey = by - Math.sin(ang) * len;
      r.line(bx, by, ex, ey, trunk);
      if (depth > 0) {
        branch(ex, ey, len * 0.7, ang + rng.float(0.2, 0.6), depth - 1);
        branch(ex, ey, len * 0.7, ang - rng.float(0.2, 0.6), depth - 1);
      }
    };
    branch(x, footY - h * 0.5, h * 0.3, Math.PI / 2, 4);
    return;
  }
  const cy = footY - h * 0.65;
  for (let i = 0; i < 9; i++) {
    r.circle(x + rng.float(-h * 0.25, h * 0.25), cy + rng.float(-h * 0.2, h * 0.15), h * rng.float(0.14, 0.22), leaves);
  }
  for (let i = 0; i < 20; i++) r.set(x + rng.float(-h * 0.3, h * 0.3), cy + rng.float(-h * 0.3, h * 0.2), mix(leaves, PAL.white, 0.25));
}

export function headstoneShape(r: Raster, x: number, y: number, w: number, h: number, c: { base: number; dark: number; light: number }): void {
  const rad = Math.floor(w / 2);
  r.rect(x, y + rad, w, h - rad, c.base);
  r.ellipse(x + w / 2, y + rad, w / 2, rad, c.base);
  // bevel shading
  r.rect(x, y + rad, 2, h - rad, c.light);
  r.rect(x + w - 2, y + rad, 2, h - rad, c.dark);
}

/** Paper with fibres, slight edge darkening and optional ruled lines. */
export function paper(
  r: Raster,
  rng: Rng,
  c: { base: number; edge: number; fibre: number } = { base: PAL.paper, edge: PAL.paperShadow, fibre: PAL.paperDark },
  o: { ruled?: number; ruleColor?: number; margin?: number; marginColor?: number; deckle?: boolean } = {},
): void {
  r.fill(c.base);
  r.speckle(0, 0, r.w, r.h, c.fibre, 0.02, rng, 70);
  r.speckle(0, 0, r.w, r.h, PAL.paperLight, 0.02, rng, 90);
  // darker edges
  for (let i = 0; i < 3; i++) {
    const a = 60 - i * 18;
    r.rect(i, i, r.w - i * 2, 1, c.edge, a);
    r.rect(i, r.h - 1 - i, r.w - i * 2, 1, c.edge, a);
    r.rect(i, i, 1, r.h - i * 2, c.edge, a);
    r.rect(r.w - 1 - i, i, 1, r.h - i * 2, c.edge, a);
  }
  if (o.ruled) for (let y = o.ruled * 2; y < r.h - 6; y += o.ruled) r.rect(6, y, r.w - 12, 1, o.ruleColor ?? PAL.inkFaded, 50);
  if (o.margin) r.rect(o.margin, 0, 1, r.h, o.marginColor ?? PAL.stampRed, 90);
  if (o.deckle) {
    for (let x = 0; x < r.w; x++) {
      if (rng.chance(0.35)) r.set(x, 0, 0, 0);
      if (rng.chance(0.35)) r.set(x, r.h - 1, 0, 0);
    }
  }
}

/** A heron silhouette (Upper Ostrel's emblem), roughly fitting w×h. */
export function heron(r: Raster, x: number, y: number, s: number, color: number, a = 255): void {
  const P = (px: number, py: number): [number, number] => [x + px * s, y + py * s];
  // body
  r.poly([P(0.3, 0.45), P(0.75, 0.4), P(0.85, 0.55), P(0.4, 0.6)], color, a);
  // tail
  r.poly([P(0.75, 0.4), P(0.98, 0.5), P(0.85, 0.55)], color, a);
  // neck (S-curve)
  r.line(...P(0.35, 0.47), ...P(0.25, 0.3), color, a);
  r.line(...P(0.25, 0.3), ...P(0.32, 0.15), color, a);
  r.line(...P(0.36, 0.47), ...P(0.26, 0.3), color, a);
  r.line(...P(0.26, 0.3), ...P(0.33, 0.15), color, a);
  // head + beak
  r.circle(...P(0.33, 0.13), Math.max(1, s * 0.04), color, a);
  r.line(...P(0.35, 0.13), ...P(0.08, 0.18), color, a);
  // legs
  r.line(...P(0.55, 0.58), ...P(0.52, 0.95), color, a);
  r.line(...P(0.6, 0.58), ...P(0.62, 0.95), color, a);
}

export function vignette(r: Raster, strength = 140): void {
  const cx = r.w / 2,
    cy = r.h / 2;
  const maxD = Math.hypot(cx, cy);
  for (let y = 0; y < r.h; y++)
    for (let x = 0; x < r.w; x++) {
      const d = Math.hypot(x - cx, y - cy) / maxD;
      const a = Math.max(0, (d - 0.55) / 0.45);
      if (a > 0) r.set(x, y, 0x000000, Math.floor(a * a * strength));
    }
}
