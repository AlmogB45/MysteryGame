/**
 * Map drawing (from content/maps) and the map cabinet panel: editions side by side or overlaid,
 * features you can click to examine (roads that end at nothing, blank spaces).
 */
import Phaser from 'phaser';
import type { BaseScene } from '../scenes/BaseScene';
import type { MapEdition, MapFeature } from '../content/schemas';
import { services } from '../app/services';
import { PAL } from './palette';
import { toast } from './widgets';

export interface DrawnMap {
  container: Phaser.GameObjects.Container;
  features: { f: MapFeature; hit: (x: number, y: number) => boolean }[];
}

function pointInPoly(x: number, y: number, pts: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i]!,
      [xj, yj] = pts[j]!;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function nearPolyline(x: number, y: number, pts: [number, number][], d: number): boolean {
  for (let i = 0; i + 1 < pts.length; i++) {
    const [x1, y1] = pts[i]!,
      [x2, y2] = pts[i + 1]!;
    const l2 = (x2 - x1) ** 2 + (y2 - y1) ** 2;
    const t = l2 ? Math.max(0, Math.min(1, ((x - x1) * (x2 - x1) + (y - y1) * (y2 - y1)) / l2)) : 0;
    if (Math.hypot(x - (x1 + t * (x2 - x1)), y - (y1 + t * (y2 - y1))) <= d) return true;
  }
  return false;
}

export function drawMap(scene: BaseScene, ed: MapEdition, x: number, y: number, scale: number, opts: { alpha?: number } = {}): DrawnMap {
  const c = scene.add.container(x, y);
  c.add(scene.add.image(0, 0, 'img.map_paper').setOrigin(0, 0).setScale(scale));
  const g = scene.add.graphics();
  c.add(g);
  const S = (p: [number, number]) => ({ x: p[0] * scale, y: p[1] * scale });
  const features: DrawnMap['features'] = [];
  const labels: Phaser.GameObjects.Text[] = [];
  for (const f of ed.features) {
    const pts = f.points.map(S);
    switch (f.kind) {
      case 'water':
        g.fillStyle(0x9ab0b8, 0.7).fillPoints(pts, true);
        break;
      case 'district': {
        const col = f.color ? parseInt(f.color.slice(1), 16) : PAL.paperShadow;
        g.fillStyle(col, 0.85).fillPoints(pts, true);
        g.lineStyle(1, PAL.inkFaded, 0.8).strokePoints(pts, true);
        const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length,
          cy = pts.reduce((s, p) => s + p.y, 0) / pts.length;
        labels.push(scene.txt(cx, cy + 14 * scale, f.name.toUpperCase(), { face: 'label', size: 5 * Math.max(0.8, scale), color: PAL.inkSoft, align: 'center', wrap: 120 * scale }).setOrigin(0.5).setStroke('#e4d8bc', 2));
        break;
      }
      case 'blank':
        g.fillStyle(0xe0d4b4, 1).fillPoints(pts, true);
        break;
      case 'rail':
        g.lineStyle(2, PAL.ink, 0.9).strokePoints(pts, false);
        for (let i = 0; i + 1 < pts.length; i++) {
          const a = pts[i]!,
            b = pts[i + 1]!;
          const n = Math.floor(Math.hypot(b.x - a.x, b.y - a.y) / 5);
          for (let k = 1; k < n; k++) {
            const t = k / n;
            const px = a.x + (b.x - a.x) * t,
              py = a.y + (b.y - a.y) * t;
            g.fillStyle(PAL.paperLight, 1).fillRect(px - 0.5, py - 0.5, 1, 1);
          }
        }
        break;
      case 'road':
        g.lineStyle(1.5, PAL.brick, 0.9).strokePoints(pts, false);
        break;
      case 'canal':
        g.lineStyle(2, PAL.inkBlue, 0.7).strokePoints(pts, false);
        break;
      case 'town': {
        const p = pts[0]!;
        g.fillStyle(PAL.ink, 1).fillCircle(p.x, p.y, 2.5 * Math.max(0.7, scale));
        // Above and to the right of the dot, haloed so rails and roads don't run through the name.
        labels.push(scene.txt(p.x + 4, p.y - 13 * Math.max(0.8, scale), f.name, { face: 'news', size: 7 * Math.max(0.8, scale), color: PAL.ink, fixedFace: true }).setStroke('#ece2c8', 3));
        break;
      }
      default:
        break;
    }
    {
      const raw = f.points;
      features.push({
        f,
        hit: (hx, hy) => {
          const mx = hx / scale,
            my = hy / scale;
          if (f.kind === 'district' || f.kind === 'blank' || f.kind === 'water') return pointInPoly(mx, my, raw);
          if (f.kind === 'town') return Math.hypot(mx - raw[0]![0], my - raw[0]![1]) < 8;
          return nearPolyline(mx, my, raw, 6);
        },
      });
    }
  }
  // Names go on top of every line on the sheet.
  c.add(labels);
  c.add(scene.txt(10 * scale, 280 * scale, `${ed.title} · ${ed.revision} · ${ed.year} A.L.`, { face: 'label', size: 5, color: PAL.inkSoft }));
  c.setAlpha(opts.alpha ?? 1);
  return { container: c, features };
}

/** What lies at a map point (in map units): the features there, most specific first. */
function featuresAt(m: DrawnMap, x: number, y: number): MapFeature[] {
  const order: Record<string, number> = { town: 0, road: 1, rail: 2, canal: 3, blank: 4, district: 5, water: 6 };
  return m.features
    .filter((f) => f.f.kind !== 'water' && f.hit(x, y))
    .map((f) => f.f)
    .sort((a, b) => (order[a.kind] ?? 9) - (order[b.kind] ?? 9));
}

function describe(fs: MapFeature[]): string {
  if (!fs.length) return 'nothing at all';
  return fs.map((f) => (f.kind === 'blank' ? 'a blank space' : f.name || f.kind)).join(', ');
}

/**
 * The map cabinet (in the desk drawer): two editions side by side. Click a place to read it; pull the
 * red thread from a place on one edition to the same place on the other and it says whether they agree
 * (docs/DESK_REDESIGN.md §5 — the thread replaces the old overlay).
 */
export class MapPanel {
  readonly container: Phaser.GameObjects.Container;
  private left: DrawnMap | null = null;
  private right: DrawnMap | null = null;
  private editions: MapEdition[];
  private li = 0;
  private ri = 1;
  private noteText: Phaser.GameObjects.Text;
  private tabs: Phaser.GameObjects.Container;
  private lastFeature: MapFeature | null = null;
  private threadG: Phaser.GameObjects.Graphics;
  private from: { side: 'L' | 'R'; x: number; y: number } | null = null;
  private threads: { ax: number; ay: number; bx: number; by: number; match: boolean }[] = [];
  private static readonly S = 0.5;
  private static readonly LX = 52;
  private static readonly RX = 330;
  private static readonly Y = 56;

  constructor(
    private scene: BaseScene,
    private opts: { onClose: () => void },
  ) {
    const sim = services.session!;
    this.editions = services.content.maps.filter((m) => !m.if || sim.test(m.if)).sort((a, b) => b.year - a.year);
    this.ri = Math.min(1, this.editions.length - 1);
    const c = scene.add.container(0, 0).setDepth(3000);
    c.add(scene.add.image(0, 0, 'bg.map_table').setOrigin(0, 0).setInteractive());
    this.container = c;
    this.tabs = scene.add.container(0, 0);
    c.add(this.tabs);
    this.noteText = scene.txt(40, 310, 'Click a place to read it. Then click the same place on the other edition: the thread says whether they agree.', { face: 'type', size: 7, color: PAL.paperLight, wrap: 470 });
    c.add(this.noteText);
    const close = scene.button(586, 4, 'Close', () => this.close(), { w: 48, h: 14, size: 7 });
    const note = scene.button(520, 334, 'Note it', () => this.noteFeature(), { w: 60, h: 14, size: 7 });
    c.add([close.container, note.container]);
    const W = 520 * MapPanel.S,
      H = 300 * MapPanel.S;
    for (const side of ['L', 'R'] as const) {
      const x0 = side === 'L' ? MapPanel.LX : MapPanel.RX;
      const zone = scene.add.zone(x0, MapPanel.Y, W, H).setOrigin(0, 0).setInteractive({ useHandCursor: true });
      zone.on('pointerdown', (p: Phaser.Input.Pointer) => (this.from = { side, x: p.worldX, y: p.worldY }));
      zone.on('pointerup', (p: Phaser.Input.Pointer) => this.release(side, p.worldX, p.worldY));
      c.add(zone);
    }
    this.threadG = scene.add.graphics();
    c.add(this.threadG);
    scene.input.on('pointermove', this.onMove, this);
    this.render();
    services.audio.sfx('sfx.drawer_open', { volume: 0.6 });
  }

  private onMove(p: Phaser.Input.Pointer): void {
    this.drawThreads((this.from && p.isDown) || this.pending ? { x: p.worldX, y: p.worldY } : null);
  }

  /** A place clicked on one edition: the thread's loose end, waiting for the same place on the other. */
  private pending: { side: 'L' | 'R'; x: number; y: number } | null = null;

  private render(): void {
    this.left?.container.destroy();
    this.right?.container.destroy();
    this.threads = [];
    this.pending = null;
    const L = this.editions[this.li];
    const R = this.editions[this.ri];
    if (L) {
      this.left = drawMap(this.scene, L, MapPanel.LX, MapPanel.Y, MapPanel.S);
      this.container.add(this.left.container);
    }
    if (R && this.ri !== this.li) {
      this.right = drawMap(this.scene, R, MapPanel.RX, MapPanel.Y, MapPanel.S);
      this.container.add(this.right.container);
    } else this.right = null;
    this.container.bringToTop(this.threadG);
    this.tabs.removeAll(true);
    this.editions.forEach((e, i) => {
      const a = this.scene.button(40 + i * 66, 4, `${e.revision} (${e.year})`, () => {
        this.li = i;
        this.render();
      }, { w: 62, h: 13, size: 5.5 });
      a.setSelected(i === this.li);
      const b = this.scene.button(318 + i * 66, 22, `${e.revision} (${e.year})`, () => {
        this.ri = i;
        this.render();
      }, { w: 62, h: 13, size: 5.5 });
      b.setSelected(i === this.ri);
      this.tabs.add([a.container, b.container]);
    });
    this.tabs.add(this.scene.txt(40, 24, 'LEFT ▲', { face: 'label', size: 5, color: PAL.paperLight }));
    this.tabs.add(this.scene.txt(290, 26, 'RIGHT', { face: 'label', size: 5, color: PAL.paperLight }));
    this.drawThreads(null);
  }

  private mapOf(side: 'L' | 'R'): DrawnMap | null {
    return side === 'L' ? this.left : this.right;
  }

  private release(side: 'L' | 'R', x: number, y: number): void {
    const from = this.from;
    this.from = null;
    if (!from) return;
    const x0 = (s: 'L' | 'R') => (s === 'L' ? MapPanel.LX : MapPanel.RX);
    const here = this.mapOf(side);
    if (from.side === side && Math.hypot(from.x - x, from.y - y) < 4) {
      // A click: read the place — and, with a loose end on the other edition, tie the thread here.
      const p = this.pending;
      if (p && p.side !== side) {
        this.pending = null;
        this.tie(p, side, x, y);
        return;
      }
      const f = here ? (featuresAt(here, x - x0(side), y - MapPanel.Y)[0] ?? null) : null;
      this.lastFeature = f;
      this.noteText.setText(f ? services.session!.text(f.note ?? f.name) : 'Nothing remarkable there.');
      if (f) services.session!.learn(f.learn);
      this.pending = { side, x, y };
      services.audio.sfx('sfx.string', { volume: 0.35, rate: 1.3 });
      this.drawThreads(null);
      return;
    }
    this.pending = null;
    this.tie(from, side, x, y);
  }

  private tie(from: { side: 'L' | 'R'; x: number; y: number }, side: 'L' | 'R', x: number, y: number): void {
    const x0 = (s: 'L' | 'R') => (s === 'L' ? MapPanel.LX : MapPanel.RX);
    const here = this.mapOf(side);
    const a = this.mapOf(from.side);
    if (!a || !here || from.side === side) {
      this.drawThreads(null);
      return;
    }
    const fa = featuresAt(a, from.x - x0(from.side), from.y - MapPanel.Y);
    const fb = featuresAt(here, x - x0(side), y - MapPanel.Y);
    const na = describe(fa),
      nb = describe(fb);
    const match = na === nb;
    const edA = this.editions[from.side === 'L' ? this.li : this.ri]!;
    const edB = this.editions[side === 'L' ? this.li : this.ri]!;
    this.threads.push({ ax: from.x, ay: from.y, bx: x, by: y, match });
    services.audio.sfx('sfx.string', { volume: 0.6, rate: match ? 1.4 : 0.85 });
    const sim = services.session!;
    if (match) this.noteText.setText(`MATCH — on both: ${na}.`);
    else {
      this.noteText.setText(`MISMATCH — ${edA.revision} (${edA.year}): ${na}. ${edB.revision} (${edB.year}): ${nb}.`);
      // What one edition shows and the other hides is worth remembering.
      const learn = [...new Set([...fa, ...fb].flatMap((f) => f.learn))];
      sim.learn(learn);
      if (learn.length) sim.addNote({ id: `mapthread:${edA.id}:${edB.id}:${na}:${nb}`, kind: 'map', title: `Maps disagree: ${edA.revision} / ${edB.revision}`, summary: `${edA.revision} (${edA.year}): ${na}. ${edB.revision} (${edB.year}): ${nb}.`, day: sim.day, entities: learn });
    }
    this.drawThreads(null);
  }

  private drawThreads(live: { x: number; y: number } | null): void {
    const g = this.threadG;
    g.clear();
    for (const t of this.threads) {
      g.lineStyle(1.5, t.match ? 0x6a8a5a : PAL.string, 0.9).lineBetween(t.ax, t.ay, t.bx, t.by);
      g.fillStyle(t.match ? 0x6a8a5a : PAL.string, 1).fillCircle(t.ax, t.ay, 2).fillCircle(t.bx, t.by, 2);
    }
    const loose = this.from ?? this.pending;
    if (loose && live) g.lineStyle(1.5, PAL.string, 0.7).lineBetween(loose.x, loose.y, live.x, live.y);
    if (this.pending) g.fillStyle(PAL.string, 1).fillCircle(this.pending.x, this.pending.y, 2.5);
  }

  /** Test hook: choose the editions on each side (by id). */
  testEditions(left: string, right: string): void {
    this.li = Math.max(0, this.editions.findIndex((e) => e.id === left));
    this.ri = Math.max(0, this.editions.findIndex((e) => e.id === right));
    this.render();
  }

  /** Test hook: thread a map point (map units) on the left to the same point on the right. */
  testThread(mx: number, my: number): string {
    const S = MapPanel.S;
    this.from = { side: 'L', x: MapPanel.LX + mx * S, y: MapPanel.Y + my * S };
    this.release('R', MapPanel.RX + mx * S, MapPanel.Y + my * S);
    return this.noteText.text;
  }

  private noteFeature(): void {
    const f = this.lastFeature;
    const ed = this.editions[this.li];
    const sim = services.session!;
    if (!f || !ed) return;
    const ok = sim.addNote({ id: `map:${ed.id}:${f.name || f.kind}`, kind: 'map', title: `${ed.revision} (${ed.year}): ${f.name || 'a blank space'}`, summary: sim.text(f.note ?? f.name), day: sim.day, entities: f.learn });
    toast(this.scene, ok ? 'Noted.' : 'Already noted.', ok ? 'good' : 'info', 300);
  }

  close(): void {
    this.scene.input.off('pointermove', this.onMove, this);
    services.audio.sfx('sfx.drawer_close', { volume: 0.6 });
    this.container.destroy();
    this.opts.onClose();
  }
}
