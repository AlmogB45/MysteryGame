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

export function windowZoom(): number {
  return computeZoom(window.innerWidth, window.innerHeight);
}
