/**
 * Minimal RGBA raster for generating placeholder pixel art in Node.
 * Colours are 0xRRGGBB numbers (from src/ui/palette.ts); alpha is 0–255.
 */
import { PNG } from 'pngjs';
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { Rng } from '../../src/sim/rng/rng';
import { mix } from '../../src/ui/palette';

const BAYER4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

export class Raster {
  readonly data: Uint8Array;
  constructor(
    readonly w: number,
    readonly h: number,
  ) {
    this.data = new Uint8Array(w * h * 4);
  }

  set(x: number, y: number, c: number, a = 255): this {
    x = Math.floor(x);
    y = Math.floor(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h || a <= 0) return this;
    const i = (y * this.w + x) * 4;
    const r = (c >> 16) & 255,
      g = (c >> 8) & 255,
      b = c & 255;
    if (a >= 255) {
      this.data[i] = r;
      this.data[i + 1] = g;
      this.data[i + 2] = b;
      this.data[i + 3] = 255;
      return this;
    }
    const sa = a / 255;
    const da = (this.data[i + 3] as number) / 255;
    const oa = sa + da * (1 - sa);
    if (oa <= 0) return this;
    this.data[i] = Math.round((r * sa + (this.data[i] as number) * da * (1 - sa)) / oa);
    this.data[i + 1] = Math.round((g * sa + (this.data[i + 1] as number) * da * (1 - sa)) / oa);
    this.data[i + 2] = Math.round((b * sa + (this.data[i + 2] as number) * da * (1 - sa)) / oa);
    this.data[i + 3] = Math.round(oa * 255);
    return this;
  }

  get(x: number, y: number): { c: number; a: number } {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return { c: 0, a: 0 };
    const i = (y * this.w + x) * 4;
    return {
      c: ((this.data[i] as number) << 16) | ((this.data[i + 1] as number) << 8) | (this.data[i + 2] as number),
      a: this.data[i + 3] as number,
    };
  }

  fill(c: number, a = 255): this {
    return this.rect(0, 0, this.w, this.h, c, a);
  }

  rect(x: number, y: number, w: number, h: number, c: number, a = 255): this {
    const x0 = Math.max(0, Math.floor(x)),
      y0 = Math.max(0, Math.floor(y));
    const x1 = Math.min(this.w, Math.floor(x + w)),
      y1 = Math.min(this.h, Math.floor(y + h));
    for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) this.set(xx, yy, c, a);
    return this;
  }

  outline(x: number, y: number, w: number, h: number, c: number, a = 255): this {
    this.rect(x, y, w, 1, c, a);
    this.rect(x, y + h - 1, w, 1, c, a);
    this.rect(x, y + 1, 1, h - 2, c, a);
    this.rect(x + w - 1, y + 1, 1, h - 2, c, a);
    return this;
  }

  /** Bevelled panel: light top-left, dark bottom-right. */
  bevel(x: number, y: number, w: number, h: number, base: number, light: number, dark: number): this {
    this.rect(x, y, w, h, base);
    this.rect(x, y, w, 1, light);
    this.rect(x, y, 1, h, light);
    this.rect(x, y + h - 1, w, 1, dark);
    this.rect(x + w - 1, y, 1, h, dark);
    return this;
  }

  line(x0: number, y0: number, x1: number, y1: number, c: number, a = 255): this {
    x0 = Math.round(x0);
    y0 = Math.round(y0);
    x1 = Math.round(x1);
    y1 = Math.round(y1);
    const dx = Math.abs(x1 - x0),
      dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1,
      sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (;;) {
      this.set(x0, y0, c, a);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) {
        err += dy;
        x0 += sx;
      }
      if (e2 <= dx) {
        err += dx;
        y0 += sy;
      }
    }
    return this;
  }

  ellipse(cx: number, cy: number, rx: number, ry: number, c: number, a = 255): this {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const nx = (x + 0.5 - cx) / rx,
          ny = (y + 0.5 - cy) / ry;
        if (nx * nx + ny * ny <= 1) this.set(x, y, c, a);
      }
    }
    return this;
  }

  circle(cx: number, cy: number, r: number, c: number, a = 255): this {
    return this.ellipse(cx, cy, r, r, c, a);
  }

  ring(cx: number, cy: number, r: number, c: number, thickness = 1, a = 255): this {
    for (let y = Math.floor(cy - r - 1); y <= Math.ceil(cy + r + 1); y++) {
      for (let x = Math.floor(cx - r - 1); x <= Math.ceil(cx + r + 1); x++) {
        const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
        if (d <= r && d > r - thickness) this.set(x, y, c, a);
      }
    }
    return this;
  }

  /** Scanline polygon fill. */
  poly(points: [number, number][], c: number, a = 255): this {
    if (points.length < 3) return this;
    const ys = points.map((p) => p[1]);
    const minY = Math.max(0, Math.floor(Math.min(...ys)));
    const maxY = Math.min(this.h - 1, Math.ceil(Math.max(...ys)));
    for (let y = minY; y <= maxY; y++) {
      const yc = y + 0.5;
      const xs: number[] = [];
      for (let i = 0; i < points.length; i++) {
        const [x0, y0] = points[i] as [number, number];
        const [x1, y1] = points[(i + 1) % points.length] as [number, number];
        if ((y0 <= yc && y1 > yc) || (y1 <= yc && y0 > yc)) xs.push(x0 + ((yc - y0) / (y1 - y0)) * (x1 - x0));
      }
      xs.sort((p, q) => p - q);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        for (let x = Math.ceil((xs[k] as number) - 0.5); x <= Math.floor((xs[k + 1] as number) - 0.5); x++) this.set(x, y, c, a);
      }
    }
    return this;
  }

  /** Ordered-dither vertical gradient between two colours (pixel-art friendly). */
  vgrad(x: number, y: number, w: number, h: number, top: number, bottom: number, steps = 6): this {
    for (let yy = 0; yy < h; yy++) {
      const t = h <= 1 ? 0 : yy / (h - 1);
      for (let xx = 0; xx < w; xx++) {
        const threshold = ((BAYER4[(y + yy) & 3] as number[])[(x + xx) & 3] as number) / 16;
        const q = Math.min(steps, Math.floor(t * steps + threshold));
        this.set(x + xx, y + yy, mix(top, bottom, q / steps));
      }
    }
    return this;
  }

  /** Same horizontally. */
  hgrad(x: number, y: number, w: number, h: number, left: number, right: number, steps = 6): this {
    for (let xx = 0; xx < w; xx++) {
      const t = w <= 1 ? 0 : xx / (w - 1);
      for (let yy = 0; yy < h; yy++) {
        const threshold = ((BAYER4[(y + yy) & 3] as number[])[(x + xx) & 3] as number) / 16;
        const q = Math.min(steps, Math.floor(t * steps + threshold));
        this.set(x + xx, y + yy, mix(left, right, q / steps));
      }
    }
    return this;
  }

  /** Sprinkle noise pixels of a colour over a rect. */
  speckle(x: number, y: number, w: number, h: number, c: number, density: number, rng: Rng, a = 255): this {
    const n = Math.floor(w * h * density);
    for (let i = 0; i < n; i++) this.set(x + rng.int(0, w - 1), y + rng.int(0, h - 1), c, a);
    return this;
  }

  /** Dither-blend a colour over a rect at a ratio (0–1) using the Bayer matrix. */
  ditherOver(x: number, y: number, w: number, h: number, c: number, ratio: number): this {
    for (let yy = 0; yy < h; yy++)
      for (let xx = 0; xx < w; xx++) {
        const th = ((BAYER4[(y + yy) & 3] as number[])[(x + xx) & 3] as number) / 16;
        if (th < ratio) this.set(x + xx, y + yy, c);
      }
    return this;
  }

  /** Paste another raster (alpha-blended). */
  blit(src: Raster, dx: number, dy: number): this {
    for (let y = 0; y < src.h; y++)
      for (let x = 0; x < src.w; x++) {
        const { c, a } = src.get(x, y);
        if (a > 0) this.set(dx + x, dy + y, c, a);
      }
    return this;
  }

  /** Recolour every opaque pixel by a mapping function (e.g. sepia/cold grading). */
  map(fn: (c: number) => number): this {
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++) {
        const { c, a } = this.get(x, y);
        if (a > 0) {
          const i = (y * this.w + x) * 4;
          const n = fn(c);
          this.data[i] = (n >> 16) & 255;
          this.data[i + 1] = (n >> 8) & 255;
          this.data[i + 2] = n & 255;
        }
      }
    return this;
  }

  /** 1px dark outline around opaque shapes (sprite readability). */
  outlineAlpha(c: number): this {
    const copy = new Uint8Array(this.data);
    const opaque = (x: number, y: number) =>
      x >= 0 && y >= 0 && x < this.w && y < this.h && (copy[(y * this.w + x) * 4 + 3] as number) > 0;
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++) {
        if (opaque(x, y)) continue;
        if (opaque(x + 1, y) || opaque(x - 1, y) || opaque(x, y + 1) || opaque(x, y - 1)) this.set(x, y, c);
      }
    return this;
  }

  writePng(path: string): void {
    const png = new PNG({ width: this.w, height: this.h });
    png.data = Buffer.from(this.data);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, PNG.sync.write(png));
  }
}

/** Luminance-preserving tint (for sepia / cold grading). */
export function tintTo(c: number, dark: number, light: number): number {
  const r = (c >> 16) & 255,
    g = (c >> 8) & 255,
    b = c & 255;
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return mix(dark, light, lum);
}

export function readPngSize(buf: Buffer): { width: number; height: number } | null {
  // PNG signature + IHDR
  if (buf.length < 24 || buf.readUInt32BE(0) !== 0x89504e47) return null;
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}
