/**
 * Font faces and text style presets. Sizes are logical pixels at 640×360; Text objects are rendered
 * at the zoom resolution so they stay crisp (DECISIONS D-002/D-003).
 */
import '@fontsource/pixelify-sans/400.css';
import '@fontsource/pixelify-sans/600.css';
import '@fontsource/silkscreen/400.css';
import '@fontsource/vt323/400.css';
import '@fontsource/special-elite/400.css';
import '@fontsource/caveat/400.css';
import '@fontsource/caveat/600.css';
import '@fontsource/cinzel/400.css';
import '@fontsource/cinzel/700.css';
import '@fontsource/im-fell-english/400.css';
import '@fontsource/atkinson-hyperlegible/400.css';
import '@fontsource/atkinson-hyperlegible/700.css';
import { hex, PAL } from './palette';
import type { Settings } from '../settings/settings';

export const FACES = {
  // UI text (speech, buttons, toasts, cards) is set in Atkinson Hyperlegible (Round 8): Pixelify Sans drew
  // "5" like "S" and "C" like "O" at the sizes the screen allows. Papers keep their typewriter, notes
  // their hand, the terminal its glow.
  ui: '"Atkinson Hyperlegible"',
  // Labels were Silkscreen, a pixel face that only draws true at multiples of 8 px: at the 4–6 px the
  // desk uses it smeared ("COMPARE" read "OOMPARE"). Atkinson Hyperlegible, bold capitals, reads at any
  // size and still looks printed (BaseScene.txt upper-cases label text).
  label: '"Atkinson Hyperlegible"',
  terminal: '"VT323"',
  type: '"Special Elite"',
  hand: '"Caveat"',
  stone: '"Cinzel"',
  news: '"IM Fell English"',
  readable: '"Atkinson Hyperlegible"',
  /** A rubber stamp's letters (large only: a pixel face, true at 8 px multiples). */
  stamp: '"Silkscreen"',
} as const;
export type Face = keyof typeof FACES;

/** Font families that must be loaded before any text is created. */
export const FONT_LOADS = [
  '16px "Pixelify Sans"',
  '600 16px "Pixelify Sans"',
  '16px "Silkscreen"',
  '16px "VT323"',
  '16px "Special Elite"',
  '16px "Caveat"',
  '600 16px "Caveat"',
  '16px "Cinzel"',
  '700 16px "Cinzel"',
  '16px "IM Fell English"',
  '16px "Atkinson Hyperlegible"',
  '700 16px "Atkinson Hyperlegible"',
];

/**
 * Pixelify Sans carries an "fi" ligature that draws as a lone "A" at our sizes ("the Arst person").
 * Canvas text ignores CSS font-variant-ligatures, but Chromium (the browser and Electron) honours
 * textRendering = 'optimizeSpeed', which turns ligatures off. Every Phaser Text measures and draws
 * after TextStyle.syncFont (also after its canvas is resized, which resets the context), so that is
 * the one place to set it.
 */
export function disableLigatures(TextStyle: { prototype: { syncFont(canvas: HTMLCanvasElement, context: CanvasRenderingContext2D): void } }): void {
  const sync = TextStyle.prototype.syncFont;
  TextStyle.prototype.syncFont = function (canvas, context) {
    sync.call(this, canvas, context);
    (context as CanvasRenderingContext2D & { textRendering?: string }).textRendering = 'optimizeSpeed';
  };
}

export async function loadFonts(): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) return;
  await Promise.all(FONT_LOADS.map((f) => document.fonts.load(f).catch(() => undefined)));
}

export interface TextOpts {
  face?: Face;
  size?: number;
  color?: number;
  bold?: boolean;
  align?: 'left' | 'center' | 'right';
  wrap?: number;
  lineSpacing?: number;
  stroke?: number;
  strokeThickness?: number;
  italic?: boolean;
  /** Content text that should never be swapped for the readable face (e.g. carved names). */
  fixedFace?: boolean;
  /** Print smaller than anyone is meant to read at a glance (a poster across the street): below the 5 px floor. */
  tiny?: boolean;
}

const MIN_SIZE = 5;

/** Faces replaced by the readable font when the accessibility option is on. */
const SWAPPABLE: Face[] = ['ui', 'label', 'type', 'terminal', 'news', 'hand'];

export function buildStyle(o: TextOpts, s: Pick<Settings, 'textScale' | 'readableFont' | 'highContrast'>): Phaser.Types.GameObjects.Text.TextStyle {
  let face: Face = o.face ?? 'ui';
  if (s.readableFont && !o.fixedFace && SWAPPABLE.includes(face)) face = 'readable';
  const base = o.size ?? 10;
  // Handwriting is drawn larger so it is legible at 2× zoom.
  const sizeBoost = face === 'hand' ? 1.25 : 1;
  // Nothing a player has to read is drawn smaller than 5 px (10 on screen at 2×); fitted labels shrink
  // by scale where they must, which keeps the glyphs whole.
  const size = Math.max(o.tiny ? 1 : MIN_SIZE, Math.round(base * s.textScale * sizeBoost));
  let color = o.color ?? PAL.ink;
  if (s.highContrast) color = contrastColor(color);
  const style: Phaser.Types.GameObjects.Text.TextStyle = {
    fontFamily: FACES[face],
    fontSize: `${size}px`,
    color: hex(color),
    align: o.align ?? 'left',
    fontStyle: [o.bold || (o.face === 'label' && face === 'label') ? 'bold' : '', o.italic ? 'italic' : ''].filter(Boolean).join(' ') || 'normal',
    lineSpacing: o.lineSpacing ?? Math.round(size * 0.15),
  };
  if (o.wrap) style.wordWrap = { width: o.wrap, useAdvancedWrap: true };
  if (o.stroke !== undefined) {
    style.stroke = hex(o.stroke);
    style.strokeThickness = o.strokeThickness ?? 2;
  }
  return style;
}

/** High-contrast mode: push text colours to near-black or near-white by luminance. */
export function contrastColor(c: number): number {
  const r = (c >> 16) & 255,
    g = (c >> 8) & 255,
    b = c & 255;
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum < 0.5 ? 0x000000 : 0xffffff;
}
