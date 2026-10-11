/**
 * A paper on the desk: stock image + header + fields (typed or handwritten) + seal + photo + stamps.
 * Draggable; in cross-reference mode its fields become selectable.
 */
import Phaser from 'phaser';
import type { BaseScene } from '../scenes/BaseScene';
import type { DocType } from '../content/schemas';
import type { Doc, StampMark, Stamp } from '../sim/cases/types';
import { PAL, hex } from './palette';
import { makePortrait } from './portrait';

export const STAMP_COLORS: Record<Stamp, number> = {
  APPROVE: PAL.stampGreen,
  AMEND: PAL.stampBlue,
  REJECT: PAL.stampRed,
  REFER: PAL.stampBlack,
  SEAL: PAL.brass,
  HERON: PAL.verdigris,
};
export const STAMP_WORDS: Record<Stamp, string> = {
  APPROVE: 'APPROVED',
  AMEND: 'AMENDED',
  REJECT: 'REJECTED',
  REFER: 'REFERRED',
  SEAL: 'SEALED',
  HERON: 'HERON OFFICE',
};

export interface FieldHit {
  docId: string;
  field: string;
  rect: Phaser.Geom.Rectangle; // local coords
}

export class DocumentView extends Phaser.GameObjects.Container {
  readonly doc: Doc;
  readonly docType: DocType | undefined;
  readonly dw: number;
  readonly dh: number;
  private fieldZones: { field: string; rect: Phaser.Geom.Rectangle; marker: Phaser.GameObjects.Graphics }[] = [];
  private stampLayer: Phaser.GameObjects.Container;
  private hiddenLayers: Phaser.GameObjects.GameObject[] = [];
  private shadow: Phaser.GameObjects.Rectangle;
  onFieldClick: ((field: string) => void) | null = null;
  crossRefMode = false;
  private selected = new Set<string>();

  constructor(
    private bs: BaseScene,
    x: number,
    y: number,
    doc: Doc,
    type: DocType | undefined,
    private opts: { fatigueBlur?: number } = {},
  ) {
    super(bs, x, y);
    this.doc = doc;
    this.docType = type;
    const stock = type?.stock ?? 'doc.form';
    const tex = bs.textures.get(stock).getSourceImage() as HTMLImageElement;
    this.dw = tex.width;
    this.dh = tex.height;
    this.shadow = bs.add.rectangle(2, 2, this.dw, this.dh, 0x000000, 0.25).setOrigin(0, 0);
    this.add(this.shadow);
    this.add(bs.add.image(0, 0, stock).setOrigin(0, 0));
    this.build();
    this.stampLayer = bs.add.container(0, 0);
    this.add(this.stampLayer);
    for (const s of doc.stamps) this.drawStamp(s);
    this.setSize(this.dw, this.dh);
    bs.add.existing(this);
  }

  private hand(): boolean {
    return !!this.docType?.hand;
  }

  private build(): void {
    const bs = this.bs;
    const d = this.doc;
    const t = this.docType;
    const inkColor = d.ink === 'verdigris' ? PAL.verdigris : d.ink === 'pencil' ? PAL.inkSoft : this.hand() ? PAL.inkBlue : PAL.ink;
    const typeFace = d.typeface === 'vale' ? 'type' : t?.terminal ? 'terminal' : 'type';
    // Header + form code + revision
    const headerText = d.title ?? t?.header ?? t?.title ?? '';
    if (headerText) {
      const hdr = bs.txt(this.dw / 2, t?.terminal ? 3 : 10, headerText.toUpperCase(), { face: 'label', size: 5, color: PAL.inkSoft, align: 'center', fixedFace: false });
      hdr.setOrigin(0.5, 0);
      this.add(hdr);
    }
    if (t?.code) {
      const rev = bs.txt(this.dw - 27, 33, `${t.code}\nRev. ${d.revision ?? 1}`, { face: 'label', size: 5, color: PAL.ink, align: 'center' });
      rev.setOrigin(0.5, 0);
      this.add(rev);
      this.fieldZone('_rev', new Phaser.Geom.Rectangle(this.dw - 46, 30, 38, 14));
    }
    // Fields
    for (const f of t?.fields ?? []) {
      const label = bs.txt(f.x, f.y, f.label, { face: 'label', size: 4.5, color: PAL.inkFaded });
      this.add(label);
      const value = d.values[f.key] ?? '';
      const isSig = f.attr === 'signature';
      const face = isSig || this.hand() ? 'hand' : typeFace;
      const size = f.size ?? (face === 'hand' ? 7 : face === 'terminal' ? 8 : 6.5);
      const vt = bs.txt(f.x, f.y + 5, value, { face, size, color: face === 'terminal' ? PAL.ink : inkColor, wrap: f.w });
      if (vt.width > f.w) vt.setScale(f.w / vt.width, 1);
      this.add(vt);
      this.fieldZone(f.key, new Phaser.Geom.Rectangle(f.x - 1, f.y - 1, f.w + 2, 15));
      // Overwritten figures: a faint second impression visible on close inspection.
      if (d.overwritten?.[f.key]) {
        const ghost = bs.txt(f.x + 0.5, f.y + 5.5, d.overwritten[f.key] as string, { face, size, color: inkColor });
        ghost.setAlpha(0).setData('layer', 'magnifier');
        this.add(ghost);
        this.hiddenLayers.push(ghost);
      }
    }
    // Free-text body
    if (t?.body && d.body) {
      const b = bs.txt(t.body.x, t.body.y, d.body, { face: (d.typeface === 'vale' ? 'type' : t.body.face) as 'type', size: t.body.size, color: inkColor, wrap: t.body.w, lineSpacing: 2 });
      this.add(b);
    }
    // Photo
    if (t?.photo && d.photo) {
      const p = makePortrait(bs, t.photo.x + (t.photo.w - 32) / 2, t.photo.y + (t.photo.h - 40) / 2, d.photo as never, undefined, 0.5);
      this.add(p);
    }
    // Seal (or its absence)
    if (t?.seal) {
      const g = bs.add.graphics();
      if (d.sealed !== false) {
        g.lineStyle(1, PAL.stampRed, 0.7).strokeCircle(t.seal.x, t.seal.y, 11);
        g.lineStyle(1, PAL.stampRed, 0.5).strokeCircle(t.seal.x, t.seal.y, 8);
        const st = bs.txt(t.seal.x, t.seal.y, 'SEAL', { face: 'label', size: 4, color: PAL.stampRed, align: 'center' });
        st.setOrigin(0.5).setAlpha(0.8);
        this.add(g);
        this.add(st);
      } else {
        g.lineStyle(1, PAL.paperShadow, 0.6).strokeCircle(t.seal.x, t.seal.y, 11);
        this.add(g);
      }
      this.fieldZone('_seal', new Phaser.Geom.Rectangle(t.seal.x - 12, t.seal.y - 12, 24, 24));
    }
    // Signature line (authored docs)
    if (d.signature) {
      const sig = bs.txt(this.dw - 12, this.dh - 22, d.signature.name, { face: 'hand', size: 8, color: inkColor, align: 'right' });
      sig.setOrigin(1, 0);
      this.add(sig);
      if (d.signature.hand === 'spouse') {
        // Her full stop: a small drawn moth.
        const mx = this.dw - 8,
          my = this.dh - 15;
        const g = bs.add.graphics();
        g.fillStyle(inkColor, 0.9).fillEllipse(mx, my, 2, 4).fillTriangle(mx, my, mx - 4, my - 3, mx - 3, my + 2).fillTriangle(mx, my, mx + 4, my - 3, mx + 3, my + 2);
        this.add(g);
      }
    }
    // An image clipped to the paper (seed packet, photograph).
    if (d.image && bs.textures.exists(d.image)) {
      const isPhoto = d.type === 'photo';
      const img = bs.add.image(isPhoto ? 8 : this.dw - 6, 8, d.image).setOrigin(isPhoto ? 0 : 1, 0);
      if (isPhoto) img.setDisplaySize(this.dw - 16, Math.min(this.dh - 24, (img.height * (this.dw - 16)) / img.width));
      else img.setRotation(0.06);
      this.add(img);
      const sx = img.displayWidth / img.width;
      for (const o of d.imageOverlay ?? []) {
        const t = bs.txt(img.x + o.x * sx, img.y + o.y * sx, o.text, { face: o.face as 'stone', size: o.size * sx, color: parseInt(o.color.slice(1), 16), align: 'center', fixedFace: true });
        t.setOrigin(0.5, 0);
        this.add(t);
      }
      if (!isPhoto) {
        const clip = bs.add.rectangle(this.dw - 30, 6, 3, 12, PAL.steel).setOrigin(0, 0);
        this.add(clip);
      }
    }
    // UV-only marks
    for (const u of d.uv ?? []) {
      const ut = bs.txt(u.x, u.y, u.text, { face: 'hand', size: 7, color: 0xd8c8ff });
      ut.setAlpha(0).setData('layer', 'uv');
      this.add(ut);
      this.hiddenLayers.push(ut);
    }
    if (d.carbon) {
      const ct = bs.txt(14, 40, d.carbon, { face: 'type', size: 6.5, color: 0x2a3048, wrap: this.dw - 28, lineSpacing: 2 });
      ct.setAlpha(0).setData('layer', 'carbon');
      this.add(ct);
      this.hiddenLayers.push(ct);
    }
    if (d.watermark === 'heron') {
      const wm = bs.add.image(this.dw / 2, this.dh / 2, 'doc.heron_watermark').setAlpha(0).setData('layer', 'uv');
      this.add(wm);
      this.hiddenLayers.push(wm);
    }
    // Fatigue: a faint double image.
    if (this.opts.fatigueBlur && this.opts.fatigueBlur > 0) {
      this.setAlpha(1 - this.opts.fatigueBlur * 0.15);
    }
  }

  private fieldZone(field: string, rect: Phaser.Geom.Rectangle): void {
    const marker = this.bs.add.graphics();
    this.add(marker);
    this.fieldZones.push({ field, rect, marker });
  }

  /** Field under a local point (cross-reference picking). */
  fieldAt(lx: number, ly: number): string | null {
    for (let i = this.fieldZones.length - 1; i >= 0; i--) {
      const z = this.fieldZones[i]!;
      if (Phaser.Geom.Rectangle.Contains(z.rect, lx, ly)) return z.field;
    }
    return null;
  }

  setCrossRef(on: boolean, patterns: boolean): void {
    this.crossRefMode = on;
    this.redrawMarkers(patterns);
  }

  setSelected(fields: string[], patterns: boolean): void {
    this.selected = new Set(fields);
    this.redrawMarkers(patterns);
  }

  hover(field: string | null, patterns: boolean): void {
    this.redrawMarkers(patterns, field);
  }

  private redrawMarkers(patterns: boolean, hover: string | null = null): void {
    for (const z of this.fieldZones) {
      const g = z.marker;
      g.clear();
      if (!this.crossRefMode) continue;
      const sel = this.selected.has(z.field);
      const r = z.rect;
      if (sel) {
        const c = patterns ? PAL.cbA : PAL.highlight;
        g.fillStyle(c, 0.25).fillRect(r.x, r.y, r.width, r.height);
        g.lineStyle(1, c, 1).strokeRect(r.x + 0.5, r.y + 0.5, r.width - 1, r.height - 1);
        if (patterns) for (let x = r.x; x < r.x + r.width; x += 4) g.lineStyle(1, c, 0.6).lineBetween(x, r.y + r.height, x + 3, r.y);
      } else if (hover === z.field) {
        g.lineStyle(1, PAL.highlight, 0.9).strokeRect(r.x + 0.5, r.y + 0.5, r.width - 1, r.height - 1);
      } else {
        g.lineStyle(1, PAL.inkFaded, 0.25).strokeRect(r.x + 0.5, r.y + 0.5, r.width - 1, r.height - 1);
      }
    }
  }

  /** Reveal or hide layers for the magnifier / UV lamp / carbon scrubbing. */
  showLayer(layer: 'uv' | 'magnifier' | 'carbon', on: boolean | number): void {
    const a = typeof on === 'number' ? on : on ? 0.95 : 0;
    for (const o of this.hiddenLayers) {
      if (o.getData('layer') === layer) (o as unknown as Phaser.GameObjects.Components.Alpha).setAlpha(a);
    }
  }

  hasLayer(layer: 'uv' | 'magnifier' | 'carbon'): boolean {
    return this.hiddenLayers.some((o) => o.getData('layer') === layer);
  }

  drawStamp(s: StampMark): void {
    const bs = this.bs;
    const color = STAMP_COLORS[s.stamp];
    const c = bs.add.container(s.x, s.y);
    const word = STAMP_WORDS[s.stamp];
    const t = bs.txt(0, 0, word, { face: 'label', size: 8, color, align: 'center', bold: true });
    t.setOrigin(0.5);
    const g = bs.add.graphics();
    const w = Math.max(56, t.width + 10),
      h = 18;
    g.lineStyle(2, color, 0.85).strokeRect(-w / 2, -h / 2, w, h);
    c.add([g, t]);
    if (s.stamp === 'HERON') c.add(bs.add.image(-w / 2 - 12, 0, 'fx.heron_emblem').setScale(0.4));
    const wear = bs.add.image(0, 0, 'fx.ink_wear').setDisplaySize(w + 4, h + 4).setAlpha(0.6);
    c.add(wear);
    c.setRotation(s.rot);
    c.setAlpha(0.9);
    this.stampLayer.add(c);
  }

  /** Lift effect while dragging. */
  setLifted(on: boolean): void {
    this.shadow.setPosition(on ? 4 : 2, on ? 5 : 2).setAlpha(on ? 0.35 : 0.25);
  }

  colorFor(): string {
    return hex(PAL.ink);
  }
}
