/**
 * The home-screen icon (Add to Home Screen on iPhone / iPad, docs/MOBILE.md): the office ledger's cover —
 * dark cloth, a brass rule, the heron in brass — drawn as pixel art on a 60-pixel grid and scaled up with
 * nearest-neighbour, so it reads as the game's own art. Writes assets/icons/icon-{180,192,512}.png.
 *
 *   npx tsx tools/make-icons.ts
 */
import { PNG } from 'pngjs';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { PAL } from '../src/ui/palette';

const N = 60;
type RGB = [number, number, number];
const rgb = (c: number): RGB => [(c >> 16) & 255, (c >> 8) & 255, c & 255];
const mix = (a: RGB, b: RGB, t: number): RGB => [0, 1, 2].map((i) => Math.round(a[i]! + (b[i]! - a[i]!) * t)) as RGB;

function base(): RGB[] {
  const cloth = rgb(0x2a2320),
    clothDark = rgb(0x1c1714),
    brass = rgb(PAL.brass),
    brassLight = rgb(0xe0c070),
    red = rgb(PAL.stampRed);
  const px: RGB[] = [];
  // Cloth with a faint weave, darker toward the edges.
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const edge = Math.min(x, y, N - 1 - x, N - 1 - y);
      const weave = (x * 7 + y * 13) % 5 === 0 ? 0.08 : (x + y) % 2 ? 0.03 : 0;
      px.push(mix(mix(clothDark, cloth, Math.min(1, edge / 14)), [0, 0, 0], weave));
    }
  const set = (x: number, y: number, c: RGB) => {
    if (x >= 0 && y >= 0 && x < N && y < N) px[y * N + x] = c;
  };
  // A double brass rule.
  for (let i = 5; i < N - 5; i++) {
    for (const [a, b] of [[5, i], [N - 6, i], [i, 5], [i, N - 6]] as const) set(a, b, brass);
    if (i > 7 && i < N - 8) for (const [a, b] of [[8, i], [N - 9, i], [i, 8], [i, N - 9]] as const) set(a, b, mix(brass, cloth, 0.45));
  }
  // The heron (fx_heron_emblem, 48×48, inked lines), in brass with a lit edge, centred.
  const em = PNG.sync.read(readFileSync('assets/placeholder/img/fx_heron_emblem.png'));
  const off = 14,
    scale = 32 / em.width;
  for (let y = 0; y < 32; y++)
    for (let x = 0; x < 32; x++) {
      const sx = Math.floor(x / scale),
        sy = Math.floor(y / scale);
      const i = (sy * em.width + sx) * 4;
      const a = em.data[i + 3]!,
        lum = (em.data[i]! + em.data[i + 1]! + em.data[i + 2]!) / 3;
      // The emblem is dark ink on clear: take the ink.
      if (a > 100 && lum < 160) set(off + x, off - 2 + y, y < 14 ? brassLight : brass);
    }
  // A red ribbon marker down from the top edge.
  for (let y = 0; y < 12; y++) for (let x = 47; x < 51; x++) set(x, y, y === 11 && (x === 47 || x === 50) ? cloth : mix(red, [0, 0, 0], x === 50 ? 0.25 : 0));
  return px;
}

function write(size: number, px: RGB[]): void {
  const png = new PNG({ width: size, height: size });
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const c = px[Math.floor((y * N) / size) * N + Math.floor((x * N) / size)]!;
      const i = (y * size + x) * 4;
      png.data[i] = c[0];
      png.data[i + 1] = c[1];
      png.data[i + 2] = c[2];
      png.data[i + 3] = 255;
    }
  writeFileSync(`assets/icons/icon-${size}.png`, PNG.sync.write(png));
}

mkdirSync('assets/icons', { recursive: true });
const px = base();
for (const s of [180, 192, 512]) write(s, px);
console.log('assets/icons: icon-180.png, icon-192.png, icon-512.png');
