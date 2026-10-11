/**
 * A paper on the desk: stock image + header + fields (typed or handwritten) + seal + photo + stamps.
 * Draggable; in inspect mode its fields become selectable. Papers can be folded small to keep the desk
 * tidy, and each one carries a little random wear (rings, creases, foxing, faded ink).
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

/** Size of a folded paper. */
export const FOLD_W = 70;
export const FOLD_H = 30;
/** The dog-ear in the top-right corner: click it to fold. */
const TAB = 10;

export interface FieldHit {
  docId: string;
  field: string;
  rect: Phaser.Geom.Rectangle; // local coords
}

/** Small deterministic PRNG for cosmetic variety (not part of the simulation). */
export function cosmeticRng(key: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type MarkState = 'none' | 'pending' | 'flagged' | 'match';

export class DocumentView extends Phaser.GameObjects.Container {
  readonly doc: Doc;
  readonly docType: DocType | undefined;
  readonly dw: number;
  readonly dh: number;
  private fieldZones: { field: string; rect: Phaser.Geom.Rectangle; marker: Phaser.GameObjects.Graphics }[] = [];
  private stampLayer: Phaser.GameObjects.Container;
  private hiddenLayers: Phaser.GameObjects.GameObject[] = [];
  private shadow: Phaser.GameObjects.Rectangle;
  /** Everything that folds away. */
  private paper: Phaser.GameObjects.Container;
  private foldCard: Phaser.GameObjects.Container;
  private tab: Phaser.GameObjects.Graphics;
  onFieldClick: ((field: string) => void) | null = null;
  crossRefMode = false;
  folded = false;
  private selected = new Set<string>();
  private flagged = new Set<string>();
  private matched = new Set<string>();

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
    this.paper = bs.add.container(0, 0);
    this.add(this.paper);
    this.paper.add(bs.add.image(0, 0, stock).setOrigin(0, 0));
    this.wear();
    this.build();
    this.stampLayer = bs.add.container(0, 0);
    this.paper.add(this.stampLayer);
    for (const s of doc.stamps) this.drawStamp(s, false);
    this.tab = bs.add.graphics();
    this.drawTab(false);
    this.paper.add(this.tab);
    this.foldCard = this.buildFoldCard();
    this.foldCard.setVisible(false);
    this.add(this.foldCard);
    this.setSize(this.dw, this.dh);
    bs.add.existing(this);
  }

  /** Visible size (smaller when folded). */
  get vw(): number {
    return this.folded ? FOLD_W : this.dw;
  }
  get vh(): number {
    return this.folded ? FOLD_H : this.dh;
  }

  private hand(): boolean {
    return !!this.docType?.hand;
  }

  private addBody(o: Phaser.GameObjects.GameObject): void {
    this.paper.add(o);
  }

  // ------------------------------------------------------------------ cosmetic wear

  private wear(): void {
    const t = this.docType;
    if (t?.terminal || this.doc.type === 'photo') return;
    const rnd = cosmeticRng(this.doc.id + this.doc.type);
    const g = this.bs.add.graphics();
    const w = this.dw,
      h = this.dh;
    // A tea or coffee ring.
    if (rnd() < 0.22) {
      const cx = 20 + rnd() * (w - 40),
        cy = 20 + rnd() * (h - 40),
        r = 9 + rnd() * 7;
      g.lineStyle(2, 0x8a6a40, 0.18).strokeCircle(cx, cy, r);
      g.lineStyle(1, 0x7a5a30, 0.12).strokeCircle(cx + 0.5, cy + 0.5, r - 2);
    }
    // A crease where it was folded into a pocket.
    if (rnd() < 0.4) {
      const horiz = rnd() < 0.6;
      const p = (horiz ? h : w) * (0.4 + rnd() * 0.2);
      g.lineStyle(1, 0xffffff, 0.18);
      if (horiz) g.lineBetween(0, p, w, p + (rnd() - 0.5) * 3);
      else g.lineBetween(p, 0, p + (rnd() - 0.5) * 3, h);
      g.lineStyle(1, 0x000000, 0.08);
      if (horiz) g.lineBetween(0, p + 1, w, p + 1);
      else g.lineBetween(p + 1, 0, p + 1, h);
    }
    // Foxing: small brown spots.
    const spots = rnd() < 0.35 ? 3 + Math.floor(rnd() * 8) : 0;
    for (let i = 0; i < spots; i++) g.fillStyle(0x8a6a3a, 0.08 + rnd() * 0.1).fillCircle(rnd() * w, rnd() * h, 0.6 + rnd() * 1.6);
    // A thumb smudge near an edge.
    if (rnd() < 0.18) g.fillStyle(0x2a2e3a, 0.06).fillEllipse(rnd() < 0.5 ? 8 : w - 8, 30 + rnd() * (h - 60), 9, 14);
    // A torn or dog-eared bottom corner.
    if (rnd() < 0.15) {
      const left = rnd() < 0.5;
      g.fillStyle(0x3e2b20, 1).fillTriangle(left ? 0 : w, h, left ? 7 : w - 7, h, left ? 0 : w, h - 7);
    }
    this.addBody(g);
  }

  // ------------------------------------------------------------------ content

  private build(): void {
    const bs = this.bs;
    const d = this.doc;
    const t = this.docType;
    const rnd = cosmeticRng(d.id + 'ink');
    // Some papers have been in the sun, or written with a tired ribbon.
    const fade = t?.terminal ? 1 : rnd() < 0.25 ? 0.72 + rnd() * 0.15 : 1;
    const inkColor = d.ink === 'verdigris' ? PAL.verdigris : d.ink === 'pencil' ? PAL.inkSoft : this.hand() ? PAL.inkBlue : PAL.ink;
    const typeFace = d.typeface === 'vale' ? 'type' : t?.terminal ? 'terminal' : 'type';
    // Header + form code + revision
    const headerText = d.title ?? t?.header ?? t?.title ?? '';
    if (headerText) {
      const hdr = bs.txt(this.dw / 2, t?.terminal ? 3 : 10, headerText.toUpperCase(), { face: 'label', size: 5, color: PAL.inkSoft, align: 'center', fixedFace: false });
      hdr.setOrigin(0.5, 0);
      if (hdr.width > this.dw - 16) hdr.setScale((this.dw - 16) / hdr.width, 1);
      this.addBody(hdr);
    }
    if (t?.code) {
      const rev = bs.txt(this.dw - 27, 33, `${t.code}\nRev. ${d.revision ?? 1}`, { face: 'label', size: 5, color: PAL.ink, align: 'center' });
      rev.setOrigin(0.5, 0);
      this.addBody(rev);
      this.fieldZone('_rev', new Phaser.Geom.Rectangle(this.dw - 46, 30, 38, 14));
    }
    // Fields
    for (const f of t?.fields ?? []) {
      const label = bs.txt(f.x, f.y, f.label, { face: 'label', size: 4.5, color: PAL.inkFaded });
      if (label.width > f.w + 20) label.setScale((f.w + 20) / label.width, 1);
      this.addBody(label);
      const value = d.values[f.key] ?? '';
      const isSig = f.attr === 'signature';
      const face = isSig || this.hand() ? 'hand' : typeFace;
      const size = f.size ?? (face === 'hand' ? 7 : face === 'terminal' ? 8 : 6.5);
      const vt = bs.txt(f.x, f.y + 5, value, { face, size, color: face === 'terminal' ? PAL.ink : inkColor });
      if (vt.width > f.w) vt.setScale(f.w / vt.width, Math.max(0.85, f.w / vt.width));
      vt.setAlpha(fade);
      this.addBody(vt);
      this.fieldZone(f.key, new Phaser.Geom.Rectangle(f.x - 1, f.y - 1, f.w + 2, 15));
      // Overwritten figures: a faint second impression visible on close inspection.
      if (d.overwritten?.[f.key]) {
        const ghost = bs.txt(f.x + 0.5, f.y + 5.5, d.overwritten[f.key] as string, { face, size, color: inkColor });
        ghost.setAlpha(0).setData('layer', 'magnifier');
        this.addBody(ghost);
        this.hiddenLayers.push(ghost);
      }
    }
    // Free-text body
    if (t?.body && d.body) {
      const b = bs.txt(t.body.x, t.body.y, d.body, { face: (d.typeface === 'vale' ? 'type' : t.body.face) as 'type', size: t.body.size, color: inkColor, wrap: t.body.w, lineSpacing: 2 });
      b.setAlpha(fade);
      this.addBody(b);
    }
    // Photo
    if (t?.photo && d.photo) {
      const p = makePortrait(bs, t.photo.x + (t.photo.w - 32) / 2, t.photo.y + (t.photo.h - 40) / 2, d.photo as never, undefined, 0.5);
      this.addBody(p);
      this.fieldZone('_photo', new Phaser.Geom.Rectangle(t.photo.x, t.photo.y, t.photo.w, t.photo.h));
    }
    // Seal (or its absence)
    if (t?.seal) {
      const g = bs.add.graphics();
      if (d.sealed !== false && d.sealForged) {
        // A counterfeit: one ring, browner, lettered wrong.
        g.lineStyle(1, 0x8a4a32, 0.75).strokeCircle(t.seal.x, t.seal.y, 10);
        const st = bs.txt(t.seal.x, t.seal.y, 'SEAI', { face: 'label', size: 4, color: 0x8a4a32, align: 'center' });
        st.setOrigin(0.5).setAlpha(0.8);
        this.addBody(g);
        this.addBody(st);
      } else if (d.sealed !== false) {
        g.lineStyle(1, PAL.stampRed, 0.7).strokeCircle(t.seal.x, t.seal.y, 11);
        g.lineStyle(1, PAL.stampRed, 0.5).strokeCircle(t.seal.x, t.seal.y, 8);
        const st = bs.txt(t.seal.x, t.seal.y, 'SEAL', { face: 'label', size: 4, color: PAL.stampRed, align: 'center' });
        st.setOrigin(0.5).setAlpha(0.8);
        this.addBody(g);
        this.addBody(st);
      } else {
        g.lineStyle(1, PAL.paperShadow, 0.6).strokeCircle(t.seal.x, t.seal.y, 11);
        this.addBody(g);
      }
      this.fieldZone('_seal', new Phaser.Geom.Rectangle(t.seal.x - 12, t.seal.y - 12, 24, 24));
    }
    // Signature line (authored docs)
    if (d.signature) {
      const sig = bs.txt(this.dw - 12, this.dh - 22, d.signature.name, { face: 'hand', size: 8, color: inkColor, align: 'right' });
      sig.setOrigin(1, 0);
      this.addBody(sig);
      if (d.signature.hand === 'spouse') {
        // Her full stop: a small drawn moth.
        const mx = this.dw - 8,
          my = this.dh - 15;
        const g = bs.add.graphics();
        g.fillStyle(inkColor, 0.9).fillEllipse(mx, my, 2, 4).fillTriangle(mx, my, mx - 4, my - 3, mx - 3, my + 2).fillTriangle(mx, my, mx + 4, my - 3, mx + 3, my + 2);
        this.addBody(g);
      }
    }
    // An image clipped to the paper (seed packet, photograph).
    if (d.image && bs.textures.exists(d.image)) {
      const isPhoto = d.type === 'photo';
      const img = bs.add.image(isPhoto ? 8 : this.dw - 6, 8, d.image).setOrigin(isPhoto ? 0 : 1, 0);
      if (isPhoto) img.setDisplaySize(this.dw - 16, Math.min(this.dh - 24, (img.height * (this.dw - 16)) / img.width));
      else img.setRotation(0.06);
      this.addBody(img);
      const sx = img.displayWidth / img.width;
      for (const o of d.imageOverlay ?? []) {
        const t2 = bs.txt(img.x + o.x * sx, img.y + o.y * sx, o.text, { face: o.face as 'stone', size: o.size * sx, color: parseInt(o.color.slice(1), 16), align: 'center', fixedFace: true });
        t2.setOrigin(0.5, 0);
        this.addBody(t2);
      }
      if (!isPhoto) this.addBody(bs.add.rectangle(this.dw - 30, 6, 3, 12, PAL.steel).setOrigin(0, 0));
    }
    // UV-only marks
    for (const u of d.uv ?? []) {
      const ut = bs.txt(u.x, u.y, u.text, { face: 'hand', size: 7, color: 0xd8c8ff });
      ut.setAlpha(0).setData('layer', 'uv');
      this.addBody(ut);
      this.hiddenLayers.push(ut);
    }
    if (d.carbon) {
      const ct = bs.txt(14, 40, d.carbon, { face: 'type', size: 6.5, color: 0x2a3048, wrap: this.dw - 28, lineSpacing: 2 });
      ct.setAlpha(0).setData('layer', 'carbon');
      this.addBody(ct);
      this.hiddenLayers.push(ct);
    }
    if (d.watermark === 'heron') {
      const wm = bs.add.image(this.dw / 2, this.dh / 2, 'doc.heron_watermark').setAlpha(0).setData('layer', 'uv');
      this.addBody(wm);
      this.hiddenLayers.push(wm);
    }
    // Fatigue: a faint double image.
    if (this.opts.fatigueBlur && this.opts.fatigueBlur > 0) this.setAlpha(1 - this.opts.fatigueBlur * 0.15);
  }

  private fieldZone(field: string, rect: Phaser.Geom.Rectangle): void {
    const marker = this.bs.add.graphics();
    this.addBody(marker);
    this.fieldZones.push({ field, rect, marker });
  }

  // ------------------------------------------------------------------ folding

  private buildFoldCard(): Phaser.GameObjects.Container {
    const bs = this.bs;
    const c = bs.add.container(0, 0);
    const g = bs.add.graphics();
    g.fillStyle(0x000000, 0.25).fillRect(2, 2, FOLD_W, FOLD_H);
    g.fillStyle(PAL.paper, 1).fillRect(0, 0, FOLD_W, FOLD_H);
    g.fillStyle(PAL.paperLight, 1).fillRect(0, 0, FOLD_W, FOLD_H / 2);
    g.lineStyle(1, PAL.paperShadow, 1).lineBetween(0, FOLD_H / 2, FOLD_W, FOLD_H / 2);
    g.lineStyle(1, PAL.paperDark, 1).strokeRect(0.5, 0.5, FOLD_W - 1, FOLD_H - 1);
    // a sliver of the stamp colour if it has been stamped
    c.add(g);
    const code = this.docType?.code ?? '';
    const title = (this.doc.title ?? this.docType?.title ?? '').toUpperCase();
    const head = bs.txt(4, 3, code ? `${code} · ${title}` : title, { face: 'label', size: 4, color: PAL.inkSoft });
    if (head.width > FOLD_W - 8) head.setScale((FOLD_W - 8) / head.width, 1);
    const name = this.doc.values.name ?? this.doc.values.nameA ?? this.doc.values.lostName ?? '';
    const who = bs.txt(4, 16, name, { face: this.hand() ? 'hand' : 'type', size: 5.5, color: PAL.ink });
    if (who.width > FOLD_W - 8) who.setScale((FOLD_W - 8) / who.width, 1);
    c.add([head, who]);
    return c;
  }

  /** Is a local point on the fold corner? */
  isFoldTab(lx: number, ly: number): boolean {
    if (this.folded) return false;
    return lx >= this.dw - TAB && ly <= TAB && lx <= this.dw && ly >= 0;
  }

  /** Highlight the dog-ear when hovered. */
  hoverTab(on: boolean): void {
    this.drawTab(on);
  }

  private drawTab(hot: boolean): void {
    const g = this.tab;
    g.clear();
    const x = this.dw,
      s = TAB;
    g.fillStyle(PAL.woodDark, hot ? 0.9 : 0.55).fillTriangle(x - s, 0, x, 0, x, s);
    g.fillStyle(hot ? PAL.paperLight : PAL.paperShadow, 1).fillTriangle(x - s, 0, x - s, s, x, s);
    g.lineStyle(1, PAL.paperDark, 1).lineBetween(x - s, 0, x, s);
  }

  fold(on: boolean, animate = true): void {
    if (on === this.folded) return;
    this.folded = on;
    const hit = this.input?.hitArea as Phaser.Geom.Rectangle | undefined;
    hit?.setTo(0, 0, this.vw, this.vh);
    this.setSize(this.vw, this.vh);
    this.shadow.setSize(this.vw, this.vh);
    const tweens = this.bs.tweens;
    if (!animate) {
      this.paper.setVisible(!on).setScale(1);
      this.foldCard.setVisible(on).setScale(1);
      return;
    }
    if (on) {
      this.foldCard.setVisible(false);
      tweens.add({
        targets: this.paper,
        scaleY: 0.08,
        scaleX: FOLD_W / this.dw,
        duration: 150,
        ease: 'Quad.easeIn',
        onComplete: () => {
          this.paper.setVisible(false).setScale(1);
          this.foldCard.setVisible(true).setScale(1, 0.2);
          tweens.add({ targets: this.foldCard, scaleY: 1, duration: 90, ease: 'Back.easeOut' });
        },
      });
    } else {
      this.foldCard.setVisible(false);
      this.paper.setVisible(true).setScale(FOLD_W / this.dw, 0.08);
      tweens.add({ targets: this.paper, scaleX: 1, scaleY: 1, duration: 170, ease: 'Back.easeOut' });
    }
  }

  // ------------------------------------------------------------------ inspect

  /** Field under a local point (inspect picking). */
  fieldAt(lx: number, ly: number): string | null {
    if (this.folded) return null;
    for (let i = this.fieldZones.length - 1; i >= 0; i--) {
      const z = this.fieldZones[i]!;
      if (Phaser.Geom.Rectangle.Contains(z.rect, lx, ly)) return z.field;
    }
    return null;
  }

  /** Centre of a field in world coordinates (for discrepancy strings). */
  fieldCenter(field: string): { x: number; y: number } | null {
    const z = this.fieldZones.find((f) => f.field === field);
    if (!z) return null;
    if (this.folded) return { x: this.x + FOLD_W / 2, y: this.y + FOLD_H / 2 };
    return { x: this.x + z.rect.centerX, y: this.y + z.rect.centerY };
  }

  setCrossRef(on: boolean, patterns: boolean): void {
    this.crossRefMode = on;
    this.redrawMarkers(patterns);
  }

  /** The pending (first-clicked) field. */
  setSelected(fields: string[], patterns: boolean): void {
    this.selected = new Set(fields);
    this.redrawMarkers(patterns);
  }

  /** Fields involved in a discrepancy (red). */
  setFlagged(fields: string[], patterns: boolean): void {
    this.flagged = new Set(fields);
    this.redrawMarkers(patterns);
  }

  /** Briefly mark fields that matched (green), then fade. */
  flashMatch(fields: string[], patterns: boolean): void {
    for (const f of fields) this.matched.add(f);
    this.redrawMarkers(patterns);
    this.bs.time.delayedCall(700, () => {
      for (const f of fields) this.matched.delete(f);
      if (this.active) this.redrawMarkers(patterns);
    });
  }

  hover(field: string | null, patterns: boolean): void {
    this.redrawMarkers(patterns, field);
  }

  private stateOf(field: string): MarkState {
    if (this.selected.has(field)) return 'pending';
    if (this.flagged.has(field)) return 'flagged';
    if (this.matched.has(field)) return 'match';
    return 'none';
  }

  private redrawMarkers(patterns: boolean, hover: string | null = null): void {
    for (const z of this.fieldZones) {
      const g = z.marker;
      g.clear();
      if (!this.crossRefMode) continue;
      const r = z.rect;
      const state = this.stateOf(z.field);
      if (state === 'pending') {
        const c = patterns ? PAL.cbA : PAL.highlight;
        g.fillStyle(c, 0.3).fillRect(r.x, r.y, r.width, r.height);
        g.lineStyle(1, c, 1).strokeRect(r.x + 0.5, r.y + 0.5, r.width - 1, r.height - 1);
        if (patterns) for (let x = r.x; x < r.x + r.width; x += 4) g.lineStyle(1, c, 0.6).lineBetween(x, r.y + r.height, x + 3, r.y);
      } else if (state === 'flagged') {
        const c = patterns ? PAL.cbB : PAL.bad;
        g.fillStyle(c, 0.16).fillRect(r.x, r.y, r.width, r.height);
        g.lineStyle(1.5, c, 1).strokeRect(r.x + 0.5, r.y + 0.5, r.width - 1, r.height - 1);
        if (patterns) for (let x = r.x; x < r.x + r.width; x += 5) g.lineStyle(1, c, 0.5).lineBetween(x, r.y, x + 4, r.y + r.height);
      } else if (state === 'match') {
        g.lineStyle(1.5, PAL.good, 1).strokeRect(r.x + 0.5, r.y + 0.5, r.width - 1, r.height - 1);
      } else if (hover === z.field) {
        g.fillStyle(PAL.highlight, 0.12).fillRect(r.x, r.y, r.width, r.height);
        g.lineStyle(1, PAL.highlight, 0.9).strokeRect(r.x + 0.5, r.y + 0.5, r.width - 1, r.height - 1);
      } else {
        g.lineStyle(1, PAL.inkFaded, 0.22).strokeRect(r.x + 0.5, r.y + 0.5, r.width - 1, r.height - 1);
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

  // ------------------------------------------------------------------ stamps

  /**
   * Draw a stamp impression. Each one is a little different: ink load, a fainter edge where the
   * stamp didn't sit flat, speckled gaps, a slight blur on a heavy press.
   */
  drawStamp(s: StampMark, animate = true): void {
    const bs = this.bs;
    const color = STAMP_COLORS[s.stamp];
    const ink = s.ink ?? 0.9;
    const rnd = cosmeticRng(`${s.seed ?? s.x * 31 + s.y}`);
    const c = bs.add.container(s.x, s.y);
    const word = STAMP_WORDS[s.stamp];
    const t = bs.txt(0, 0, word, { face: 'label', size: 8, color, align: 'center', bold: true });
    t.setOrigin(0.5);
    const g = bs.add.graphics();
    const w = Math.max(56, t.width + 10),
      h = 18;
    g.lineStyle(2, color, 0.9).strokeRect(-w / 2, -h / 2, w, h);
    g.lineStyle(1, color, 0.5).strokeRect(-w / 2 + 2, -h / 2 + 2, w - 4, h - 4);
    c.add([g, t]);
    // Heavy press: a faint offset ghost.
    if (ink > 0.92) {
      const ghost = bs.txt(0.8, 0.6, word, { face: 'label', size: 8, color, align: 'center', bold: true }).setOrigin(0.5).setAlpha(0.25);
      c.add(ghost);
    }
    if (s.stamp === 'HERON') c.add(bs.add.image(-w / 2 - 12, 0, 'fx.heron_emblem').setScale(0.4));
    // Gaps in the ink: paper-coloured speckle, heavier on one side (the stamp rocked).
    const gaps = bs.add.graphics();
    const side = rnd() < 0.5 ? -1 : 1;
    const n = Math.floor((1.2 - ink) * 70);
    for (let i = 0; i < n; i++) {
      const bias = rnd() < 0.6 ? side : rnd() < 0.5 ? -1 : 1;
      const px = (bias * (0.2 + rnd() * 0.8) * w) / 2;
      const py = (rnd() - 0.5) * h;
      gaps.fillStyle(PAL.paperLight, 0.5 + rnd() * 0.5).fillRect(px, py, 1 + Math.floor(rnd() * 2), 1);
    }
    c.add(gaps);
    const wear = bs.add.image(0, 0, 'fx.ink_wear').setDisplaySize(w + 4, h + 4).setAlpha(0.5);
    c.add(wear);
    c.setRotation(s.rot);
    this.stampLayer.add(c);
    const final = 0.6 + ink * 0.35;
    if (animate) {
      // Ink soaks in.
      c.setAlpha(final + 0.1).setScale(1.06);
      bs.tweens.add({ targets: c, alpha: final, scale: 1, duration: 260, ease: 'Quad.easeOut' });
    } else c.setAlpha(final);
  }

  /** The paper jumps a little under the stamp. */
  jolt(): void {
    const y = this.y;
    this.bs.tweens.add({ targets: this, y: y + 1.5, duration: 45, yoyo: true, ease: 'Quad.easeOut', onComplete: () => this.setY(y) });
  }

  /** Lift effect while dragging. */
  setLifted(on: boolean): void {
    this.shadow.setPosition(on ? 4 : 2, on ? 5 : 2).setAlpha(on ? 0.35 : 0.25);
  }

  colorFor(): string {
    return hex(PAL.ink);
  }
}
