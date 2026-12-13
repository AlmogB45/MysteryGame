/**
 * Two fingers look closer; one finger plays (docs/MOBILE.md).
 *
 * A phone shows the 640×360 desk about 6 inches wide, and the small print on a permit is then very small.
 * Two fingers pinch the whole canvas larger (up to 3×) and drag it about; one finger goes on playing on the
 * enlarged canvas: dragging papers, pulling the thread, stamping. Taps keep landing true because Phaser maps a
 * touch through the canvas's on-screen box (`getBoundingClientRect`, which includes the CSS transform).
 *
 * The zoom is a CSS transform on the canvas, so it works in every scene and overlay with no scene knowing.
 * The second finger's touches never reach Phaser (prevented in the capture phase, which Phaser skips), and the
 * first finger's touch, already begun, is cancelled off-screen, so a pinch never clicks or drops anything.
 */
import type Phaser from 'phaser';
import { t } from '../i18n/i18n';

const MAX = 3;
const MIN_SHOWN = 1.04;

interface GamePointer {
  active: boolean;
  identifier: number;
  x: number;
  y: number;
  worldX: number;
  worldY: number;
}

interface FakeTouch {
  identifier: number;
  pageX: number;
  pageY: number;
  target: EventTarget | null;
}

export class TouchZoom {
  private k = 1;
  private tx = 0;
  private ty = 0;
  private pinch: { d0: number; k0: number; u: { x: number; y: number } } | null = null;
  /** A pinch happened during this touch sequence: swallow it until every finger has lifted. */
  private swallowing = false;
  private resetBtn: HTMLButtonElement;
  private animating = 0;

  constructor(private game: Phaser.Game) {
    const opts = { capture: true, passive: false } as const;
    window.addEventListener('touchstart', (e) => this.onStart(e), opts);
    window.addEventListener('touchmove', (e) => this.onMove(e), opts);
    window.addEventListener('touchend', (e) => this.onEnd(e), opts);
    window.addEventListener('touchcancel', (e) => this.onEnd(e), opts);
    // Safari's own page pinch (it ignores user-scalable=no) would zoom the page under the game.
    for (const g of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(g, (e) => e.preventDefault(), opts);
    const b = document.createElement('button');
    b.id = 'zoom-reset';
    b.type = 'button';
    b.textContent = t('touch.zoomReset');
    b.setAttribute('aria-label', t('touch.zoomResetLabel'));
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      this.reset(true);
    });
    // The button sits outside the canvas: its touches are its own, never the game's.
    b.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
    b.addEventListener('touchend', (e) => e.stopPropagation(), { passive: true });
    document.body.appendChild(b);
    this.resetBtn = b;
  }

  get scale(): number {
    return this.k;
  }

  /** Back to the whole desk (a resize or a turn of the phone also does it). */
  reset(animate = false): void {
    this.pinch = null;
    if (!animate || this.k === 1) {
      this.apply(1, 0, 0);
      return;
    }
    const from = { k: this.k, tx: this.tx, ty: this.ty };
    const t0 = performance.now();
    const id = ++this.animating;
    const step = (now: number) => {
      if (id !== this.animating) return;
      const f = Math.min(1, (now - t0) / 180);
      const e = 1 - (1 - f) * (1 - f);
      this.apply(from.k + (1 - from.k) * e, from.tx * (1 - e), from.ty * (1 - e), false);
      if (f < 1) requestAnimationFrame(step);
      else this.apply(1, 0, 0);
    };
    requestAnimationFrame(step);
  }

  /** For tests: zoom to `k` about a point on screen (CSS pixels). */
  zoomAt(k: number, x: number, y: number): void {
    const u = this.contentAt(x, y);
    this.place(k, u, x, y);
  }

  private canvas(): HTMLCanvasElement | null {
    return this.game.canvas ?? null;
  }

  /** The canvas's untransformed box (centred in #game, which fills the window). */
  private layout(): { x: number; y: number; w: number; h: number } {
    const c = this.canvas();
    const w = c?.offsetWidth ?? 0,
      h = c?.offsetHeight ?? 0;
    return { x: c?.offsetLeft ?? (window.innerWidth - w) / 2, y: c?.offsetTop ?? (window.innerHeight - h) / 2, w, h };
  }

  /** The point of the unzoomed canvas (CSS pixels from its corner) now under a screen point. */
  private contentAt(x: number, y: number): { x: number; y: number } {
    const L = this.layout();
    return { x: (x - L.x - this.tx) / this.k, y: (y - L.y - this.ty) / this.k };
  }

  /** Zoom `k`, with content point `u` under screen point (x, y), kept from showing past the canvas's edges. */
  private place(k: number, u: { x: number; y: number }, x: number, y: number): void {
    const L = this.layout();
    k = Math.max(1, Math.min(MAX, k));
    const clamp = (pos: number, size: number, view: number) => Math.max(Math.min(0, view - size), Math.min(Math.max(0, view - size), pos));
    const sx = clamp(x - k * u.x, L.w * k, window.innerWidth);
    const sy = clamp(y - k * u.y, L.h * k, window.innerHeight);
    this.apply(k, sx - L.x, sy - L.y);
  }

  private apply(k: number, tx: number, ty: number, settle = true): void {
    const c = this.canvas();
    if (!c) return;
    if (settle && k < MIN_SHOWN) {
      k = 1;
      tx = 0;
      ty = 0;
    }
    this.k = k;
    this.tx = tx;
    this.ty = ty;
    c.style.transformOrigin = '0 0';
    c.style.transform = k === 1 && tx === 0 && ty === 0 ? '' : `translate(${tx}px, ${ty}px) scale(${k})`;
    this.resetBtn.style.display = k > 1 ? 'block' : 'none';
    // Phaser maps touches through the canvas's on-screen box: tell it where the canvas now is.
    const sm = this.game.scale;
    sm.updateBounds();
    sm.displayScale.set(sm.baseSize.width / sm.canvasBounds.width, sm.baseSize.height / sm.canvasBounds.height);
  }

  private static mid(e: TouchEvent): { x: number; y: number; d: number } {
    const a = e.touches[0]!,
      b = e.touches[1]!;
    return { x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2, d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) };
  }

  private onStart(e: TouchEvent): void {
    if (e.target === this.resetBtn) return;
    if (e.touches.length >= 2) {
      e.preventDefault();
      if (!this.swallowing) this.cancelGameTouches();
      this.swallowing = true;
      this.animating++;
      const m = TouchZoom.mid(e);
      this.pinch = { d0: Math.max(10, m.d), k0: this.k, u: this.contentAt(m.x, m.y) };
    } else if (this.swallowing) e.preventDefault();
  }

  private onMove(e: TouchEvent): void {
    if (!this.swallowing) return;
    e.preventDefault();
    if (!this.pinch || e.touches.length < 2) return;
    const m = TouchZoom.mid(e);
    this.place(this.pinch.k0 * (m.d / this.pinch.d0), this.pinch.u, m.x, m.y);
  }

  private onEnd(e: TouchEvent): void {
    if (!this.swallowing) return;
    e.preventDefault();
    if (e.touches.length < 2) this.pinch = null;
    if (e.touches.length === 0) {
      this.swallowing = false;
      if (this.k < MIN_SHOWN) this.reset(true);
    } else if (e.touches.length >= 2) {
      const m = TouchZoom.mid(e);
      this.pinch = { d0: Math.max(10, m.d), k0: this.k, u: this.contentAt(m.x, m.y) };
    }
  }

  /**
   * The first finger's touch reached the game before the second finger came down. End it as a touch
   * cancelled far off the canvas: nothing is under it, so no button fires and no paper lands anywhere.
   */
  private cancelGameTouches(): void {
    const input = this.game.input as unknown as {
      pointers: GamePointer[];
      onTouchCancel(e: unknown): void;
    };
    const live = input.pointers.filter((p, i) => i > 0 && p.active);
    const touches: FakeTouch[] = live.map((p) => ({ identifier: p.identifier, pageX: -100000, pageY: -100000, target: this.canvas() }));
    if (!touches.length) return;
    // Where each one was: put back after, so a stamp or a thread end following the finger doesn't fly off.
    const was = live.map((p) => ({ p, x: p.x, y: p.y, wx: p.worldX, wy: p.worldY }));
    input.onTouchCancel({
      changedTouches: touches,
      touches: [],
      target: this.canvas(),
      timeStamp: performance.now(),
      defaultPrevented: false,
      cancelable: false,
      preventDefault: () => undefined,
      stopPropagation: () => undefined,
    });
    for (const w of was) {
      w.p.x = w.x;
      w.p.y = w.y;
      w.p.worldX = w.wx;
      w.p.worldY = w.wy;
    }
  }
}
