/**
 * Pixel-perfect integer zoom (DECISIONS D-002). The canvas is 640z × 360z; every camera zooms by z
 * from the top-left; Text objects render at resolution z so glyphs stay crisp.
 */
export const VIEW_W = 640;
export const VIEW_H = 360;

let zoom = 1;
const listeners = new Set<(z: number) => void>();

export function computeZoom(width: number, height: number): number {
  return Math.max(1, Math.floor(Math.min(width / VIEW_W, height / VIEW_H)));
}

export function getZoom(): number {
  return zoom;
}

export function setZoom(z: number): void {
  if (z === zoom) return;
  zoom = z;
  for (const l of listeners) l(z);
}

export function onZoomChange(fn: (z: number) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** A phone or tablet: no mouse wheel, no ESC, no physical keyboard to count on. */
export function isTouchDevice(): boolean {
  return typeof window !== 'undefined' && ('ontouchstart' in window || (navigator.maxTouchPoints ?? 0) > 0) && !window.matchMedia?.('(pointer: fine)').matches;
}

/** A phone rather than a tablet: a touch screen whose short side is under 500 CSS pixels. */
export function isPhone(): boolean {
  return isTouchDevice() && Math.min(window.screen?.width ?? window.innerWidth, window.screen?.height ?? window.innerHeight) < 500;
}

/** The most the canvas is ever drawn at on a touch screen (3 = 1920×1080: sharp on a Retina phone or iPad). */
export const TOUCH_MAX_ZOOM = 3;

/**
 * The integer zoom the canvas is drawn at. A desktop window counts CSS pixels (the canvas is shown 1:1).
 * A touch screen counts device pixels, since the canvas is then scaled by CSS to fill it: an iPhone's
 * 640×360 canvas used to be stretched 3.8× over its Retina screen, and every letter was soft.
 */
export function windowZoom(): number {
  if (!isTouchDevice()) return computeZoom(window.innerWidth, window.innerHeight);
  const dpr = Math.max(1, window.devicePixelRatio || 1);
  return Math.min(TOUCH_MAX_ZOOM, computeZoom(window.innerWidth * dpr, window.innerHeight * dpr));
}
