/**
 * Round 17 (docs/ROUND17.md, D-084): the red thread drawn as string, not a line — a shadow on the paper below, a
 * darker underside, the thread itself and a glint along its top — with brass pins pressed in, and the small tag
 * that hangs at a tied thread's middle to say what it found.
 */
import Phaser from 'phaser';
import { PAL, mix } from './palette';

/** Points along a curve up to a fraction k (the thread being drawn out from its first pin). */
function partPoints(curve: Phaser.Curves.QuadraticBezier, k: number, n = 18): Phaser.Math.Vector2[] {
  if (k <= 0) return [];
  const pts = curve.getPoints(n);
  if (k >= 1) return pts;
  const out = pts.filter((_, i) => i <= Math.floor(n * k));
  out.push(curve.getPoint(k));
  return out;
}

export function strokePts(
  g: Phaser.GameObjects.Graphics,
  pts: { x: number; y: number }[],
  dx = 0,
  dy = 0,
): void {
  if (pts.length < 2) return;
  g.beginPath();
  g.moveTo(pts[0]!.x + dx, pts[0]!.y + dy);
  for (const p of pts.slice(1)) g.lineTo(p.x + dx, p.y + dy);
  g.strokePath();
}

/** Part of a curve (k from 0 to 1), as one stroke in the current line style. */
export function drawPart(
  g: Phaser.GameObjects.Graphics,
  curve: Phaser.Curves.QuadraticBezier,
  k: number,
): void {
  strokePts(g, partPoints(curve, k));
}

export interface StringStyle {
  color: number;
  /** Thicker when taut and when it found a fault. */
  width: number;
  alpha: number;
  /** A shadow cast on the paper (none for the loose end held up in the air). */
  shadow?: boolean;
}

/** The thread as string: shadow, underside, body, glint. */
export function drawString(
  g: Phaser.GameObjects.Graphics,
  curve: Phaser.Curves.QuadraticBezier,
  k: number,
  s: StringStyle,
): void {
  const pts = partPoints(curve, k);
  if (pts.length < 2) return;
  if (s.shadow !== false) {
    g.lineStyle(s.width + 0.6, 0x000000, 0.16 * s.alpha);
    strokePts(g, pts, 1.2, 1.8);
  }
  g.lineStyle(s.width + 0.8, mix(s.color, 0x000000, 0.45), 0.85 * s.alpha);
  strokePts(g, pts, 0, 0.35);
  g.lineStyle(s.width, s.color, s.alpha);
  strokePts(g, pts);
  g.lineStyle(Math.max(0.5, s.width * 0.35), mix(s.color, 0xffffff, 0.45), 0.55 * s.alpha);
  strokePts(g, pts, -0.2, -0.45);
}

/** The thread as string, along any run of points (a rope's), smoothed into a curve first. */
export function drawStringPts(
  g: Phaser.GameObjects.Graphics,
  raw: { x: number; y: number }[],
  s: StringStyle,
): void {
  if (raw.length < 2) return;
  const pts =
    raw.length > 2
      ? new Phaser.Curves.Spline(raw.map((p) => new Phaser.Math.Vector2(p.x, p.y))).getPoints(raw.length * 2)
      : raw.map((p) => new Phaser.Math.Vector2(p.x, p.y));
  if (s.shadow !== false) {
    g.lineStyle(s.width + 0.6, 0x000000, 0.16 * s.alpha);
    strokePts(g, pts, 1.2, 1.8);
  }
  g.lineStyle(s.width + 0.8, mix(s.color, 0x000000, 0.45), 0.85 * s.alpha);
  strokePts(g, pts, 0, 0.35);
  g.lineStyle(s.width, s.color, s.alpha);
  strokePts(g, pts);
  g.lineStyle(Math.max(0.5, s.width * 0.35), mix(s.color, 0xffffff, 0.45), 0.55 * s.alpha);
  strokePts(g, pts, -0.2, -0.45);
}

/**
 * Round 18 (docs/ROUND18.md §1, D-091): the thread as a rope. Verlet points under a little gravity, both ends held
 * where they are put each frame (a pin, or the hand), stepped at a fixed rate so it swings the same on any screen.
 * Moving an end drags the rest behind it; shortening it (tying) takes up the slack with a twang of its own.
 */
export class Rope {
  private pts: { x: number; y: number; px: number; py: number }[] = [];
  private acc = 0;
  /** The length the rope wants, eased toward `slack × the distance between its ends`. */
  private len: number;

  constructor(
    ax: number,
    ay: number,
    bx: number,
    by: number,
    private n = 14,
  ) {
    for (let i = 0; i <= n; i++) {
      const k = i / n;
      const x = ax + (bx - ax) * k,
        y = ay + (by - ay) * k;
      this.pts.push({ x, y, px: x, py: y });
    }
    this.len = Math.hypot(bx - ax, by - ay);
  }

  /**
   * Hold the ends at a and b and step the rope on by `dtMs`. `slack` is how much longer than the straight run it
   * hangs (1.008 taut … 1.06 loose); `gravity` in px/s².
   */
  step(
    a: { x: number; y: number },
    b: { x: number; y: number },
    dtMs: number,
    slack: number,
    gravity = 900,
  ): void {
    const dist = Math.hypot(b.x - a.x, b.y - a.y);
    // (A hanging string's sag goes as the square root of its spare length: 1% spare on 200 px hangs about 12 px.)
    const want = Math.max(4, dist * slack + 0.5);
    // Lengthening follows the hand at once (it would pull the pin out otherwise); shortening is quick, not instant.
    this.len = want > this.len ? want : this.len + (want - this.len) * Math.min(1, dtMs / 60);
    const H = 1000 / 120;
    this.acc = Math.min(this.acc + Math.min(dtMs, 50), 50);
    const first = this.pts[0]!,
      last = this.pts[this.n]!;
    while (this.acc >= H) {
      this.acc -= H;
      const dt = H / 1000;
      for (let i = 1; i < this.n; i++) {
        const p = this.pts[i]!;
        const vx = (p.x - p.px) * 0.94,
          vy = (p.y - p.py) * 0.94;
        p.px = p.x;
        p.py = p.y;
        p.x += vx;
        p.y += vy + gravity * dt * dt;
      }
      first.x = first.px = a.x;
      first.y = first.py = a.y;
      last.x = last.px = b.x;
      last.y = last.py = b.y;
      const seg = this.len / this.n;
      for (let it = 0; it < 12; it++) {
        for (let i = 0; i < this.n; i++) {
          const p = this.pts[i]!,
            q = this.pts[i + 1]!;
          const dx = q.x - p.x,
            dy = q.y - p.y;
          const d = Math.hypot(dx, dy) || 0.0001;
          // A string, not a rod: it only pulls (never pushes) its points apart.
          if (d <= seg) continue;
          const diff = (d - seg) / d;
          const pa = i === 0 ? 0 : i + 1 === this.n ? 1 : 0.5;
          const pb = i === 0 ? 1 : i + 1 === this.n ? 0 : 0.5;
          p.x += dx * diff * pa;
          p.y += dy * diff * pa;
          q.x -= dx * diff * pb;
          q.y -= dy * diff * pb;
        }
      }
    }
    // The ends are exactly where they were put, whatever the remainder of the step.
    first.x = a.x;
    first.y = a.y;
    last.x = b.x;
    last.y = b.y;
  }

  points(): { x: number; y: number }[] {
    return this.pts;
  }

  /** The point halfway along (where a tag hangs). */
  middle(): { x: number; y: number } {
    const m = this.pts[Math.floor(this.n / 2)]!;
    return { x: m.x, y: m.y };
  }
}

/** A dashed straight run (where the thread will go when it is tied). */
export function drawDashed(
  g: Phaser.GameObjects.Graphics,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: number,
  alpha: number,
): void {
  const len = Math.hypot(x2 - x1, y2 - y1);
  const n = Math.max(1, Math.floor(len / 6));
  g.lineStyle(1, color, alpha);
  for (let i = 0; i < n; i += 2) {
    const a = i / n,
      b = Math.min(1, (i + 1) / n);
    g.lineBetween(x1 + (x2 - x1) * a, y1 + (y2 - y1) * a, x1 + (x2 - x1) * b, y1 + (y2 - y1) * b);
  }
}

/** A pin pressed into the paper at (x, y): a round head (its colour says what the thread found), lit from the top left, with its shadow. */
export function drawPin(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  head: number,
  scale = 1,
  alpha = 1,
): void {
  const r = 3.4 * scale;
  g.fillStyle(0x000000, 0.3 * alpha).fillEllipse(x + 1.8 * scale, y + 2.2 * scale, r * 2.2, r * 1.3);
  // The shank, where it goes into the paper.
  g.lineStyle(1, 0x6a6a6a, 0.8 * alpha).lineBetween(x, y, x + 0.8 * scale, y + 2.6 * scale);
  g.fillStyle(mix(head, 0x000000, 0.5), alpha).fillCircle(x, y, r);
  g.fillStyle(head, alpha).fillCircle(x - 0.35, y - 0.35, r - 0.75);
  g.fillStyle(0xffffff, 0.6 * alpha).fillCircle(x - r * 0.35, y - r * 0.4, r * 0.3);
}

/** A pin not yet pressed in: where the thread will be tied (a ghost at the entry's margin). */
export function drawGhostPin(g: Phaser.GameObjects.Graphics, x: number, y: number, t: number): void {
  const r = 3.4 + Math.sin(t / 140) * 0.5;
  g.lineStyle(1, PAL.brass, 0.85).strokeCircle(x, y, r + 1.5);
  g.fillStyle(PAL.brass, 0.35).fillCircle(x, y, r);
}

export type ThreadMark = 'match' | 'mismatch' | 'explained' | 'cannot';

const TAG_TEXT: Record<ThreadMark, string> = {
  match: 'MATCH',
  mismatch: 'MISMATCH',
  explained: 'EXPLAINED',
  cannot: '—',
};
const TAG_COLOR: Record<ThreadMark, number> = {
  match: PAL.stampGreen,
  mismatch: PAL.stampRed,
  explained: PAL.inkSoft,
  cannot: PAL.inkFaded,
};

/**
 * The tags hung at tied threads' middles: one per thread, kept while it is on the desk, a tiny card of paper
 * with the word in its colour. A new tag swings in from its string.
 */
export class ThreadTags {
  private tags = new Map<string, { c: Phaser.GameObjects.Container; mark: ThreadMark; born: number }>();

  constructor(
    private scene: Phaser.Scene & {
      txt(x: number, y: number, s: string, o: Record<string, unknown>): Phaser.GameObjects.Text;
    },
    private depth: number,
  ) {}

  /** Place (or make) the tag of a thread at (x, y). Call every frame for each thread shown; then `sweep`. */
  place(id: string, mark: ThreadMark, x: number, y: number, now: number, reduced: boolean): void {
    let t = this.tags.get(id);
    if (t && t.mark !== mark) {
      t.c.destroy();
      t = undefined;
    }
    if (!t) {
      const s = this.scene;
      const c = s.add.container(0, 0).setDepth(this.depth);
      const text = s.txt(0, 0, TAG_TEXT[mark], {
        face: 'label',
        size: 4.5,
        color: TAG_COLOR[mark],
        bold: mark === 'mismatch',
      });
      text.setOrigin(0.5, 0);
      const w = Math.ceil(text.width) + 6,
        h = Math.ceil(text.height) + 2;
      text.setPosition(0, 4);
      const g = s.add.graphics();
      g.fillStyle(0x000000, 0.25).fillRect(-w / 2 + 1, 4, w, h);
      g.fillStyle(0xf4ecd8, 1).fillRect(-w / 2, 3, w, h);
      g.lineStyle(1, TAG_COLOR[mark], 0.9).strokeRect(-w / 2 + 0.5, 3.5, w - 1, h - 1);
      // the loop of string it hangs from
      g.lineStyle(1, PAL.string, 0.9).lineBetween(0, 0, 0, 3);
      c.add([g, text]);
      c.setSize(w, h + 3);
      t = { c, mark, born: now };
      this.tags.set(id, t);
    }
    const age = now - t.born;
    // It swings a little when it is hung, and settles.
    const swing = reduced ? 0 : 0.5 * Math.exp(-age / 260) * Math.sin(age / 55);
    t.c.setPosition(Math.round(x), Math.round(y)).setRotation(swing).setVisible(true);
    t.c.setData('seen', now);
  }

  /** Remove the tags of threads no longer shown this frame. */
  sweep(now: number): void {
    for (const [id, t] of this.tags) {
      if (t.c.getData('seen') !== now) {
        t.c.destroy();
        this.tags.delete(id);
      }
    }
  }

  clear(): void {
    for (const t of this.tags.values()) t.c.destroy();
    this.tags.clear();
  }

  count(): number {
    return this.tags.size;
  }
}
