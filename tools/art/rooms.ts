/**
 * The finished-look painters for the rooms the player sees every day: the flat at 14 Cinder Lane (morning
 * and night share one layout), Coalgate on the walk to work, and the Murmur kiosk (on the street and its
 * screen housing). Every object a scene makes clickable stays where the scene expects it:
 *   flat   — window 56..174 × 46..176 (glass 60..170 × 50..170), cork-board wall 238..334 × 40..114,
 *            table top y 190 (journal 236..280, household book 286..386, tin 386..434, letter desk 440..484),
 *            wireless 526..596 × 66..104 on a shelf at y 100, door 560..630 × 118..246, mat y 250..262,
 *            bed 0..140 × 262..360.
 *   street — poster wall 270..390 × 120..220, the Rise 470..540 × 80..150, kiosk 440..524 × 130..254,
 *            chalk heron 200..240 × 116..172, queue foot y 268 at x 30..140, grey coat 574..604 × 200..270.
 *   kiosk  — screen area (30,26)-(610,334).
 */
import { Raster } from './raster';
import { Rng } from '../../src/sim/rng/rng';
import { PAL, mix } from '../../src/ui/palette';
import { bricks, planks, smoke, vignette } from './paint';

// ---------------------------------------------------------------------------
// Light and shade
// ---------------------------------------------------------------------------

/** A soft radial pool of light (or shadow): alpha falls off with the square of the distance. */
export function glow(r: Raster, cx: number, cy: number, rx: number, ry: number, c: number, maxA: number, x0 = 0, y0 = 0, x1 = r.w, y1 = r.h): void {
  const xa = Math.max(x0, Math.floor(cx - rx)),
    xb = Math.min(x1, Math.ceil(cx + rx));
  const ya = Math.max(y0, Math.floor(cy - ry)),
    yb = Math.min(y1, Math.ceil(cy + ry));
  for (let y = ya; y < yb; y++)
    for (let x = xa; x < xb; x++) {
      const d = Math.hypot((x - cx) / rx, (y - cy) / ry);
      if (d < 1) r.set(x, y, c, Math.floor((1 - d) * (1 - d) * maxA));
    }
}

/** A shaft of light: a polygon washed in a colour that fades along its length (t from the first edge). */
export function shaft(r: Raster, pts: [number, number][], c: number, maxA: number, fadeFromY: number, fadeToY: number): void {
  const ys = pts.map((p) => p[1]);
  const minY = Math.max(0, Math.floor(Math.min(...ys)));
  const maxY = Math.min(r.h - 1, Math.ceil(Math.max(...ys)));
  for (let y = minY; y <= maxY; y++) {
    const yc = y + 0.5;
    const xs: number[] = [];
    for (let i = 0; i < pts.length; i++) {
      const [ax, ay] = pts[i] as [number, number];
      const [bx, by] = pts[(i + 1) % pts.length] as [number, number];
      if ((ay <= yc && by > yc) || (by <= yc && ay > yc)) xs.push(ax + ((yc - ay) / (by - ay)) * (bx - ax));
    }
    xs.sort((p, q) => p - q);
    const t = Math.min(1, Math.max(0, (y - fadeFromY) / Math.max(1, fadeToY - fadeFromY)));
    const a = Math.floor(maxA * (1 - t));
    for (let k = 0; k + 1 < xs.length; k += 2) for (let x = Math.ceil((xs[k] as number) - 0.5); x <= Math.floor((xs[k + 1] as number) - 0.5); x++) r.set(x, y, c, a);
  }
}

/** A drop shadow under an object resting on a surface. */
export function contactShadow(r: Raster, x: number, y: number, w: number, a = 90): void {
  r.rect(x, y, w, 1, PAL.black, a);
  r.rect(x + 1, y + 1, w - 2, 1, PAL.black, Math.floor(a * 0.5));
}

/** Highlight and shadow lines on a box (light from the upper left). */
export function bevelEdges(r: Raster, x: number, y: number, w: number, h: number, light: number, dark: number, la = 255, da = 255): void {
  r.rect(x, y, w, 1, light, la);
  r.rect(x, y, 1, h, light, la);
  r.rect(x, y + h - 1, w, 1, dark, da);
  r.rect(x + w - 1, y, 1, h, dark, da);
}

// ---------------------------------------------------------------------------
// The flat at 14 Cinder Lane
// ---------------------------------------------------------------------------

interface FlatLight {
  night: boolean;
  /** A colour grade applied to everything indoors (darkens and cools at night). */
  dim: (c: number) => number;
}

function wallpaper(r: Raster, L: FlatLight): void {
  const base = L.dim(mix(PAL.green, PAL.paperShadow, 0.42));
  const stripe = L.dim(mix(PAL.green, PAL.paperShadow, 0.3));
  const motif = L.dim(mix(PAL.green, PAL.paperLight, 0.5));
  const motifDark = L.dim(mix(PAL.green, PAL.greenDark, 0.5));
  r.rect(0, 0, r.w, 212, base);
  // Paired hairline stripes, and between them a small sprig repeated on a half-drop.
  for (let x = 0; x < r.w; x += 24) {
    r.rect(x, 0, 1, 212, stripe);
    r.rect(x + 3, 0, 1, 212, stripe);
  }
  for (let row = 0; row * 22 < 212; row++) {
    const off = row % 2 ? 12 : 0;
    for (let x = 13 + off; x < r.w; x += 24) {
      const y = 14 + row * 22;
      r.set(x, y - 3, motif);
      r.set(x - 1, y - 2, motif).set(x + 1, y - 2, motif);
      r.set(x, y - 1, motif).set(x, y, motifDark).set(x, y + 1, motifDark);
      r.set(x - 2, y, motif).set(x + 2, y, motif);
      r.set(x - 1, y + 2, motifDark).set(x + 1, y + 2, motifDark);
    }
  }
  // Age: a faint water stain under the cornice, and the paper darker toward the ceiling.
  r.vgrad(0, 0, r.w, 40, L.dim(mix(base, PAL.black, 0.22)), base, 5);
  glow(r, 470, 22, 60, 18, L.dim(mix(PAL.paperDark, PAL.sepia, 0.5)), 40);
}

function cornice(r: Raster, L: FlatLight): void {
  const plaster = L.dim(mix(PAL.paperLight, PAL.paperShadow, 0.35));
  r.rect(0, 0, r.w, 6, plaster);
  r.rect(0, 6, r.w, 2, L.dim(PAL.paperShadow));
  r.rect(0, 8, r.w, 1, L.dim(mix(PAL.paperShadow, PAL.black, 0.3)));
  for (let x = 2; x < r.w; x += 6) r.rect(x, 2, 3, 2, L.dim(PAL.paperLight)); // dentils
  // Picture rail.
  r.rect(0, 30, r.w, 2, L.dim(PAL.woodDark));
  r.rect(0, 30, r.w, 1, L.dim(PAL.wood));
}

function wainscot(r: Raster, L: FlatLight): void {
  const panel = L.dim(mix(PAL.greenDark, PAL.wood, 0.35));
  const panelLight = L.dim(mix(panel, PAL.paperLight, 0.18));
  const panelDark = L.dim(mix(panel, PAL.black, 0.35));
  r.rect(0, 206, r.w, 40, panel);
  // dado rail
  r.rect(0, 204, r.w, 3, L.dim(PAL.woodDark));
  r.rect(0, 204, r.w, 1, L.dim(PAL.woodLight));
  // raised panels
  for (let x = 6; x < r.w - 20; x += 44) {
    r.rect(x, 212, 36, 26, mix(panel, panelLight, 0.35));
    bevelEdges(r, x, 212, 36, 26, panelLight, panelDark);
    bevelEdges(r, x + 3, 215, 30, 20, panelDark, panelLight, 160, 160);
  }
  // skirting board
  r.rect(0, 240, r.w, 10, L.dim(PAL.woodDark));
  r.rect(0, 240, r.w, 1, L.dim(PAL.woodLight));
  r.rect(0, 243, r.w, 1, L.dim(mix(PAL.woodDark, PAL.wood, 0.5)));
}

function floor(r: Raster, rng: Rng, L: FlatLight): void {
  planks(r, 0, 250, r.w, 110, rng, { base: L.dim(mix(PAL.wood, PAL.woodLight, 0.2)), dark: L.dim(PAL.woodDark), light: L.dim(PAL.woodLight) }, 12);
  // Polish: a sheen band along each plank, and the floor darkening into the room's corners.
  for (let y = 252; y < 360; y += 12) r.rect(0, y, r.w, 1, L.dim(PAL.woodLight), 70);
  r.vgrad(0, 250, r.w, 14, L.dim(mix(PAL.woodDark, PAL.black, 0.4)), L.dim(PAL.wood), 4);
  // The rug under the table: a worn Varrow weave with a border.
  const rugX = 214,
    rugY = 262,
    rugW = 300,
    rugH = 64;
  const red = L.dim(mix(PAL.stampRed, PAL.wood, 0.35));
  const redDark = L.dim(mix(red, PAL.black, 0.35));
  const cream = L.dim(mix(PAL.paper, PAL.paperShadow, 0.3));
  const blue = L.dim(mix(PAL.inkBlue, PAL.soot, 0.25));
  r.rect(rugX + 2, rugY + rugH, rugW, 2, PAL.black, 70);
  r.rect(rugX, rugY, rugW, rugH, red);
  r.outline(rugX + 3, rugY + 3, rugW - 6, rugH - 6, cream);
  r.outline(rugX + 5, rugY + 5, rugW - 10, rugH - 10, blue);
  r.rect(rugX + 6, rugY + 6, rugW - 12, 4, redDark);
  r.rect(rugX + 6, rugY + rugH - 10, rugW - 12, 4, redDark);
  for (let x = rugX + 8; x < rugX + rugW - 8; x += 8) {
    r.set(x, rugY + 7, cream).set(x + 1, rugY + 8, cream).set(x + 2, rugY + 7, cream);
    r.set(x, rugY + rugH - 8, cream).set(x + 1, rugY + rugH - 9, cream).set(x + 2, rugY + rugH - 8, cream);
  }
  // the medallion
  const mx = rugX + rugW / 2,
    my = rugY + rugH / 2;
  r.poly([[mx - 40, my], [mx, my - 16], [mx + 40, my], [mx, my + 16]], blue);
  r.poly([[mx - 30, my], [mx, my - 11], [mx + 30, my], [mx, my + 11]], red);
  r.poly([[mx - 14, my], [mx, my - 6], [mx + 14, my], [mx, my + 6]], cream);
  for (const sx of [-1, 1]) {
    r.poly([[mx + sx * 100, my], [mx + sx * 116, my - 9], [mx + sx * 132, my], [mx + sx * 116, my + 9]], blue);
    r.circle(mx + sx * 116, my, 2, cream);
  }
  // wear: a paler track where a chair has been pushed back and forth
  r.ditherOver(rugX + rugW - 64, rugY + 16, 40, 32, mix(red, cream, 0.25), 0.15);
  // fringe
  for (let y = rugY + 2; y < rugY + rugH - 1; y += 2) {
    r.rect(rugX - 3, y, 3, 1, cream);
    r.rect(rugX + rugW, y, 3, 1, cream);
  }
}

function windowView(r: Raster, rng: Rng, L: FlatLight): void {
  const gx = 60,
    gy = 50,
    gw = 110,
    gh = 120;
  const night = L.night;
  // sky
  r.vgrad(gx, gy, gw, gh, night ? PAL.night : mix(PAL.coldLight, PAL.paperLight, 0.25), night ? PAL.nightBlue : mix(PAL.coldLight, PAL.paperShadow, 0.45), 7);
  if (night) {
    for (let i = 0; i < 14; i++) r.set(gx + rng.int(2, gw - 2), gy + rng.int(2, 46), rng.chance(0.3) ? PAL.paperLight : PAL.lampDim, rng.int(120, 230));
    r.circle(gx + 82, gy + 18, 5, mix(PAL.paperLight, PAL.lamp, 0.25));
    r.circle(gx + 84, gy + 16, 4, PAL.night); // a crescent
  } else {
    r.ellipse(gx + 30, gy + 22, 24, 5, mix(PAL.paperLight, PAL.coldLight, 0.2), 170);
    r.ellipse(gx + 42, gy + 19, 14, 4, PAL.paperLight, 150);
    r.ellipse(gx + 86, gy + 36, 20, 4, mix(PAL.paperLight, PAL.coldLight, 0.4), 130);
  }
  // the Rise, far off
  const rise = night ? mix(PAL.night, PAL.greenDark, 0.25) : mix(PAL.coldLight, PAL.greenDark, 0.35);
  const ridge: [number, number][] = [[gx, gy + 80]];
  for (let x = 0; x <= gw; x += 10) ridge.push([gx + x, gy + 62 - Math.sin(x / 30) * 6 - Math.sin(x / 11) * 1.5]);
  ridge.push([gx + gw, gy + 80]);
  r.poly(ridge, rise);
  if (night) for (const x of [24, 31, 38, 76]) r.set(gx + x, gy + 60 - Math.sin(x / 30) * 6, PAL.lamp); // lights on the plateau
  // roofs across Coalgate: two rows, with chimney pots and smoke
  const far = night ? mix(PAL.night, PAL.sootDark, 0.5) : mix(PAL.coldDark, PAL.coldLight, 0.4);
  const near = night ? PAL.sootDark : mix(PAL.coldDark, PAL.soot, 0.3);
  for (let x = gx - 6; x < gx + gw; x += 26) r.poly([[x, gy + 84], [x + 13, gy + 72 + ((x / 26) % 2) * 3], [x + 26, gy + 84]], far);
  r.rect(gx, gy + 84, gw, 36, far);
  r.poly([[gx, gy + 92], [gx + 40, gy + 82], [gx + 80, gy + 92], [gx + gw, gy + 86], [gx + gw, gy + gh], [gx, gy + gh]], near);
  for (const cx of [14, 52, 92]) {
    r.rect(gx + cx, gy + 74, 8, 12, near);
    r.rect(gx + cx - 1, gy + 73, 10, 2, mix(near, PAL.black, 0.3));
    for (let k = 0; k < 3; k++) r.rect(gx + cx + k * 3, gy + 70, 2, 4, mix(near, PAL.brick, night ? 0.1 : 0.4)); // pots
    if (!night) smoke(r, gx + cx + 4, gy + 66, rng, mix(PAL.paperLight, PAL.coldLight, 0.3), 60);
  }
  // windows across the way
  for (const [wx, wy, lit] of [[10, 100, true], [34, 104, false], [70, 98, true], [96, 104, false], [56, 110, false]] as [number, number, boolean][]) {
    const c = night ? (lit ? PAL.lamp : mix(PAL.night, PAL.sootDark, 0.3)) : mix(near, PAL.coldLight, 0.35);
    r.rect(gx + wx, gy + wy, 6, 8, c);
    r.rect(gx + wx + 2, gy + wy, 1, 8, near);
    if (night && lit) glow(r, gx + wx + 3, gy + wy + 4, 10, 8, PAL.lamp, 50, gx, gy, gx + gw, gy + gh);
  }
  // reflections in old glass
  for (let i = 0; i < 4; i++) r.line(gx + 6 + i * 30, gy + gh - 4, gx + 34 + i * 30, gy + 4, PAL.white, night ? 10 : 26);
  r.line(gx + 12, gy + gh - 4, gx + 40, gy + 4, PAL.white, night ? 8 : 18);
}

function windowFrame(r: Raster, L: FlatLight): void {
  const paint = L.dim(mix(PAL.paperLight, PAL.paperShadow, 0.25)); // painted sash, cream gone grey
  const paintDark = L.dim(mix(paint, PAL.black, 0.3));
  const paintLight = L.dim(PAL.paperLight);
  // the reveal (the deep wall round the glass), drawn as a frame so the view stays
  const reveal = L.dim(mix(PAL.green, PAL.paperShadow, 0.2));
  r.rect(52, 42, 126, 6, reveal);
  r.rect(52, 170, 126, 6, reveal);
  r.rect(52, 48, 6, 122, reveal);
  r.rect(172, 48, 6, 122, reveal);
  r.rect(52, 42, 126, 3, L.dim(mix(PAL.green, PAL.black, 0.25)));
  // architrave
  r.outline(50, 40, 130, 138, paintDark);
  r.outline(51, 41, 128, 136, paint);
  r.rect(51, 41, 128, 1, paintLight);
  // sashes: outer frame, meeting rail, glazing bars
  r.outline(58, 48, 114, 124, paint);
  r.outline(59, 49, 112, 122, paint);
  r.rect(59, 49, 112, 1, paintLight);
  r.rect(58, 108, 114, 4, paint);
  r.rect(58, 108, 114, 1, paintLight);
  r.rect(58, 111, 114, 1, paintDark);
  r.rect(114, 50, 2, 58, paint);
  r.rect(114, 112, 2, 58, paint);
  r.rect(60, 78, 110, 1, paint);
  r.rect(60, 140, 110, 1, paint);
  // the catch on the meeting rail
  r.rect(112, 106, 6, 2, L.dim(PAL.brass));
  // sill
  r.rect(46, 172, 138, 5, paint);
  r.rect(46, 172, 138, 1, paintLight);
  r.rect(48, 177, 134, 2, paintDark);
  contactShadow(r, 48, 179, 134, 70);
  // on the sill: a jam jar of dried honesty, and a matchbox
  r.rect(70, 160, 10, 12, L.dim(mix(PAL.coldLight, PAL.paperLight, 0.4)), 170);
  r.rect(70, 160, 10, 2, L.dim(PAL.steel));
  r.rect(71, 163, 1, 8, PAL.white, 90);
  for (const [x, y] of [[72, 150], [76, 146], [79, 152], [74, 142]] as [number, number][]) {
    r.line(75, 160, x, y + 3, L.dim(PAL.sepia));
    r.ellipse(x, y, 3, 2, L.dim(mix(PAL.paperLight, PAL.coldLight, 0.2)), 220);
  }
  r.rect(150, 168, 12, 4, L.dim(mix(PAL.stampRed, PAL.paper, 0.2)));
  r.rect(150, 168, 12, 1, L.dim(PAL.paperLight));
}

function curtains(r: Raster, L: FlatLight): void {
  const velvet = L.dim(mix(PAL.stampRed, PAL.wood, 0.3));
  const fold = L.dim(mix(velvet, PAL.black, 0.35));
  const sheen = L.dim(mix(velvet, PAL.paperLight, 0.22));
  // rod and finials
  r.rect(32, 34, 156, 3, L.dim(PAL.brass));
  r.rect(32, 34, 156, 1, L.dim(mix(PAL.brass, PAL.white, 0.35)));
  r.circle(31, 35, 3, L.dim(PAL.brass));
  r.circle(188, 35, 3, L.dim(PAL.brass));
  for (let x = 38; x < 186; x += 10) r.ring(x, 38, 2, L.dim(mix(PAL.brass, PAL.woodDark, 0.3)));
  const drape = (x0: number, w: number, tieY: number, left: boolean) => {
    for (let y = 38; y < 196; y++) {
      // Gathered at the tie-back: the drape narrows to it, then falls loose below.
      const pinch = y < tieY ? 1 - ((y - 38) / (tieY - 38)) * 0.45 : 0.55 + ((y - tieY) / (196 - tieY)) * 0.45;
      const ww = Math.max(6, Math.round(w * pinch));
      const xs = left ? x0 : x0 + w - ww;
      for (let x = 0; x < ww; x++) {
        const phase = (x / ww) * Math.PI * 4 + (left ? 0 : 1);
        const s = Math.sin(phase);
        r.set(xs + x, y, s > 0.55 ? sheen : s < -0.45 ? fold : velvet);
      }
      // the inner edge catches the window's light
      r.set(left ? xs + ww - 1 : xs, y, L.night ? fold : sheen);
    }
    // tie-back cord and tassel
    const tx = left ? x0 + Math.round(w * 0.55) - 2 : x0 + w - Math.round(w * 0.55);
    r.rect(tx - 1, tieY - 1, Math.round(w * 0.55) + 2, 2, L.dim(PAL.brass));
    r.rect(left ? tx - 2 : tx + Math.round(w * 0.55), tieY, 2, 7, L.dim(PAL.brass));
    // shadow on the wall behind
    r.rect(left ? x0 - 2 : x0 + w, 40, 2, 156, PAL.black, 50);
  };
  drape(38, 22, 124, true);
  drape(166, 22, 124, false);
  // the pelmet
  r.rect(34, 36, 154, 6, L.dim(mix(velvet, PAL.black, 0.15)));
  for (let x = 34; x < 186; x += 8) r.rect(x + 3, 42, 3, 2, fold);
  r.rect(34, 36, 154, 1, sheen);
}

function stove(r: Raster, L: FlatLight): void {
  const iron = L.dim(mix(PAL.sootDark, PAL.steelDark, 0.25));
  const ironLight = L.dim(mix(PAL.steel, PAL.soot, 0.35));
  const ironDark = L.dim(mix(PAL.sootDark, PAL.black, 0.4));
  // The chimney breast (a step forward in the wall), between the curtain and the cork-board wall.
  const bx = 190,
    bw = 48;
  r.rect(bx, 9, bw, 195, L.dim(mix(PAL.green, PAL.paperShadow, 0.36)));
  r.rect(bx, 9, 2, 195, L.dim(mix(PAL.green, PAL.paperLight, 0.3)));
  r.rect(bx + bw - 2, 9, 2, 195, L.dim(mix(PAL.green, PAL.black, 0.3)));
  // tiled hearth surround
  for (let y = 152; y < 240; y += 8)
    for (let x = bx + 4; x < bx + bw - 4; x += 8) {
      const t = L.dim(((x - bx + y) / 8) % 2 ? mix(PAL.stampBlue, PAL.paperShadow, 0.45) : mix(PAL.paperLight, PAL.stampBlue, 0.15));
      r.rect(x, y, 7, 7, t);
      r.set(x + 1, y + 1, PAL.white, 50);
    }
  r.rect(bx - 2, 146, bw + 4, 4, L.dim(PAL.woodDark)); // mantel shelf
  r.rect(bx - 4, 144, bw + 8, 2, L.dim(PAL.woodLight));
  r.rect(bx - 2, 150, bw + 4, 1, PAL.black, 80);
  // on the mantel: a carriage clock and a tin of tapers
  r.rect(bx + 6, 132, 12, 12, L.dim(PAL.brass));
  r.circle(bx + 12, 138, 4, L.dim(PAL.cream));
  r.line(bx + 12, 138, bx + 12, 135, L.dim(PAL.ink));
  r.line(bx + 12, 138, bx + 14, 139, L.dim(PAL.ink));
  r.rect(bx + 6, 132, 12, 1, L.dim(mix(PAL.brass, PAL.white, 0.4)));
  r.rect(bx + 34, 136, 7, 8, L.dim(mix(PAL.stampGreen, PAL.soot, 0.3)));
  for (let k = 0; k < 3; k++) r.rect(bx + 35 + k * 2, 130 + k, 1, 6, L.dim(PAL.paperLight));
  // hearth slab
  r.rect(bx - 4, 240, bw + 8, 10, L.dim(PAL.stoneDark));
  r.rect(bx - 4, 240, bw + 8, 1, L.dim(PAL.stone));
  // the stove: a cast-iron box with a rounded crown, fire door and ash door
  const sx = bx + 6,
    sw = 36,
    cx = sx + sw / 2;
  r.rect(sx, 178, sw, 60, iron);
  r.ellipse(cx, 178, sw / 2, 5, iron);
  r.rect(sx - 2, 174, sw + 4, 4, ironLight);
  bevelEdges(r, sx, 178, sw, 60, ironLight, ironDark);
  r.rect(sx + 4, 188, sw - 8, 22, ironDark);
  bevelEdges(r, sx + 4, 188, sw - 8, 22, ironLight, PAL.black);
  const fire = L.night ? mix(PAL.lamp, PAL.stampRed, 0.35) : mix(PAL.stampRed, PAL.sootDark, 0.45);
  r.rect(sx + 7, 191, sw - 14, 13, fire);
  for (let x = sx + 8; x < sx + sw - 7; x += 4) r.rect(x, 191, 1, 13, ironDark); // grate bars
  if (L.night) {
    r.rect(sx + 9, 199, sw - 18, 4, PAL.lamp);
    glow(r, cx, 198, 46, 30, PAL.lamp, 70);
  }
  r.rect(sx + 7, 216, sw - 14, 10, ironDark);
  bevelEdges(r, sx + 7, 216, sw - 14, 10, ironLight, PAL.black);
  r.rect(sx + sw - 4, 197, 5, 2, L.dim(PAL.brass));
  for (const lx of [sx + 1, sx + sw - 6]) {
    r.rect(lx, 238, 5, 6, iron);
    r.rect(lx - 1, 243, 7, 1, ironDark);
  }
  // the kettle on the hob
  r.ellipse(cx + 2, 167, 9, 7, L.dim(mix(PAL.steel, PAL.soot, 0.2)));
  r.rect(cx - 5, 171, 14, 3, L.dim(mix(PAL.steel, PAL.soot, 0.4)));
  r.ring(cx + 2, 161, 5, L.dim(PAL.sootDark), 1);
  r.line(cx + 10, 165, cx + 15, 160, L.dim(mix(PAL.steel, PAL.soot, 0.2)));
  r.set(cx - 1, 163, PAL.white, 120);
  // stovepipe up into the breast, with a damper and a collar (behind the kettle)
  r.rect(cx - 12, 40, 9, 128, iron);
  r.rect(cx - 12, 40, 2, 128, ironLight);
  r.rect(cx - 5, 40, 2, 128, ironDark);
  r.rect(cx - 14, 98, 13, 3, ironLight);
  r.rect(cx - 14, 60, 13, 3, ironLight);
  r.rect(cx - 1, 99, 5, 2, L.dim(PAL.brass));
  r.rect(cx - 16, 36, 17, 6, ironDark);
  // the coal scuttle, on the boards by the window
  r.poly([[150, 246], [154, 226], [172, 226], [176, 246]], L.dim(mix(PAL.brass, PAL.soot, 0.45)));
  r.ellipse(163, 226, 10, 3, L.dim(PAL.sootDark));
  for (let k = 0; k < 6; k++) r.circle(156 + k * 3, 224 + (k % 2), 1.5, L.dim(mix(PAL.sootDark, PAL.steel, 0.2)));
  r.ring(163, 222, 7, L.dim(PAL.brass));
  contactShadow(r, 150, 246, 28);
}

function table(r: Raster, L: FlatLight, epilogue: boolean): void {
  const wood = L.dim(mix(PAL.wood, PAL.woodLight, 0.15));
  const woodDark = L.dim(PAL.woodDark);
  const woodLight = L.dim(mix(PAL.woodLight, PAL.paperLight, 0.15));
  // shadow under the table on the rug
  r.rect(240, 252, 256, 8, PAL.black, 60);
  // turned legs
  for (const lx of [242, 486]) {
    r.rect(lx, 204, 8, 48, wood);
    r.rect(lx, 204, 2, 48, woodLight);
    r.rect(lx + 6, 204, 2, 48, woodDark);
    for (const ly of [214, 232]) {
      r.rect(lx - 1, ly, 10, 3, wood);
      r.rect(lx - 1, ly, 10, 1, woodLight);
    }
    r.rect(lx + 1, 248, 6, 3, woodDark);
  }
  // apron with a drawer and its knob
  r.rect(238, 196, 260, 10, wood);
  r.rect(238, 205, 260, 1, woodDark);
  r.outline(332, 197, 64, 8, woodDark);
  r.circle(364, 201, 1.5, L.dim(PAL.brass));
  // the top, with a bevelled edge catching the light
  r.rect(234, 188, 268, 8, wood);
  r.rect(234, 188, 268, 1, woodLight);
  r.rect(234, 194, 268, 2, woodDark);
  for (let x = 246; x < 494; x += 37) r.rect(x, 190, 14, 1, mix(wood, woodLight, 0.5));

  // ---- things on the table (left to right)
  // the journal: a closed book in green cloth with a ribbon
  r.rect(240, 182, 34, 7, L.dim(mix(PAL.greenDark, PAL.soot, 0.2)));
  r.rect(240, 182, 34, 1, L.dim(PAL.green));
  r.rect(241, 186, 32, 2, L.dim(PAL.paperLight));
  r.rect(262, 188, 2, 5, L.dim(PAL.stampRed));
  contactShadow(r, 240, 189, 34, 80);
  // the oil lamp: brass font, glass chimney, a green shade
  r.ellipse(318, 186, 8, 3, L.dim(PAL.brass));
  r.rect(314, 172, 8, 14, L.dim(PAL.brass));
  r.rect(314, 172, 2, 14, L.dim(mix(PAL.brass, PAL.white, 0.4)));
  r.rect(315, 158, 6, 14, L.dim(mix(PAL.paperLight, PAL.coldLight, 0.3)), 160);
  r.poly([[304, 160], [332, 160], [326, 148], [310, 148]], L.night ? mix(PAL.stampGreen, PAL.lamp, 0.45) : L.dim(PAL.stampGreen));
  r.rect(304, 160, 28, 1, L.dim(mix(PAL.stampGreen, PAL.black, 0.3)));
  if (L.night) r.rect(317, 164, 2, 6, PAL.lamp);
  contactShadow(r, 310, 189, 16);
  // the household book: a ledger lying open
  r.poly([[336, 188], [338, 182], [358, 181], [360, 188]], L.dim(PAL.paperLight));
  r.poly([[360, 188], [362, 181], [382, 182], [384, 188]], L.dim(mix(PAL.paperLight, PAL.paperShadow, 0.3)));
  r.rect(359, 181, 2, 7, L.dim(PAL.paperShadow));
  for (let k = 0; k < 3; k++) {
    r.rect(341, 183 + k * 2, 14, 1, L.dim(PAL.inkFaded), 150);
    r.rect(365, 183 + k * 2, 13, 1, L.dim(PAL.inkFaded), 150);
  }
  r.rect(336, 188, 48, 1, L.dim(mix(PAL.stampRed, PAL.wood, 0.3)));
  // the biscuit tin: painted lid, a faded scene of the canal
  r.rect(390, 176, 40, 13, L.dim(mix(PAL.stampBlue, PAL.soot, 0.25)));
  r.rect(388, 174, 44, 4, L.dim(mix(PAL.stampBlue, PAL.paperLight, 0.25)));
  r.rect(388, 174, 44, 1, L.dim(PAL.paperLight));
  r.rect(395, 180, 30, 6, L.dim(mix(PAL.paperLight, PAL.lamp, 0.3)));
  r.rect(395, 184, 30, 2, L.dim(mix(PAL.stampBlue, PAL.coldLight, 0.4)));
  r.rect(404, 181, 4, 3, L.dim(PAL.brick));
  r.rect(390, 187, 40, 1, L.dim(PAL.brass));
  contactShadow(r, 390, 189, 40);
  // the writing things: a sheet, the inkwell and pen
  r.poly([[444, 188], [448, 181], [476, 180], [474, 188]], L.dim(PAL.cream));
  for (let k = 0; k < 3; k++) r.rect(452, 182 + k * 2, 18 - k * 4, 1, L.dim(PAL.inkBlue), 150);
  r.rect(480, 182, 7, 6, L.dim(mix(PAL.ink, PAL.coldLight, 0.2)));
  r.rect(481, 181, 5, 1, L.dim(PAL.brass));
  r.line(484, 180, 491, 170, L.dim(PAL.paperLight));
  contactShadow(r, 444, 189, 44, 60);
  if (!epilogue) {
    // one cup, on its saucer
    r.ellipse(298, 188, 6, 1.5, L.dim(PAL.paperLight));
    r.rect(294, 182, 8, 6, L.dim(PAL.cream));
    r.rect(294, 182, 8, 1, L.dim(PAL.paperShadow));
    r.ring(303, 185, 2, L.dim(PAL.cream));
  }
}

function chair(r: Raster, L: FlatLight): void {
  const wood = L.dim(mix(PAL.woodDark, PAL.wood, 0.5));
  const light = L.dim(PAL.woodLight);
  // a bentwood chair, half turned from the table
  r.rect(520, 150, 4, 104, wood); // back post
  r.rect(520, 150, 1, 104, light);
  r.ring(510, 166, 12, wood, 3); // the hoop of the back
  r.rect(498, 166, 4, 30, wood);
  r.ellipse(512, 200, 18, 5, wood);
  r.ellipse(512, 199, 16, 3, light);
  r.rect(500, 204, 3, 50, wood);
  r.rect(508, 205, 3, 48, mix(wood, PAL.black, 0.2));
  r.ring(512, 232, 11, wood, 1);
  contactShadow(r, 496, 254, 32, 70);
  // a cardigan over its back
  r.poly([[516, 154], [528, 154], [532, 184], [524, 190], [514, 182]], L.dim(mix(PAL.stampGreen, PAL.paperShadow, 0.35)));
  for (let y = 158; y < 186; y += 3) r.rect(518, y, 10, 1, L.dim(mix(PAL.stampGreen, PAL.soot, 0.3)), 120);
}

function shelfAndWireless(r: Raster, L: FlatLight): void {
  const wood = L.dim(PAL.woodDark);
  // shelf on two brackets
  r.rect(514, 100, 102, 4, wood);
  r.rect(514, 100, 102, 1, L.dim(PAL.woodLight));
  for (const bx of [524, 600]) r.poly([[bx, 104], [bx + 6, 104], [bx + 1, 116]], wood);
  contactShadow(r, 516, 104, 98, 70);
  // the wireless: a walnut cathedral set with a fretwork grille and a lit dial
  const walnut = L.dim(mix(PAL.wood, PAL.sepia, 0.35));
  const walnutDark = L.dim(mix(PAL.wood, PAL.black, 0.35));
  const walnutLight = L.dim(mix(PAL.woodLight, PAL.sepiaLight, 0.35));
  r.rect(530, 74, 58, 26, walnut);
  r.ellipse(559, 74, 29, 12, walnut);
  r.rect(530, 74, 2, 26, walnutLight);
  r.rect(586, 74, 2, 26, walnutDark);
  r.ellipse(559, 73, 27, 10, walnutLight, 60);
  // grille cloth behind the fretwork arch
  r.ellipse(559, 78, 15, 12, L.dim(mix(PAL.paperShadow, PAL.sepia, 0.4)));
  r.rect(544, 78, 30, 8, L.dim(mix(PAL.paperShadow, PAL.sepia, 0.4)));
  for (let x = 546; x < 574; x += 4) r.line(x, 86, 559, 70, walnutDark);
  r.ring(559, 78, 15, walnutDark, 1);
  // dial and knobs
  const dial = L.night ? PAL.lamp : L.dim(mix(PAL.cream, PAL.lamp, 0.3));
  r.rect(549, 89, 20, 5, dial);
  r.rect(558, 89, 1, 5, PAL.stampRed);
  for (let x = 551; x < 568; x += 3) r.set(x, 91, L.dim(PAL.inkSoft));
  if (L.night) glow(r, 559, 91, 22, 10, PAL.lamp, 60);
  for (const kx of [538, 580]) {
    r.circle(kx, 92, 3, walnutDark);
    r.set(kx - 1, 91, walnutLight);
  }
  // a short row of books, and a pressed-flower book lying flat (the collection)
  const books: [number, number, number][] = [[594, 6, PAL.stampRed], [600, 5, PAL.inkBlue], [605, 7, PAL.stampGreen]];
  for (const [bx, bw, c] of books) {
    r.rect(bx, 82, bw, 18, L.dim(mix(c, PAL.soot, 0.25)));
    r.rect(bx, 84, bw, 1, L.dim(PAL.brass));
    r.rect(bx, 96, bw, 1, L.dim(PAL.brass));
  }
  r.rect(516, 95, 12, 5, L.dim(mix(PAL.sepia, PAL.paperShadow, 0.3)));
  r.rect(516, 95, 12, 1, L.dim(PAL.paperLight));
}

function door(r: Raster, L: FlatLight): void {
  const paint = L.dim(mix(PAL.woodDark, PAL.inkBlue, 0.25));
  const paintLight = L.dim(mix(paint, PAL.paperLight, 0.22));
  const paintDark = L.dim(mix(paint, PAL.black, 0.4));
  const arch = L.dim(mix(PAL.paperLight, PAL.paperShadow, 0.3));
  // architrave
  r.rect(552, 110, 86, 136, arch);
  r.rect(552, 110, 86, 1, L.dim(PAL.paperLight));
  r.rect(552, 110, 1, 136, L.dim(PAL.paperLight));
  r.rect(637, 110, 1, 136, L.dim(PAL.paperShadow));
  // the door, four panels
  r.rect(560, 118, 70, 128, paint);
  bevelEdges(r, 560, 118, 70, 128, paintLight, paintDark);
  for (const [px, py, pw, ph] of [[566, 124, 26, 46], [598, 124, 26, 46], [566, 186, 26, 52], [598, 186, 26, 52]] as [number, number, number, number][]) {
    r.rect(px, py, pw, ph, mix(paint, paintLight, 0.18));
    bevelEdges(r, px, py, pw, ph, paintDark, paintLight);
    bevelEdges(r, px + 3, py + 3, pw - 6, ph - 6, paintLight, paintDark, 150, 150);
  }
  // letter plate, knob and keyhole, a little brass and a lot of wear around it
  r.rect(584, 176, 22, 6, L.dim(PAL.brass));
  r.rect(586, 178, 18, 2, PAL.black);
  r.rect(584, 176, 22, 1, L.dim(mix(PAL.brass, PAL.white, 0.4)));
  r.circle(568, 184, 3, L.dim(PAL.brass));
  r.set(567, 183, L.dim(mix(PAL.brass, PAL.white, 0.5)));
  r.rect(567, 190, 2, 4, PAL.black);
  r.ditherOver(563, 178, 12, 14, paintLight, 0.2);
  // the hook by the door: his coat and scarf
  const coat = L.dim(mix(PAL.soot, PAL.steelDark, 0.4));
  r.rect(541, 122, 4, 2, L.dim(PAL.brass));
  r.poly([[536, 124], [548, 124], [552, 196], [532, 196]], coat);
  r.rect(541, 124, 2, 70, mix(coat, PAL.black, 0.3));
  r.poly([[538, 128], [546, 128], [544, 168], [540, 168]], L.dim(mix(PAL.stampRed, PAL.paperShadow, 0.35)));
  for (let y = 132; y < 166; y += 4) r.rect(539, y, 6, 1, L.dim(mix(PAL.stampRed, PAL.soot, 0.3)), 140);
  r.rect(532, 196, 20, 1, PAL.black, 80);
  // the mat
  r.rect(556, 250, 78, 12, L.dim(mix(PAL.sepia, PAL.wood, 0.35)));
  r.outline(556, 250, 78, 12, L.dim(mix(PAL.sepia, PAL.black, 0.3)));
  for (let x = 558; x < 632; x += 3) r.rect(x, 252, 1, 8, L.dim(mix(PAL.sepia, PAL.paperShadow, 0.3)), 120);
  r.rect(556, 262, 78, 2, PAL.black, 60);
}

/** Where a picture used to hang, before the board went up: a paler square of wallpaper and a nail. */
function ghostFrame(r: Raster, L: FlatLight): void {
  r.rect(262, 52, 52, 56, L.dim(mix(PAL.paperLight, PAL.green, 0.45)), 90);
  r.rect(287, 36, 2, 3, L.dim(PAL.steelDark));
}

function bed(r: Raster, L: FlatLight): void {
  const q = (c: number) => L.dim(c);
  const quiltA = q(mix(PAL.inkBlue, PAL.paperShadow, 0.5));
  const quiltB = q(mix(PAL.stampRed, PAL.paperShadow, 0.5));
  const quiltC = q(mix(PAL.paper, PAL.paperShadow, 0.2));
  const quiltD = q(mix(PAL.stampGreen, PAL.paperShadow, 0.45));
  r.rect(0, 284, 138, 76, quiltC);
  const cols = [quiltA, quiltB, quiltC, quiltD];
  for (let qy = 0; qy < 4; qy++)
    for (let qx = 0; qx < 6; qx++) {
      const c = cols[(qx * 3 + qy * 2) % 4] as number;
      const x = qx * 23,
        y = 290 + qy * 18;
      r.rect(x, y, 22, 17, c);
      // a stitched cross in every other patch
      if ((qx + qy) % 2 === 0) {
        r.line(x + 4, y + 4, x + 17, y + 12, mix(c, PAL.paperLight, 0.35), 150);
        r.line(x + 17, y + 4, x + 4, y + 12, mix(c, PAL.paperLight, 0.35), 150);
      }
      r.rect(x, y + 16, 22, 1, mix(c, PAL.black, 0.3));
      r.rect(x + 21, y, 1, 17, mix(c, PAL.black, 0.2));
    }
  // the turned-down sheet and the soft shadow where the quilt falls toward the frame
  r.rect(0, 280, 138, 9, q(PAL.paperLight));
  r.rect(0, 280, 138, 1, q(PAL.white));
  r.rect(0, 288, 138, 2, q(PAL.paperShadow));
  r.vgrad(0, 340, 138, 20, quiltC, mix(quiltC, PAL.black, 0.4), 4);
  r.rect(124, 284, 14, 76, PAL.black, 70);
  // the iron footboard: posts with brass knobs, rails and spindles
  const iron = q(mix(PAL.sootDark, PAL.steel, 0.3));
  const ironLight = q(PAL.steel);
  const brass = q(PAL.brass);
  r.rect(136, 262, 5, 98, iron);
  r.rect(137, 262, 1, 98, ironLight);
  r.circle(138, 259, 4, brass);
  r.set(136, 257, q(mix(PAL.brass, PAL.white, 0.5)));
  r.rect(0, 268, 138, 3, iron);
  r.rect(0, 268, 138, 1, ironLight);
  r.rect(0, 280, 138, 2, iron);
  for (let bx = 10; bx < 132; bx += 14) {
    r.rect(bx, 271, 2, 9, iron);
    r.circle(bx + 1, 275, 1.5, brass);
  }
  // a grey army blanket folded over the rail
  const wool = q(mix(PAL.soot, PAL.paperShadow, 0.45));
  r.rect(92, 264, 36, 38, wool);
  r.rect(92, 264, 36, 2, q(mix(wool, PAL.paperLight, 0.25)));
  r.rect(92, 271, 36, 2, q(mix(PAL.stampRed, wool, 0.5)));
  r.rect(92, 292, 36, 2, q(mix(PAL.stampRed, wool, 0.5)));
  r.rect(92, 300, 36, 2, q(mix(wool, PAL.black, 0.35)));
  r.rect(127, 264, 1, 38, q(mix(wool, PAL.black, 0.3)));
}

export function paintFlat(w: number, h: number, rng: Rng, night: boolean): Raster {
  const r = new Raster(w, h);
  const L: FlatLight = {
    night,
    dim: night ? (c) => mix(mix(c, PAL.night, 0.5), PAL.nightBlue, 0.12) : (c) => c,
  };
  wallpaper(r, L);
  cornice(r, L);
  wainscot(r, L);
  floor(r, rng, L);
  ghostFrame(r, L);
  windowView(r, rng, L);
  windowFrame(r, L);
  curtains(r, L);
  stove(r, L);
  shelfAndWireless(r, L);
  door(r, L);
  chair(r, L);
  table(r, L, false);
  bed(r, L);
  if (night) {
    // The lamp is the room's only light: a warm pool round the table, the rest falls away into the dark.
    glow(r, 318, 166, 300, 210, PAL.lamp, 105);
    glow(r, 318, 166, 120, 80, PAL.lamp, 70);
    glow(r, 318, 158, 30, 18, mix(PAL.lamp, PAL.white, 0.4), 120);
    vignette(r, 190);
  } else {
    // Morning: grey daylight through the window, across the boards and up the opposite wall.
    shaft(r, [[60, 176], [170, 176], [300, 330], [150, 330]], mix(PAL.paperLight, PAL.coldLight, 0.3), 46, 176, 330);
    glow(r, 116, 112, 170, 150, mix(PAL.paperLight, PAL.coldLight, 0.3), 46);
    // the far corner of the room in shadow
    glow(r, 640, 40, 220, 160, PAL.black, 70);
    vignette(r, 120);
  }
  return r;
}

// ---------------------------------------------------------------------------
// Coalgate
// ---------------------------------------------------------------------------

function sashWindow(r: Raster, x: number, y: number, w: number, h: number, glass: number, frame: number, lit: boolean): void {
  // stone lintel and sill
  r.rect(x - 3, y - 4, w + 6, 4, mix(PAL.stone, PAL.paperShadow, 0.2));
  r.rect(x - 3, y - 4, w + 6, 1, PAL.stoneLight);
  r.rect(x - 2, y + h, w + 4, 3, mix(PAL.stone, PAL.paperShadow, 0.2));
  r.rect(x - 2, y + h + 3, w + 4, 1, PAL.black, 90);
  r.rect(x, y, w, h, frame);
  r.vgrad(x + 2, y + 2, w - 4, h - 4, lit ? PAL.lamp : mix(glass, PAL.coldLight, 0.2), lit ? PAL.lampDim : mix(glass, PAL.coldDark, 0.4), 4);
  r.rect(x, y + Math.floor(h / 2) - 1, w, 2, frame);
  r.rect(x + Math.floor(w / 2), y, 1, h, frame);
  // a net curtain in the lower sash, a reflection in the upper
  r.ditherOver(x + 2, y + Math.floor(h / 2) + 1, w - 4, Math.floor(h / 2) - 3, PAL.paperLight, 0.25);
  r.line(x + 3, y + Math.floor(h / 2) - 3, x + w - 6, y + 3, PAL.white, 50);
}

export function paintStreet(w: number, h: number, rng: Rng): Raster {
  const r = new Raster(w, h);
  // sky: low cloud, lighter toward the horizon
  r.vgrad(0, 0, w, 170, mix(PAL.coldLight, PAL.cold, 0.35), mix(PAL.coldLight, PAL.paperShadow, 0.45), 8);
  for (let i = 0; i < 9; i++) r.ellipse(rng.int(0, w), rng.int(10, 90), rng.int(40, 90), rng.int(5, 10), mix(PAL.coldLight, PAL.paperLight, 0.3), rng.int(40, 80));
  // the Rise: a long ridge, the road climbing it to the chained gate
  const rise = mix(PAL.cold, PAL.greenDark, 0.45);
  // Highest where the road reaches the gate (x ≈ 518), falling away west into the haze.
  const ridgeY = (x: number) => 152 - 56 * Math.exp(-(((x - 520) / 230) ** 2)) - Math.sin(x / 29) * 2;
  const ridge: [number, number][] = [[0, 172]];
  for (let x = 0; x <= w; x += 6) ridge.push([x, ridgeY(x)]);
  ridge.push([w, 172]);
  r.poly(ridge, rise);
  // a lighter crest line, and scrub on the slopes
  for (let x = 0; x < w; x++) r.set(x, ridgeY(x), mix(rise, PAL.coldLight, 0.35));
  for (let i = 0; i < 300; i++) {
    const x = rng.int(0, w);
    r.set(x, rng.int(Math.ceil(ridgeY(x)) + 2, 168), mix(rise, PAL.greenDark, 0.5), 140);
  }
  // haze between the ridge and the town (translucent, so the road shows through it)
  for (let y = 120; y < 176; y++) r.rect(0, y, w, 1, mix(PAL.coldLight, PAL.paperShadow, 0.3), Math.floor(((y - 120) / 56) * 120));
  // The Rise Road: a pale track narrowing as it climbs, with a fence of posts beside it.
  const road = mix(PAL.stone, rise, 0.35);
  r.poly([[440, 170], [462, 170], [492, 122], [520, 100], [516, 99], [486, 120]], road);
  r.poly([[446, 170], [452, 170], [488, 121], [486, 120]], mix(road, PAL.paperLight, 0.25), 150);
  for (let k = 0; k < 9; k++) {
    const t = k / 8;
    const fx = 468 + t * 52,
      fy = 168 - t * 70;
    r.rect(fx, fy - 3 + t * 1.5, 1, Math.max(2, 4 - t * 2), mix(PAL.sootDark, rise, 0.3));
  }
  // the gate: two posts, the bar, a chain and a sign
  r.rect(510, 88, 2, 12, PAL.sootDark);
  r.rect(524, 88, 2, 12, PAL.sootDark);
  r.rect(510, 92, 16, 1, PAL.sootDark);
  r.rect(512, 95, 12, 1, PAL.steelDark);
  r.rect(514, 84, 8, 5, PAL.paperLight);
  r.rect(514, 86, 8, 1, PAL.stampRed);
  // far terraces: a cold silhouette band with a few chimneys smoking
  const farWall = mix(PAL.cold, PAL.brickDark, 0.3);
  let fx = 250;
  while (fx < w) {
    const bw = rng.int(44, 70),
      bh = rng.int(60, 92);
    const top = 236 - bh;
    r.rect(fx, top, bw, bh, farWall);
    r.poly([[fx - 2, top + 1], [fx + bw + 2, top + 1], [fx + bw - 6, top - 9], [fx + 6, top - 9]], mix(PAL.coldDark, PAL.soot, 0.4));
    const cx = fx + rng.int(8, bw - 14);
    r.rect(cx, top - 16, 7, 9, mix(PAL.coldDark, PAL.soot, 0.4));
    for (let k = 0; k < 2; k++) r.rect(cx + 1 + k * 3, top - 19, 2, 3, mix(PAL.brick, PAL.cold, 0.5));
    if (rng.chance(0.6)) smoke(r, cx + 3, top - 22, rng, mix(PAL.coldLight, PAL.paperLight, 0.2), 50);
    for (let wy = top + 8; wy < 226; wy += 16)
      for (let wx = fx + 6; wx < fx + bw - 9; wx += 14) {
        r.rect(wx, wy, 7, 9, rng.chance(0.08) ? PAL.lampDim : mix(PAL.cold, PAL.coldDark, 0.45));
        r.rect(wx + 3, wy, 1, 9, farWall);
      }
    fx += bw;
  }
  // the canal wall behind the street, with iron railings
  r.rect(250, 230, 390, 20, mix(PAL.stoneDark, PAL.cold, 0.3));
  r.rect(250, 230, 390, 1, PAL.stone);
  for (let x = 250; x < w; x += 18) r.rect(x, 231, 1, 19, mix(PAL.stoneDark, PAL.black, 0.2));
  r.rect(250, 222, 390, 1, PAL.sootDark);
  for (let x = 252; x < w; x += 5) {
    r.rect(x, 222, 1, 8, PAL.sootDark);
    r.set(x, 221, PAL.sootDark);
  }

  // ---- the near terrace on the left: brick, sash windows, a door with a fanlight, a drainpipe
  bricks(r, 0, 54, 262, 196, rng, { base: PAL.brick, dark: PAL.brickDark, light: PAL.brickLight, mortar: mix(PAL.soot, PAL.brick, 0.35) }, 12, 5);
  // soot from the chimneys streaks down the brick
  for (let i = 0; i < 14; i++) {
    const sx = rng.int(0, 260);
    r.vgrad(sx, 54, rng.int(4, 10), rng.int(20, 70), mix(PAL.sootDark, PAL.brick, 0.4), PAL.brick, 3);
  }
  // cornice and parapet
  r.rect(0, 46, 264, 8, mix(PAL.stone, PAL.paperShadow, 0.15));
  r.rect(0, 46, 264, 1, PAL.stoneLight);
  r.rect(0, 53, 264, 1, PAL.sootDark);
  for (let x = 2; x < 262; x += 8) r.rect(x, 50, 4, 2, PAL.stoneLight);
  r.rect(0, 30, 262, 16, mix(PAL.brickDark, PAL.soot, 0.3));
  for (const cx of [40, 180]) {
    r.rect(cx, 14, 22, 18, mix(PAL.brickDark, PAL.soot, 0.2));
    for (let k = 0; k < 3; k++) r.rect(cx + 2 + k * 7, 8, 5, 7, mix(PAL.brick, PAL.sepia, 0.3));
    smoke(r, cx + 10, 4, rng, mix(PAL.coldLight, PAL.paperLight, 0.25), 55);
  }
  // string course between floors
  r.rect(0, 140, 262, 4, mix(PAL.stone, PAL.paperShadow, 0.2));
  r.rect(0, 140, 262, 1, PAL.stoneLight);
  for (const x of [14, 70, 126]) {
    sashWindow(r, x, 72, 28, 52, PAL.cold, PAL.paperShadow, false);
    sashWindow(r, x, 156, 28, 50, PAL.cold, PAL.paperShadow, x === 70);
  }
  // window-box geraniums on one sill, a cat on another
  r.rect(68, 209, 32, 5, PAL.woodDark);
  for (let k = 0; k < 6; k++) r.circle(72 + k * 5, 207, 2, k % 2 ? PAL.stampRed : PAL.stampGreen);
  r.ellipse(132, 125, 6, 3, PAL.sootDark);
  r.circle(137, 122, 2.5, PAL.sootDark);
  r.set(136, 119, PAL.sootDark).set(139, 119, PAL.sootDark);
  r.line(126, 126, 123, 131, PAL.sootDark);
  // the door: steps, a fanlight, a brass number
  r.rect(176, 178, 34, 72, mix(PAL.stone, PAL.paperShadow, 0.2));
  r.rect(180, 186, 26, 64, mix(PAL.stampGreen, PAL.sootDark, 0.55));
  bevelEdges(r, 180, 186, 26, 64, mix(PAL.stampGreen, PAL.paperLight, 0.2), PAL.sootDark);
  r.ellipse(193, 186, 13, 7, mix(PAL.stone, PAL.paperShadow, 0.2));
  r.ellipse(193, 186, 11, 5, mix(PAL.lampDim, PAL.cold, 0.4));
  for (let k = -2; k <= 2; k++) r.line(193, 186, 193 + k * 5, 181, mix(PAL.stone, PAL.paperShadow, 0.2));
  r.rect(176, 186, 34, 2, mix(PAL.stone, PAL.paperShadow, 0.2));
  r.circle(202, 220, 1.5, PAL.brass);
  r.rect(190, 200, 6, 3, PAL.brass);
  r.rect(174, 246, 38, 4, PAL.stone);
  r.rect(172, 248, 42, 2, PAL.stoneDark);
  // the drainpipe
  r.rect(160, 46, 4, 204, PAL.sootDark);
  r.rect(160, 46, 1, 204, PAL.steelDark);
  for (let y = 70; y < 250; y += 36) r.rect(158, y, 8, 2, PAL.sootDark);
  r.rect(156, 244, 10, 6, PAL.sootDark);
  // the railway arch at the end of the terrace (the chalk heron goes on its pier)
  r.rect(212, 54, 50, 196, mix(PAL.brickDark, PAL.soot, 0.15));
  bricks(r, 214, 60, 46, 190, rng, { base: mix(PAL.brick, PAL.soot, 0.25), dark: PAL.brickDark, light: mix(PAL.brickLight, PAL.soot, 0.2), mortar: mix(PAL.soot, PAL.brick, 0.25) }, 10, 4);
  r.rect(212, 54, 2, 196, PAL.sootDark);
  r.rect(260, 54, 2, 196, mix(PAL.brickLight, PAL.paperShadow, 0.2));
  // under the arch's spring: the dark mouth of the passage behind the posters
  r.rect(250, 102, 20, 6, mix(PAL.stone, PAL.paperShadow, 0.2));

  // ---- the poster hoarding (posters are pasted at runtime)
  r.rect(266, 116, 128, 108, PAL.woodDark);
  r.rect(270, 120, 120, 100, mix(PAL.wood, PAL.soot, 0.35));
  for (let x = 270; x < 390; x += 10) r.rect(x, 120, 1, 100, mix(PAL.wood, PAL.soot, 0.55));
  // torn scraps of older posters
  for (let i = 0; i < 9; i++) r.rect(272 + rng.int(0, 110), 122 + rng.int(0, 90), rng.int(4, 10), rng.int(3, 8), mix(PAL.paperShadow, PAL.paper, rng.float(0, 1)), 200);
  r.rect(266, 116, 128, 2, mix(PAL.woodLight, PAL.paperShadow, 0.3));
  r.rect(266, 224, 128, 2, PAL.black, 100);

  // ---- pavement and road
  r.rect(0, 250, w, 20, mix(PAL.stoneDark, PAL.stone, 0.35));
  for (let x = 0; x < w; x += 28) r.rect(x, 250, 1, 20, PAL.coldDark);
  r.rect(0, 259, w, 1, mix(PAL.coldDark, PAL.stoneDark, 0.5));
  r.rect(0, 250, w, 1, PAL.stoneLight);
  r.rect(0, 268, w, 2, PAL.stone); // kerb
  r.rect(0, 270, w, 2, PAL.sootDark);
  // setts, wet: rows of rounded stones with sky reflected on their crowns
  const sett = mix(PAL.soot, PAL.cold, 0.35);
  r.rect(0, 272, w, 88, mix(sett, PAL.black, 0.25));
  for (let row = 0; 272 + row * 7 < h; row++) {
    const y = 272 + row * 7;
    const sw = 12 + Math.floor(row * 0.8);
    for (let x = (row % 2) * Math.floor(sw / 2) - sw; x < w; x += sw) {
      r.rect(x + 1, y + 1, sw - 2, 5, mix(sett, PAL.coldLight, rng.float(0, 0.18)));
      r.rect(x + 2, y + 1, sw - 5, 1, mix(PAL.coldLight, PAL.paperLight, 0.3), 90);
    }
  }
  // tram rails along the road, and a puddle catching the lamp
  for (const ry of [300, 312]) {
    r.rect(0, ry, w, 2, PAL.steelDark);
    r.rect(0, ry, w, 1, PAL.steel);
  }
  r.ellipse(560, 332, 60, 9, mix(PAL.coldLight, PAL.cold, 0.4), 190);
  r.ellipse(600, 330, 8, 3, PAL.lamp, 120);
  for (let k = 0; k < 6; k++) r.rect(512 + k * 14, 331, 10, 1, PAL.paperLight, 60);

  // ---- the Murmur kiosk: cast iron and blue enamel, a canopy, a lit screen, a coin box
  paintKioskBooth(r, rng);

  // ---- a gas lamp at the right, lit even by day under this sky
  r.rect(600, 120, 5, 130, PAL.sootDark);
  r.rect(601, 120, 1, 130, PAL.steelDark);
  r.rect(596, 244, 13, 6, PAL.sootDark);
  r.rect(598, 150, 9, 2, PAL.sootDark); // ladder bar
  r.poly([[592, 104], [613, 104], [608, 120], [597, 120]], PAL.sootDark);
  r.rect(596, 106, 13, 11, mix(PAL.lamp, PAL.paperLight, 0.3));
  r.rect(602, 106, 1, 11, PAL.sootDark);
  r.poly([[590, 104], [615, 104], [602, 96]], PAL.sootDark);
  glow(r, 602, 112, 40, 30, PAL.lamp, 70);
  // the canal edge at the far right
  r.rect(530, 262, 110, 6, PAL.stone);
  r.rect(530, 262, 110, 1, PAL.stoneLight);

  // the air: damp light from the left, the street darker at its edges
  glow(r, 0, 0, 300, 200, PAL.paperLight, 30);
  vignette(r, 110);
  return r;
}

/** The kiosk on Coalgate (x 440..524, y 130..254). The scene writes THE MURMUR on its canopy at (480, 138). */
function paintKioskBooth(r: Raster, rng: Rng): void {
  const enamel = mix(PAL.inkBlue, PAL.stampBlue, 0.35);
  const enamelDark = mix(enamel, PAL.black, 0.4);
  const enamelLight = mix(enamel, PAL.paperLight, 0.25);
  const iron = PAL.sootDark;
  // shadow on the pavement
  r.rect(444, 250, 88, 4, PAL.black, 90);
  // plinth
  r.rect(440, 238, 84, 14, mix(PAL.stoneDark, PAL.soot, 0.3));
  r.rect(440, 238, 84, 1, PAL.stone);
  // the cabinet with fluted iron pilasters
  r.rect(444, 146, 76, 92, enamel);
  for (const px of [444, 514]) {
    r.rect(px, 146, 6, 92, iron);
    r.rect(px + 1, 146, 1, 92, PAL.steelDark);
    r.rect(px + 3, 146, 1, 92, PAL.steelDark);
    r.rect(px - 1, 230, 8, 8, iron);
  }
  r.rect(450, 146, 64, 1, enamelLight);
  // the canopy with a crest and scalloped valance
  r.poly([[432, 144], [532, 144], [524, 128], [440, 128]], enamelDark);
  r.rect(432, 144, 100, 4, iron);
  for (let x = 434; x < 530; x += 8) r.ellipse(x + 4, 148, 4, 2, iron);
  r.rect(440, 128, 84, 1, enamelLight);
  r.poly([[472, 128], [488, 128], [480, 120]], iron);
  r.circle(480, 118, 3, PAL.brass);
  // the name panel (the scene letters it)
  r.rect(452, 132, 56, 10, mix(enamelDark, PAL.black, 0.3));
  r.outline(452, 132, 56, 10, PAL.brass);
  // screen: a bezel and a green glow
  r.rect(452, 156, 60, 46, iron);
  bevelEdges(r, 452, 156, 60, 46, PAL.steel, PAL.black);
  r.rect(456, 160, 52, 38, PAL.terminalBg);
  for (let y = 162; y < 196; y += 4) r.rect(459, y, rng.int(18, 44), 1, mix(PAL.terminalBg, PAL.terminalGreen, 0.55));
  r.rect(459, 162, 20, 1, PAL.terminalGreen);
  for (let y = 160; y < 198; y += 2) r.rect(456, y, 52, 1, PAL.black, 40);
  glow(r, 482, 179, 44, 34, PAL.terminalGreen, 40);
  r.line(458, 196, 474, 162, PAL.white, 30);
  // the keyboard shelf: three rows of worn keys on a brass-edged plate
  r.rect(448, 206, 68, 3, PAL.brass);
  r.rect(450, 209, 64, 12, PAL.steelDark);
  for (let row = 0; row < 3; row++)
    for (let k = 0; k < 10; k++) {
      const kx = 452 + k * 6 + (row % 2) * 2,
        ky = 210 + row * 4;
      r.rect(kx, ky, 4, 3, rng.chance(0.12) ? PAL.paperShadow : PAL.paperLight);
      r.rect(kx, ky + 2, 4, 1, PAL.paperDark);
    }
  // the coin box: a slot, a returned-coin cup, a printed card ("ONE FARTHING A QUERY")
  r.rect(454, 224, 56, 14, mix(enamelDark, PAL.soot, 0.3));
  r.rect(458, 228, 10, 2, PAL.black);
  r.rect(458, 228, 10, 1, PAL.brass);
  r.rect(470, 228, 8, 6, mix(PAL.steelDark, PAL.black, 0.4));
  r.rect(484, 226, 22, 10, PAL.paperLight);
  for (let ln = 0; ln < 3; ln++) r.rect(486, 228 + ln * 3, 18 - (ln % 2) * 6, 1, PAL.inkFaded);
  // rivets
  for (const [x, y] of [[452, 150], [512, 150], [452, 202], [512, 202]] as [number, number][]) r.set(x, y, PAL.brass);
  // a wet sheen down the left of the cabinet
  r.rect(451, 148, 1, 88, PAL.white, 50);
}

// ---------------------------------------------------------------------------
// The Murmur's screen housing (bg.kiosk)
// ---------------------------------------------------------------------------

export function paintKioskScreen(w: number, h: number, rng: Rng): Raster {
  const r = new Raster(w, h);
  // the enamel cabinet face, chipped and rain-streaked
  const enamel = mix(PAL.inkBlue, PAL.stampBlue, 0.3);
  r.vgrad(0, 0, w, h, mix(enamel, PAL.paperLight, 0.08), mix(enamel, PAL.black, 0.3), 6);
  for (let i = 0; i < 40; i++) r.ellipse(rng.int(0, w), rng.int(0, h), rng.int(1, 3), rng.int(1, 2), mix(PAL.steelDark, PAL.soot, 0.4)); // chips
  for (let i = 0; i < 26; i++) {
    const x = rng.int(0, w);
    r.rect(x, rng.int(0, 20), 1, rng.int(20, 120), PAL.white, 18);
  }
  // the bezel: cast iron with a brass inner lip
  r.rect(16, 14, w - 32, h - 28, PAL.sootDark);
  bevelEdges(r, 16, 14, w - 32, h - 28, PAL.steel, PAL.black);
  r.rect(22, 20, w - 44, h - 40, mix(PAL.sootDark, PAL.black, 0.3));
  r.outline(26, 22, w - 52, h - 44, PAL.brass);
  r.outline(27, 23, w - 54, h - 46, mix(PAL.brass, PAL.black, 0.4));
  // the glass: a deep green CRT, brighter at its middle, with scanlines and rounded corners
  const gx = 30,
    gy = 26,
    gw = w - 60,
    gh = h - 52;
  r.rect(gx, gy, gw, gh, PAL.terminalBg);
  glow(r, gx + gw / 2, gy + gh / 2, gw * 0.7, gh * 0.75, mix(PAL.terminalBg, PAL.terminalGreen, 0.25), 90, gx, gy, gx + gw, gy + gh);
  for (let y = gy; y < gy + gh; y += 2) r.rect(gx, y, gw, 1, PAL.black, 46);
  // the tube's curvature: the corners fall into the dark
  for (const [cx, cy] of [[gx, gy], [gx + gw, gy], [gx, gy + gh], [gx + gw, gy + gh]] as [number, number][]) glow(r, cx, cy, 60, 40, PAL.black, 170, gx, gy, gx + gw, gy + gh);
  r.rect(gx, gy, gw, 1, PAL.black, 160);
  r.rect(gx, gy + gh - 1, gw, 1, PAL.black, 160);
  // a glare across the glass
  r.poly([[gx + 40, gy], [gx + 140, gy], [gx + 40, gy + 70]], PAL.white, 8);
  // the brass maker's plate at the top: engraved (lettering is the scene's), with screws
  r.rect(w / 2 - 66, 2, 132, 12, mix(PAL.brass, PAL.sepia, 0.2));
  r.rect(w / 2 - 66, 2, 132, 1, mix(PAL.brass, PAL.white, 0.4));
  r.rect(w / 2 - 66, 13, 132, 1, mix(PAL.brass, PAL.black, 0.4));
  r.outline(w / 2 - 63, 4, 126, 8, mix(PAL.brass, PAL.black, 0.3));
  for (let x = w / 2 - 50; x < w / 2 + 50; x += 6) r.rect(x, 7, 3, 1, mix(PAL.brass, PAL.black, 0.45));
  // rivets in the bezel corners and along the sides
  const rivet = (x: number, y: number) => {
    r.circle(x, y, 2, PAL.brass);
    r.set(x - 1, y - 1, mix(PAL.brass, PAL.white, 0.5));
  };
  for (const [x, y] of [[20, 18], [w - 21, 18], [20, h - 19], [w - 21, h - 19]] as [number, number][]) rivet(x, y);
  for (let y = 60; y < h - 40; y += 60) {
    rivet(20, y);
    rivet(w - 21, y);
  }
  // the coin slot and a pilot lamp at the foot of the bezel
  r.rect(w / 2 - 12, h - 10, 24, 4, PAL.sootDark);
  r.rect(w / 2 - 10, h - 9, 20, 2, PAL.black);
  r.rect(w / 2 - 12, h - 10, 24, 1, PAL.brass);
  r.circle(w - 60, h - 8, 2, PAL.terminalGreen);
  glow(r, w - 60, h - 8, 8, 6, PAL.terminalGreen, 90);
  return r;
}
