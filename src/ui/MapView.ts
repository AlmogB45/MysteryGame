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
    if (f.learn.length || f.note) {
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

/** The map cabinet overlay. */
export class MapPanel {
  readonly container: Phaser.GameObjects.Container;
  private current: DrawnMap | null = null;
  private overlay: DrawnMap | null = null;
  private editions: MapEdition[];
  private idx: number;
  private compareIdx: number | null = null;
  private noteText: Phaser.GameObjects.Text;
  private tabs: Phaser.GameObjects.Container;
  private lastFeature: MapFeature | null = null;

  constructor(
    private scene: BaseScene,
    private opts: { onClose: () => void },
  ) {
    const sim = services.session!;
    this.editions = services.content.maps.filter((m) => !m.if || sim.test(m.if)).sort((a, b) => b.year - a.year);
    this.idx = 0;
    const c = scene.add.container(0, 0).setDepth(3000);
    c.add(scene.add.image(0, 0, 'bg.map_table').setOrigin(0, 0).setInteractive());
    this.container = c;
    this.tabs = scene.add.container(0, 0);
    c.add(this.tabs);
    this.noteText = scene.txt(40, 334, 'Click a road, the rail, a district, or a space.', { face: 'type', size: 7, color: PAL.paperLight, wrap: 440 });
    c.add(this.noteText);
    const close = scene.button(586, 4, 'Close', () => this.close(), { w: 48, h: 14, size: 7 });
    const cmp = scene.button(490, 4, 'Overlay older', () => this.toggleCompare(), { w: 90, h: 14, size: 7 });
    const note = scene.button(520, 332, 'Note it', () => this.noteFeature(), { w: 60, h: 14, size: 7 });
    c.add([close.container, cmp.container, note.container]);
    const zone = scene.add.zone(60, 26, 520, 300).setOrigin(0, 0).setInteractive({ useHandCursor: true });
    zone.on('pointerup', (p: Phaser.Input.Pointer) => this.click(p.worldX - 60, p.worldY - 26));
    c.add(zone);
    this.render();
    services.audio.sfx('sfx.drawer_open', { volume: 0.6 });
  }

  private render(): void {
    this.current?.container.destroy();
    this.overlay?.container.destroy();
    const ed = this.editions[this.idx];
    if (!ed) return;
    this.current = drawMap(this.scene, ed, 60, 26, 1);
    this.container.add(this.current.container);
    if (this.compareIdx !== null) {
      const older = this.editions[this.compareIdx];
      if (older) {
        this.overlay = drawMap(this.scene, older, 60, 26, 1, { alpha: 0.5 });
        this.container.add(this.overlay.container);
      }
    }
    this.tabs.removeAll(true);
    this.editions.forEach((e, i) => {
      const b = this.scene.button(40 + i * 82, 4, `${e.revision} (${e.year})`, () => {
        this.idx = i;
        this.compareIdx = null;
        this.render();
      }, { w: 78, h: 14, size: 6 });
      b.setSelected(i === this.idx);
      this.tabs.add(b.container);
    });
  }

  private toggleCompare(): void {
    if (this.compareIdx !== null) this.compareIdx = null;
    else this.compareIdx = Math.min(this.editions.length - 1, this.idx + 1) === this.idx ? null : this.idx + 1;
    this.render();
  }

  private click(x: number, y: number): void {
    const hit = this.current?.features.find((f) => f.hit(x, y));
    if (!hit) {
      this.noteText.setText('Nothing remarkable there.');
      this.lastFeature = null;
      return;
    }
    this.lastFeature = hit.f;
    this.noteText.setText(services.session!.text(hit.f.note ?? hit.f.name));
    services.session!.learn(hit.f.learn);
  }

  private noteFeature(): void {
    const f = this.lastFeature;
    const ed = this.editions[this.idx];
    const sim = services.session!;
    if (!f || !ed) return;
    const ok = sim.addNote({ id: `map:${ed.id}:${f.name || f.kind}`, kind: 'map', title: `${ed.revision} (${ed.year}): ${f.name || 'a blank space'}`, summary: sim.text(f.note ?? f.name), day: sim.day, entities: f.learn });
    toast(this.scene, ok ? 'Noted.' : 'Already noted.', ok ? 'good' : 'info', 300);
  }

  close(): void {
    services.audio.sfx('sfx.drawer_close', { volume: 0.6 });
    this.container.destroy();
    this.opts.onClose();
  }
}
