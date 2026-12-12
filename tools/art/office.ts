/**
 * The finished-look painters for the Customs House on Tallow Quay: the clerk's booth (the top band of
 * the desk), the desk top, and the basement archive. Every object the scenes draw over or make
 * clickable stays where they expect it (docs/ART_AUDIO.md, tools/asset-defs.ts):
 *   booth (640×144) — window glass 12..332 × 6..122 (the hall behind; petitioners are drawn at runtime),
 *            counter ledge 0..340 × 122..144 (request tag, NEXT, bell at runtime), Oske's door
 *            344..388 × 74..144, clock centred (392,42) r 24 (hands at runtime), calendar 434..486 ×
 *            14..78 (date at runtime), notice board 500..592 × 10..80 (quota card 510..540 × 20..56; the
 *            permit key is pinned at runtime at 546..588), tube pipe x 612..622, outlet 604..630 × 88..98,
 *            basket 596..636 × 100..124 (a capsule lands at 616,112).
 *   surface (640×216, drawn at y 144) — blotter 150..480 × 14..206.
 *   archive (640×360) — four cabinets at x 20 + s·150, 140 × 220 from y 70; drawers 28×28 at
 *            (x0 + 8 + col·32, 90 + row·32); floor from y 290.
 */
import { Raster } from './raster';
import { Rng } from '../../src/sim/rng/rng';
import { PAL, mix } from '../../src/ui/palette';
import { bricks, person, planks, vignette } from './paint';
import { bevelEdges, contactShadow, glow } from './rooms';

// ---------------------------------------------------------------------------
// The booth
// ---------------------------------------------------------------------------

/** Civil-service paint: cream above the rail, a tired green below. */
const WALL = mix(PAL.paperShadow, PAL.green, 0.32);
const WALL_LIGHT = mix(WALL, PAL.paperLight, 0.1);
const WALL_DARK = mix(WALL, PAL.black, 0.1);
const DADO = mix(PAL.green, PAL.greenDark, 0.45);

function officeWall(r: Raster, rng: Rng): void {
  r.rect(0, 0, r.w, 96, WALL);
  // Distemper is never even: mottled, darker toward the ceiling, scuffed at shoulder height.
  r.vgrad(0, 0, r.w, 22, mix(WALL, PAL.black, 0.3), WALL, 5);
  r.speckle(336, 4, 304, 90, WALL_LIGHT, 0.03, rng);
  r.speckle(336, 4, 304, 90, WALL_DARK, 0.03, rng);
  r.ditherOver(336, 30, 304, 40, mix(WALL, PAL.paperLight, 0.2), 0.04);
  // cornice
  r.rect(0, 0, r.w, 4, mix(PAL.paperLight, PAL.paperShadow, 0.4));
  r.rect(0, 4, r.w, 1, mix(PAL.paperShadow, PAL.black, 0.3));
  for (let x = 1; x < r.w; x += 5) r.rect(x, 1, 2, 2, PAL.paperLight, 140);
  // a damp stain from the gutter, under the cornice by the tube
  glow(r, 584, 10, 26, 14, mix(PAL.sepia, PAL.paperDark, 0.5), 70);
  // dado rail
  r.rect(0, 94, r.w, 4, PAL.woodDark);
  r.rect(0, 94, r.w, 1, PAL.woodLight);
  r.rect(0, 97, r.w, 1, mix(PAL.woodDark, PAL.black, 0.4));
  // tongue-and-groove below it, painted green, the paint chipped where chairs knock it
  r.rect(0, 98, r.w, 46, DADO);
  for (let x = 2; x < r.w; x += 7) {
    r.rect(x, 98, 1, 46, mix(DADO, PAL.black, 0.35));
    r.rect(x + 1, 98, 1, 46, mix(DADO, PAL.paperLight, 0.12));
  }
  for (let i = 0; i < 26; i++) {
    const x = rng.int(340, 636),
      y = rng.int(118, 142);
    r.rect(x, y, rng.int(1, 3), 1, PAL.woodLight, 170);
  }
}

/** The public hall through the glass: tall arched windows, benches, the queue, tiles. */
function publicHall(r: Raster, rng: Rng): void {
  const wx = 12,
    wy = 6,
    ww = 320,
    wh = 116;
  // the far wall, cool grey stone
  r.vgrad(wx, wy, ww, wh, mix(PAL.paperShadow, PAL.cold, 0.5), mix(PAL.soot, PAL.cold, 0.45), 8);
  // pilasters between the windows
  for (let k = 0; k < 5; k++) {
    const px = wx + 12 + k * 76;
    r.rect(px, wy, 8, 80, mix(PAL.coldLight, PAL.paperShadow, 0.35));
    r.rect(px, wy, 1, 80, mix(PAL.coldLight, PAL.white, 0.2));
    r.rect(px + 7, wy, 1, 80, mix(PAL.cold, PAL.black, 0.2));
  }
  // tall arched windows with leaded panes and a grey morning in them
  for (let k = 0; k < 4; k++) {
    const ax = wx + 30 + k * 76;
    const sky = mix(PAL.coldLight, PAL.paperLight, 0.45);
    r.rect(ax, wy + 16, 28, 52, sky);
    r.ellipse(ax + 14, wy + 16, 14, 11, sky);
    r.vgrad(ax, wy + 40, 28, 28, sky, mix(sky, PAL.cold, 0.35), 4);
    for (let y = wy + 12; y < wy + 68; y += 9) r.rect(ax, y, 28, 1, mix(PAL.soot, PAL.cold, 0.3));
    r.rect(ax + 13, wy + 6, 2, 62, mix(PAL.soot, PAL.cold, 0.2));
    r.rect(ax - 1, wy + 68, 30, 2, mix(PAL.paperShadow, PAL.cold, 0.3)); // sill
    // light falling in on the floor
    glow(r, ax + 14, wy + 96, 26, 8, PAL.coldLight, 60, wx, wy, wx + ww, wy + wh);
  }
  // a pendant lamp hanging into the hall
  for (const lx of [wx + 70, wx + 222]) {
    r.rect(lx, wy, 1, 22, PAL.sootDark);
    r.poly([[lx - 7, wy + 28], [lx + 8, wy + 28], [lx + 4, wy + 22], [lx - 3, wy + 22]], mix(PAL.greenDark, PAL.soot, 0.3));
    r.rect(lx - 2, wy + 28, 5, 2, PAL.lamp);
    glow(r, lx, wy + 32, 22, 14, PAL.lamp, 55, wx, wy, wx + ww, wy + wh);
  }
  // the floor: worn black-and-white tiles, foreshortened
  const fy = wy + 80;
  r.rect(wx, fy, ww, wh - 80, mix(PAL.soot, PAL.stoneDark, 0.5));
  for (let row = 0; row < 6; row++) {
    const y = fy + row * 6;
    const tw = 10 + row * 3;
    for (let x = wx - (row % 2) * tw * 0.5; x < wx + ww; x += tw * 2) r.rect(x, y, tw, 6, mix(PAL.stone, PAL.cold, 0.4), 60);
  }
  r.rect(wx, fy, ww, 1, mix(PAL.soot, PAL.black, 0.3));
  // benches along the wall
  for (let i = 0; i < 3; i++) {
    const bx = wx + 18 + i * 100;
    r.rect(bx, wy + 72, 62, 4, PAL.woodDark);
    r.rect(bx, wy + 72, 62, 1, PAL.wood);
    r.rect(bx + 3, wy + 76, 2, 5, PAL.woodDark);
    r.rect(bx + 57, wy + 76, 2, 5, PAL.woodDark);
  }
  // a rope on brass posts where the queue waits its turn
  for (const px of [wx + 212, wx + 300]) {
    r.rect(px, wy + 86, 2, 16, PAL.brass);
    r.rect(px - 1, wy + 100, 4, 2, mix(PAL.brass, PAL.woodDark, 0.4));
  }
  for (let x = wx + 213; x < wx + 300; x++) r.set(x, wy + 89 + Math.round(Math.sin(((x - wx - 213) / 87) * Math.PI) * 3), PAL.stampRed);
  // the queue, in coats and hats, far off
  for (let i = 0; i < 5; i++) person(r, wx + 228 + i * 16, wy + 102, 30 + rng.int(-3, 3), mix(PAL.soot, PAL.cold, 0.25), { hat: rng.chance(0.45), dress: rng.chance(0.3) });
  // the glass: a faint cool cast and long diagonal reflections
  r.rect(wx, wy, ww, wh, PAL.coldLight, 18);
  for (let i = 0; i < 6; i++) r.line(wx + 20 + i * 52, wy + wh - 4, wx + 62 + i * 52, wy + 4, PAL.white, 20);
  for (let i = 0; i < 3; i++) r.line(wx + 34 + i * 120, wy + wh - 10, wx + 70 + i * 120, wy + 14, PAL.white, 12);
}

/** The window surround: mahogany frame, brass glazing bars, a speaking grille and the counter. */
function windowAndCounter(r: Raster): void {
  const wx = 12,
    wy = 6,
    ww = 320,
    wh = 116;
  const frame = mix(PAL.woodDark, PAL.brickDark, 0.3);
  // the frame
  r.rect(0, 0, wx, 122, frame);
  r.rect(wx + ww, 0, 336 - wx - ww + 4, 122, frame);
  r.rect(0, 0, 340, wy, frame);
  bevelEdges(r, wx - 3, wy - 3, ww + 6, wh + 6, mix(frame, PAL.black, 0.4), mix(frame, PAL.woodLight, 0.5));
  r.outline(wx - 1, wy - 1, ww + 2, wh + 2, mix(PAL.brass, PAL.woodDark, 0.4));
  // brass glazing bars at the top, where the glass is panelled
  for (let x = wx + 40; x < wx + ww; x += 80) {
    r.rect(x, wy, 2, 40, mix(PAL.brass, PAL.woodDark, 0.35));
    r.rect(x, wy, 1, 40, mix(PAL.brass, PAL.white, 0.2));
  }
  r.rect(wx, wy + 40, ww, 1, mix(PAL.brass, PAL.woodDark, 0.35));
  // the speaking grille: a brass plate pierced in a fan
  const gx = wx + ww / 2 - 18;
  r.rect(gx, wy + 3, 36, 11, mix(PAL.brass, PAL.woodDark, 0.25));
  r.rect(gx, wy + 3, 36, 1, mix(PAL.brass, PAL.white, 0.35));
  r.rect(gx, wy + 13, 36, 1, mix(PAL.brass, PAL.black, 0.4));
  for (let x = gx + 3; x < gx + 34; x += 3) r.rect(x, wy + 5, 1, 7, mix(PAL.brass, PAL.black, 0.6));
  r.circle(gx + 2, wy + 8, 1, mix(PAL.brass, PAL.white, 0.3));
  r.circle(gx + 34, wy + 8, 1, mix(PAL.brass, PAL.white, 0.3));
  // the counter: walnut top with a brass nosing and a well where papers pass under the glass
  r.rect(0, 122, 340, 22, PAL.wood);
  for (let y = 126; y < 144; y += 3) r.rect(0, y, 340, 1, mix(PAL.wood, PAL.woodDark, 0.35), 120);
  r.rect(0, 122, 340, 2, mix(PAL.brass, PAL.woodLight, 0.4));
  r.rect(0, 124, 340, 1, mix(PAL.woodDark, PAL.black, 0.3));
  r.rect(wx + 100, 124, 120, 4, mix(PAL.woodDark, PAL.black, 0.35));
  r.rect(wx + 100, 127, 120, 1, PAL.woodLight, 120);
  // wear: the counter is paler where elbows rest
  r.ditherOver(40, 130, 120, 10, PAL.woodLight, 0.12);
  r.rect(0, 143, 340, 1, mix(PAL.woodDark, PAL.black, 0.5));
}

/** Oske's door, half-glazed: frosted glass with the lamp on behind it. */
function oskeDoor(r: Raster): void {
  const paint = mix(PAL.woodDark, PAL.green, 0.2);
  const light = mix(paint, PAL.paperLight, 0.2);
  const dark = mix(paint, PAL.black, 0.4);
  // architrave
  r.rect(342, 72, 48, 72, mix(PAL.woodDark, PAL.black, 0.15));
  bevelEdges(r, 342, 72, 48, 72, mix(PAL.woodLight, PAL.woodDark, 0.3), mix(PAL.woodDark, PAL.black, 0.5));
  // the door
  r.rect(346, 76, 40, 68, paint);
  bevelEdges(r, 346, 76, 40, 68, light, dark);
  // frosted glass, warm: he is in
  r.rect(350, 80, 32, 30, mix(PAL.paperLight, PAL.lamp, 0.25));
  glow(r, 366, 95, 18, 15, PAL.lamp, 90, 350, 80, 382, 110);
  r.ditherOver(350, 80, 32, 30, PAL.paperShadow, 0.18);
  bevelEdges(r, 350, 80, 32, 30, dark, light);
  // a bottom panel
  r.rect(351, 116, 30, 26, mix(paint, light, 0.15));
  bevelEdges(r, 351, 116, 30, 26, dark, light);
  // brass knob and finger plate
  r.rect(380, 112, 3, 14, mix(PAL.brass, PAL.woodDark, 0.25));
  r.circle(380, 124, 2, PAL.brass);
  r.set(379, 123, mix(PAL.brass, PAL.white, 0.5));
}

/** A railway-office wall clock: a mahogany case, cream dial, black chapter ring. */
function wallClock(r: Raster): void {
  const cx = 392,
    cy = 42;
  r.circle(cx + 2, cy + 3, 25, PAL.black, 70);
  r.circle(cx, cy, 25, mix(PAL.woodDark, PAL.brickDark, 0.3));
  r.ring(cx, cy, 25, mix(PAL.woodLight, PAL.woodDark, 0.3), 1);
  r.circle(cx, cy, 22, mix(PAL.brass, PAL.woodDark, 0.3));
  r.circle(cx, cy, 21, PAL.cream);
  glow(r, cx - 6, cy - 7, 14, 12, PAL.white, 70);
  r.ring(cx, cy, 19, PAL.inkSoft, 1, 140);
  for (let k = 0; k < 60; k++) {
    const a = (k / 60) * Math.PI * 2;
    const big = k % 5 === 0;
    for (let d = big ? 15 : 17; d <= 18; d++) r.set(cx + Math.cos(a) * d, cy + Math.sin(a) * d, PAL.ink, big ? 255 : 150);
  }
  // the bracket it hangs from, and a brass plate under it where the clerk's time is lettered
  r.rect(cx - 3, cy - 30, 6, 5, mix(PAL.brass, PAL.woodDark, 0.4));
  r.rect(cx - 13, cy + 27, 26, 9, PAL.black, 60);
  r.rect(cx - 14, cy + 26, 26, 9, mix(PAL.brass, PAL.woodDark, 0.15));
  r.rect(cx - 14, cy + 26, 26, 1, mix(PAL.brass, PAL.white, 0.35));
  r.rect(cx - 13, cy + 27, 24, 7, mix(PAL.cream, PAL.brass, 0.2));
}

/** A tear-off calendar block on a nail, with the stubs of torn days along its head. */
function calendarBlock(r: Raster): void {
  const x = 434,
    y = 14,
    w = 52,
    h = 64;
  r.rect(x + 2, y + 3, w, h, PAL.black, 70);
  // the board it is glued to
  r.rect(x - 2, y - 2, w + 4, h + 6, mix(PAL.woodDark, PAL.brickDark, 0.3));
  r.rect(x, y, w, h, PAL.paperLight);
  r.vgrad(x, y + 14, w, h - 14, PAL.paperLight, mix(PAL.paperLight, PAL.paperShadow, 0.35), 4);
  r.rect(x, y, w, 14, PAL.stampRed);
  r.rect(x, y, w, 1, mix(PAL.stampRed, PAL.white, 0.3));
  // torn stubs of the days gone
  for (let xx = x; xx < x + w; xx += 2) r.set(xx, y + 14, PAL.paper);
  r.rect(x, y + h, w, 2, mix(PAL.paperShadow, PAL.paperDark, 0.5));
  r.rect(x, y + h + 2, w, 1, PAL.paperDark);
  // rings
  r.rect(x + 6, y - 4, 3, 7, PAL.steel);
  r.rect(x + 43, y - 4, 3, 7, PAL.steel);
}

/** The notice board, the quota card on it (the permit key is pinned at runtime). */
function noticeBoard(r: Raster, rng: Rng): void {
  r.rect(502, 12, 92, 70, PAL.black, 70);
  r.rect(500, 10, 92, 70, mix(PAL.woodDark, PAL.brickDark, 0.25));
  bevelEdges(r, 500, 10, 92, 70, mix(PAL.woodLight, PAL.woodDark, 0.2), mix(PAL.woodDark, PAL.black, 0.5));
  r.rect(503, 13, 86, 64, PAL.cork);
  r.speckle(503, 13, 86, 64, PAL.corkDark, 0.18, rng);
  r.speckle(503, 13, 86, 64, mix(PAL.cork, PAL.paperLight, 0.3), 0.05, rng);
  // old pin holes
  for (let i = 0; i < 12; i++) r.set(rng.int(506, 586), rng.int(16, 74), PAL.sootDark);
  // the quota card
  r.rect(511, 21, 30, 36, PAL.black, 60);
  r.rect(510, 20, 30, 36, PAL.paperLight);
  for (let y = 30; y < 56; y += 6) r.rect(512, y, 26, 1, PAL.stampBlue, 50);
  r.circle(525, 21, 2, PAL.stampRed);
  r.set(524, 20, mix(PAL.stampRed, PAL.white, 0.5));
  // a corner of an old notice under it, curling
  r.rect(512, 60, 40, 14, mix(PAL.paper, PAL.paperShadow, 0.4));
  for (let y = 63; y < 72; y += 3) r.rect(515, y, 30, 1, PAL.inkFaded, 90);
  r.circle(531, 61, 1.5, PAL.brass);
}

/** The pneumatic tube: a brass pipe from the ceiling, clamps, a bell-mouthed outlet and a wire basket. */
function tube(r: Raster): void {
  const brass = PAL.brass;
  const dark = mix(PAL.brass, PAL.woodDark, 0.45);
  const shine = mix(PAL.brass, PAL.white, 0.35);
  r.rect(612, 0, 10, 90, brass);
  r.rect(613, 0, 1, 90, shine);
  r.rect(620, 0, 2, 90, dark);
  for (const y of [18, 52]) {
    r.rect(608, y, 18, 4, mix(PAL.steel, PAL.steelDark, 0.4));
    r.rect(608, y, 18, 1, PAL.steel);
    r.rect(609, y + 1, 1, 2, PAL.sootDark);
    r.rect(624, y + 1, 1, 2, PAL.sootDark);
  }
  // a little gauge on the line
  r.circle(630, 38, 4, PAL.steelDark);
  r.circle(630, 38, 3, PAL.cream);
  r.line(630, 38, 632, 36, PAL.stampRed);
  r.rect(622, 37, 4, 2, dark);
  // the outlet: a bell mouth
  r.poly([[606, 98], [628, 98], [624, 88], [610, 88]], brass);
  r.rect(606, 97, 22, 2, dark);
  r.line(611, 89, 607, 97, shine);
  // the wire basket, woven, with a brass rim
  r.rect(598, 124, 40, 2, PAL.black, 60);
  for (let x = 597; x < 636; x += 3) r.line(x, 102, x + 1, 123, PAL.steelDark);
  for (let y = 105; y < 124; y += 4) r.rect(597, y, 39, 1, PAL.steel, 150);
  r.rect(596, 100, 40, 2, mix(PAL.brass, PAL.woodDark, 0.2));
  r.rect(596, 100, 40, 1, shine);
  r.rect(597, 122, 38, 2, PAL.steelDark);
}

export function paintBooth(w: number, h: number, rng: Rng): Raster {
  const r = new Raster(w, h);
  officeWall(r, rng);
  publicHall(r, rng);
  windowAndCounter(r);
  oskeDoor(r);
  wallClock(r);
  calendarBlock(r);
  noticeBoard(r, rng);
  tube(r);
  // A ceiling lamp out of sight above the desk: a warm pool on the wall.
  glow(r, 470, 0, 190, 60, PAL.lamp, 40, 336, 0, 640, 96);
  // and the cool daylight from the hall spilling on the wall by the window
  glow(r, 340, 60, 30, 50, PAL.coldLight, 30, 336, 0, 346, 144);
  return r;
}

// ---------------------------------------------------------------------------
// The desk top
// ---------------------------------------------------------------------------

export function paintDeskSurface(w: number, h: number, rng: Rng): Raster {
  const r = new Raster(w, h);
  planks(r, 0, 0, w, h, rng, { base: PAL.wood, dark: PAL.woodDark, light: PAL.woodLight }, 26);
  // French polish: a soft sheen along the boards, darker where hands have not been
  for (let y = 4; y < h; y += 26) r.rect(0, y + 2, w, 1, PAL.woodLight, 60);
  glow(r, 320, 110, 340, 120, PAL.lamp, 26);
  // the back edge against the booth: a moulding in shadow
  r.rect(0, 0, w, 3, mix(PAL.woodLight, PAL.wood, 0.3));
  r.rect(0, 3, w, 2, PAL.woodDark);
  r.rect(0, 5, w, 4, PAL.black, 50);
  // the leather blotter, tooled in gold, with leather corners
  const bx = 150,
    by = 14,
    bw = 330,
    bh = 192;
  r.rect(bx + 3, by + 4, bw, bh, PAL.black, 80);
  const leather = mix(PAL.greenDark, PAL.soot, 0.2);
  r.rect(bx, by, bw, bh, leather);
  r.speckle(bx + 2, by + 2, bw - 4, bh - 4, mix(PAL.greenDark, PAL.green, 0.5), 0.05, rng);
  r.speckle(bx + 2, by + 2, bw - 4, bh - 4, mix(leather, PAL.black, 0.3), 0.05, rng);
  r.outline(bx, by, bw, bh, PAL.brass);
  r.outline(bx + 3, by + 3, bw - 6, bh - 6, mix(PAL.brass, leather, 0.55));
  r.outline(bx + 5, by + 5, bw - 10, bh - 10, mix(leather, PAL.black, 0.3));
  const corner = mix(PAL.brickDark, PAL.woodDark, 0.4);
  for (const [cx, cy, sx, sy] of [[bx, by, 1, 1], [bx + bw - 1, by, -1, 1], [bx, by + bh - 1, 1, -1], [bx + bw - 1, by + bh - 1, -1, -1]] as [number, number, number, number][]) {
    for (let i = 0; i < 18; i++) for (let j = 0; j < 18 - i; j++) r.set(cx + sx * j, cy + sy * i, corner);
    for (let i = 0; i < 18; i++) r.set(cx + sx * (17 - i), cy + sy * i, mix(PAL.brass, corner, 0.4));
  }
  // old ink stains and a ring where a cup stood
  for (let i = 0; i < 3; i++) r.ellipse(rng.int(176, 450), rng.int(34, 186), rng.int(3, 7), rng.int(2, 4), PAL.inkBlue, 70);
  r.ring(452, 186, 9, mix(PAL.sepiaDark, leather, 0.5), 1, 90);
  // pale wear where the papers are always slid
  r.ditherOver(200, 90, 200, 80, mix(leather, PAL.paperShadow, 0.3), 0.06);
  // a felt mat under the terminal, and the rack's shadow
  r.rect(352, 2, 134, 102, PAL.black, 40);
  // the desk's front edge, nearest the clerk
  r.rect(0, h - 4, w, 4, mix(PAL.woodDark, PAL.black, 0.2));
  r.rect(0, h - 4, w, 1, PAL.woodLight, 120);
  return r;
}

// ---------------------------------------------------------------------------
// The basement archive
// ---------------------------------------------------------------------------

export function paintArchive(w: number, h: number, rng: Rng): Raster {
  const r = new Raster(w, h);
  r.fill(mix(PAL.soot, PAL.sootDark, 0.5));
  // a brick vault: the arches of the old bonded warehouse
  bricks(r, 0, 0, w, 290, rng, { base: mix(PAL.brickDark, PAL.soot, 0.45), dark: PAL.sootDark, light: mix(PAL.brickDark, PAL.brick, 0.4), mortar: mix(PAL.sootDark, PAL.soot, 0.4) });
  for (let a = 0; a < 3; a++) {
    const cx = 106 + a * 214;
    for (let k = 0; k < 2; k++) for (let x = -108; x <= 108; x++) {
      const y = 52 - Math.sqrt(Math.max(0, 108 * 108 - x * x)) * 0.44 + k;
      r.set(cx + x, y, k ? PAL.sootDark : mix(PAL.brickLight, PAL.soot, 0.4));
    }
  }
  r.vgrad(0, 0, w, 70, PAL.black, mix(PAL.soot, PAL.sootDark, 0.5), 6);
  // pipes along the vault, with a valve wheel
  r.rect(0, 22, w, 4, mix(PAL.steelDark, PAL.soot, 0.3));
  r.rect(0, 22, w, 1, PAL.steel);
  r.rect(0, 30, w, 3, mix(PAL.brass, PAL.soot, 0.55));
  for (let x = 40; x < w; x += 120) r.rect(x, 20, 3, 15, PAL.sootDark);
  r.ring(560, 27, 5, PAL.stampRed, 1);
  // the cabinets: oak, with enamel section plates and brass label holders
  const sections = [PAL.paperShadow, PAL.gold, PAL.stampRed, PAL.verdigris];
  for (let s = 0; s < 4; s++) {
    const x0 = 20 + s * 150;
    r.rect(x0 + 4, 74, 140, 220, PAL.black, 110);
    r.bevel(x0, 70, 140, 220, PAL.wood, PAL.woodLight, PAL.woodDark);
    // a cornice on top
    r.rect(x0 - 3, 66, 146, 5, PAL.woodDark);
    r.rect(x0 - 3, 66, 146, 1, PAL.woodLight);
    // the section's enamel plate
    r.rect(x0 + 4, 74, 132, 10, sections[s] as number);
    r.rect(x0 + 4, 74, 132, 1, mix(sections[s] as number, PAL.white, 0.3));
    r.rect(x0 + 4, 83, 132, 1, mix(sections[s] as number, PAL.black, 0.4));
    for (let row = 0; row < 6; row++)
      for (let col = 0; col < 4; col++) {
        const dx = x0 + 8 + col * 32,
          dy = 90 + row * 32;
        r.bevel(dx, dy, 28, 28, PAL.woodLight, mix(PAL.woodLight, PAL.white, 0.2), PAL.woodDark);
        // grain
        for (let gy = dy + 3; gy < dy + 26; gy += 4) r.rect(dx + 2, gy, 24, 1, mix(PAL.woodLight, PAL.wood, 0.4), 120);
        // brass label holder with a card in it, and a cup pull
        r.rect(dx + 5, dy + 5, 18, 9, mix(PAL.brass, PAL.woodDark, 0.25));
        r.rect(dx + 6, dy + 6, 16, 7, PAL.paperLight);
        r.rect(dx + 10, dy + 18, 8, 4, mix(PAL.brass, PAL.woodDark, 0.3));
        r.rect(dx + 10, dy + 18, 8, 1, mix(PAL.brass, PAL.white, 0.3));
        r.rect(dx + 11, dy + 21, 6, 1, PAL.black, 90);
      }
  }
  // the floor: flagstones, wet in the corners
  r.rect(0, 290, w, 70, mix(PAL.stoneDark, PAL.soot, 0.45));
  for (let row = 0; row < 4; row++) {
    const y = 290 + row * 18;
    r.rect(0, y, w, 1, PAL.sootDark);
    for (let x = (row % 2) * 30; x < w; x += 60) r.rect(x, y, 1, 18, PAL.sootDark);
  }
  r.speckle(0, 292, w, 68, mix(PAL.stone, PAL.soot, 0.4), 0.04, rng);
  // the cabinets' shadows on the floor
  for (let s = 0; s < 4; s++) contactShadow(r, 20 + s * 150, 291, 140, 110);
  // the hanging bulb and its pool of light
  r.rect(w / 2, 0, 1, 40, PAL.sootDark);
  r.rect(w / 2 - 3, 36, 7, 4, PAL.steelDark);
  r.circle(w / 2, 44, 5, PAL.lamp);
  r.circle(w / 2 - 1, 43, 2, PAL.paperLight);
  glow(r, w / 2, 44, 420, 300, PAL.lamp, 52);
  glow(r, w / 2, 300, 200, 40, PAL.lamp, 30);
  vignette(r, 170);
  return r;
}
