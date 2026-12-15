/**
 * A paper on the desk: stock image + header + fields (typed or handwritten) + seal + photo + stamps.
 * Draggable; its fields light up under the pointer (a click ties a thread to one). Papers can be folded
 * small to keep the desk tidy, and each one carries a little random wear (rings, creases, foxing, faded
 * ink). A correction that went through is struck through in red pencil, the true value written above.
 */
import Phaser from 'phaser';
import { verbStamp } from './WallBoard';
import type { BaseScene } from '../scenes/BaseScene';
import type { DocType } from '../content/schemas';
import type { Doc, StampMark, Stamp } from '../sim/cases/types';
import { paintForgery, type ForgeryLook } from './forgery';
import { PAL, hex, mix as mixColor } from './palette';
import { makePortrait } from './portrait';
import { getZoom } from '../app/viewport';
import { buildStyle } from './fonts';
import { services } from '../app/services';

/** Round 2 stamps: the clerk's two powers and the stolen third. */
export const ACTION_INK: Record<'RECORD' | 'CONTEST' | 'HERON', { color: number; word: string }> = {
  RECORD: { color: 0x1e2028, word: 'SO RECORDED' },
  CONTEST: { color: 0xa8302a, word: 'CONTESTED' },
  HERON: { color: PAL.verdigris, word: 'HERON OFFICE' },
};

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

/**
 * Make a text fit a box: shrink it evenly first (down to 75%), then narrow it a little more if it must.
 * Never stretched, never squashed flat.
 */
export function fit(t: Phaser.GameObjects.Text, maxW: number, maxH: number): void {
  const k = Math.min(1, maxW / Math.max(1, t.width), maxH / Math.max(1, t.height));
  if (k >= 1) return;
  const even = Math.max(0.75, k);
  t.setScale(Math.min(even, maxW / Math.max(1, t.width)), even);
}

/**
 * A hand-drawn ellipse in red pencil (Round 17): begins at `a0`, runs a little past its start (the pencil's
 * overshoot), its radius breathing slightly as a hand's does. `k` is how much of it has been drawn (0–1).
 */
export function traceEllipse(
  g: Phaser.GameObjects.Graphics,
  s: { cx: number; cy: number; rx: number; ry: number; a0: number; phase: number },
  k: number,
  width: number,
  alpha: number,
  pass: number,
): void {
  if (k <= 0) return;
  const sweep = Math.PI * 2 + 0.5;
  const n = Math.max(2, Math.ceil(40 * k));
  g.lineStyle(width, 0xa8302a, alpha);
  g.beginPath();
  for (let i = 0; i <= n; i++) {
    const a = s.a0 + (sweep * k * i) / n;
    const wob = 1 + 0.045 * Math.sin(3 * a + s.phase + pass) + 0.02 * Math.sin(7 * a + s.phase);
    // The end drifts outward a touch, as a pencil does when it comes round past where it began.
    const drift = 1 + Math.max(0, (a - s.a0 - Math.PI * 2) * 0.12);
    const x = s.cx + Math.cos(a) * s.rx * wob * drift,
      y = s.cy + Math.sin(a) * s.ry * wob * drift;
    if (i === 0) g.moveTo(x, y);
    else g.lineTo(x, y);
  }
  g.strokePath();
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
  private fieldZones: { field: string; rect: Phaser.Geom.Rectangle; marker: Phaser.GameObjects.Graphics }[] =
    [];
  /** The value text of each field (for the red pencil). */
  private valueTexts = new Map<string, Phaser.GameObjects.Text>();
  /** Stamp ink, drawn into a texture the size of the paper so it is clipped to the paper's edge. */
  private ink: Phaser.GameObjects.RenderTexture;
  /** Wet ink while it spreads. */
  private wet: Phaser.GameObjects.RenderTexture;
  private zoom = 1;
  private hiddenLayers: Phaser.GameObjects.GameObject[] = [];
  /** Where a free-text body ends, so hidden layers can sit below it. */
  private bodyBottom = 0;
  private shadow: Phaser.GameObjects.Rectangle;
  /** Everything that folds away. */
  private paper: Phaser.GameObjects.Container;
  private foldCard: Phaser.GameObjects.Container;
  private tab: Phaser.GameObjects.Graphics;
  /** The dog-eared corner: its own small hit area (it never starts a drag). */
  readonly corner: Phaser.GameObjects.Zone;
  private hoverG: Phaser.GameObjects.Graphics;
  private hovered = false;
  private focused = false;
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
    this.zoom = getZoom();
    this.ink = bs.add
      .renderTexture(0, 0, this.dw * this.zoom, this.dh * this.zoom)
      .setOrigin(0, 0)
      .setScale(1 / this.zoom);
    this.wet = bs.add
      .renderTexture(0, 0, this.dw * this.zoom, this.dh * this.zoom)
      .setOrigin(0, 0)
      .setScale(1 / this.zoom);
    this.paper.add([this.ink, this.wet]);
    for (const s of doc.stamps) this.drawStamp(s, false);
    this.foldCard = this.buildFoldCard();
    this.foldCard.setVisible(false);
    this.add(this.foldCard);
    this.hoverG = bs.add.graphics();
    this.add(this.hoverG);
    // The dog-ear sits above both the paper and the folded slip.
    this.tab = bs.add.graphics();
    this.add(this.tab);
    this.corner = bs.add.zone(this.dw - TAB, 0, TAB, TAB).setOrigin(0, 0);
    this.add(this.corner);
    this.drawTab(false);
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
    for (let i = 0; i < spots; i++)
      g.fillStyle(0x8a6a3a, 0.08 + rnd() * 0.1).fillCircle(rnd() * w, rnd() * h, 0.6 + rnd() * 1.6);
    // A thumb smudge near an edge.
    if (rnd() < 0.18)
      g.fillStyle(0x2a2e3a, 0.06).fillEllipse(rnd() < 0.5 ? 8 : w - 8, 30 + rnd() * (h - 60), 9, 14);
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
    const inkColor =
      d.ink === 'verdigris'
        ? PAL.verdigris
        : d.ink === 'pencil'
          ? PAL.inkSoft
          : this.hand()
            ? PAL.inkBlue
            : PAL.ink;
    const typeFace = d.typeface === 'vale' ? 'type' : t?.terminal ? 'terminal' : 'type';
    // Round 17: a forged permit's differences, painted over its stock before anything is printed on it.
    const look: ForgeryLook =
      d.forgery && t?.tint
        ? paintForgery(bs, (o) => this.addBody(o), d, d.type, parseInt(t.tint.slice(1), 16), this.dw, this.dh)
        : {};
    // Header + form code + revision
    const headerText = look.header ?? d.title ?? t?.header ?? t?.title ?? '';
    // An open booklet has a spine down the middle: its heading goes half on each page, not across the fold.
    const spine = t?.stock === 'doc.id' && headerText.includes(' · ');
    const heads: [string, number, number][] = spine
      ? [
          [headerText.split(' · ')[0] ?? '', this.dw / 4, this.dw / 2 - 8],
          // The right page's heading stops short of the dog-eared corner (B-138: "IDENTITY BOOKLE▸").
          [headerText.split(' · ').slice(1).join(' · '), (this.dw * 3) / 4, this.dw / 2 - 2 * (TAB + 3)],
        ]
      : headerText
        ? [[headerText, this.dw / 2, this.dw - 2 * (TAB + 5)]]
        : [];
    // A permit's band is its colour: the title sits in it, dark, clear of the emblem on the left.
    const tint = t?.tint ? parseInt(t.tint.slice(1), 16) : null;
    for (const [text, cx, room] of heads) {
      const hdr =
        tint && look.face === 'hand'
          ? bs.txt(cx + 6, 4, text, { face: 'hand', size: 8, color: look.ink ?? 0xf0e0c0, align: 'center' })
          : tint
            ? bs.txt(cx + 6, 6, text.toUpperCase(), {
                face: 'label',
                size: 6.5,
                color: mixColor(tint, 0x000000, 0.45),
                align: 'center',
                fixedFace: false,
              })
            : bs.txt(cx, t?.terminal ? 3 : spine ? 6 : 10, text.toUpperCase(), {
                face: 'label',
                size: 5,
                color: PAL.inkSoft,
                align: 'center',
                fixedFace: false,
              });
      hdr.setOrigin(0.5, 0);
      fit(hdr, tint ? room - 24 : room, tint ? 10 : 8);
      this.addBody(hdr);
    }
    // The paper as a whole (circle it when the fault is the paper itself: a carbon, a missing enclosure).
    this.fieldZone('_form', new Phaser.Geom.Rectangle(10, t?.terminal ? 1 : 7, this.dw - 20 - TAB, 12));
    if (t?.code) {
      // The form-number box (drawn in the stock, 38×18): the code over the revision, inside it.
      const rev = bs.txt(this.dw - 27, 36, `${t.code}\nRev. ${d.revision ?? 1}`, {
        face: 'label',
        size: 5,
        color: PAL.ink,
        align: 'center',
        lineSpacing: 0,
      });
      rev.setOrigin(0.5, 0.5);
      fit(rev, 34, 16);
      this.addBody(rev);
      this.fieldZone('_rev', new Phaser.Geom.Rectangle(this.dw - 46, 27, 38, 18));
    }
    // Fields
    for (const f of t?.fields ?? []) {
      if (f.optional && d.values[f.key] === undefined) continue;
      // Printed labels are small and stay small (a larger text setting must not push them into the entry).
      const room = Math.max(20, Math.min(f.w + 20, this.dw - f.x - 4));
      const label = bs.txt(f.x, f.y, f.label, {
        face: 'label',
        size: 4.5,
        color: tint ? mixColor(tint, PAL.ink, 0.6) : PAL.inkFaded,
      });
      fit(label, room, 7);
      this.addBody(label);
      const value = d.values[f.key] ?? '';
      const isSig = f.attr === 'signature';
      const face =
        isSig || this.hand() || look.face === 'hand' ? 'hand' : look.face === 'ui' ? 'ui' : typeFace;
      const size = f.size ?? (face === 'hand' ? 7 : face === 'terminal' ? 8 : 6.5);
      // A Q in a booklet's Class is stamped in red: it is the one thing on the booklet that is not the clerk's.
      const isQ = f.attr === 'recordClass' && value.trim().toUpperCase() === 'Q';
      // A permit's larger entries sit a pixel lower, clear of their label.
      // Larger text settings make the labels taller too: the entry moves down with them.
      const below = (tint ? 7 : 6) + Math.round((services.settings.textScale - 1) * 3);
      const width = Math.min(f.w, this.dw - f.x - 3);
      const vt = bs.txt(f.x, f.y + below, value, {
        face,
        size,
        color: isQ ? PAL.stampRed : face === 'terminal' ? PAL.ink : (look.ink ?? inkColor),
        bold: isQ,
        ...(f.lines > 1 ? { wrap: width, lineSpacing: 0 } : {}),
      });
      // The entry fits its box and the paper (the right page of a booklet used to cut "Hallow Junction"); an
      // entry allowed more lines wraps onto them before it shrinks.
      fit(
        vt,
        width,
        (tint ? 10 : 12) + (f.lines - 1) * Math.round(size * services.settings.textScale * 1.15),
      );
      vt.setAlpha(fade);
      this.addBody(vt);
      this.valueTexts.set(f.key, vt);
      this.fieldZone(f.key, new Phaser.Geom.Rectangle(f.x - 1, f.y - 1, f.w + 2, 15 + (f.lines - 1) * 8));
      // Overwritten figures: the ink sits heavier (a second pass, a hair off), and under the lamp the figure
      // beneath shows through (Round 14: the heavier ink is the plain-sight sign to reach for the lamp).
      if (d.overwritten?.[f.key]) {
        const heavy = bs.txt(vt.x + 0.6, vt.y + 0.3, value, { face, size, color: inkColor });
        heavy.setScale(vt.scaleX, vt.scaleY).setAlpha(0.6 * fade);
        this.addBody(heavy);
        const ghost = bs.txt(f.x + 0.5, vt.y + 0.5, d.overwritten[f.key] as string, {
          face,
          size,
          color: inkColor,
        });
        ghost.setAlpha(0).setData('layer', 'magnifier');
        this.addBody(ghost);
        this.hiddenLayers.push(ghost);
      }
    }
    // Round 17 (D-088): the microprint along a permit's band. To the eye a fine dotted rule; the loupe reads it.
    if (tint) {
      const mg = bs.add.graphics();
      const dots = d.forgery?.kind === 'microprint' && this.microWords().startsWith('·');
      for (let x = 6; x < this.dw - 6; x += dots ? 3 : 1.5)
        mg.fillStyle(mixColor(tint, PAL.black, 0.35), dots ? 0.55 : 0.4).fillRect(
          x,
          20.2,
          dots ? 1 : 0.8,
          0.7,
        );
      this.addBody(mg);
    }
    // A permit's own condition, printed along its foot under CONDITIONS. A thread from it checks it.
    if (t?.condition) {
      const c = t.condition;
      const head = bs.txt(c.x, c.y, 'CONDITIONS', {
        face: 'label',
        size: 4.5,
        color: tint ? mixColor(tint, PAL.ink, 0.5) : PAL.inkFaded,
      });
      fit(head, c.w, 8);
      this.addBody(head);
      const ct = bs.txt(c.x, c.y + head.displayHeight + 2, c.text, {
        face: 'type',
        size: 6,
        color: PAL.ink,
        wrap: c.w,
        lineSpacing: 0,
      });
      fit(ct, c.w, this.dh - ct.y - 2);
      this.addBody(ct);
      this.fieldZone('_cond', new Phaser.Geom.Rectangle(c.x - 1, c.y - 1, c.w + 2, this.dh - c.y - 1));
    }
    // Free-text body
    if (t?.body && d.body) {
      // Below the printed header (it used to start on top of it), and shrunk to fit the paper if long.
      const top = headerText && t.body.y < 20 ? 20 : t.body.y;
      const b = bs.txt(t.body.x, top, d.body, {
        face: (d.typeface === 'vale' ? 'type' : t.body.face) as 'type',
        size: t.body.size,
        color: inkColor,
        wrap: t.body.w,
        lineSpacing: 2,
      });
      const room = this.dh - top - 6;
      if (b.height > room) b.setScale(room / b.height);
      b.setAlpha(fade);
      this.addBody(b);
      this.bodyBottom = top + b.displayHeight;
    }
    // Round 18 (D-093): a notice's word, rubber-stamped across its corner.
    if (d.verb) this.addBody(verbStamp(bs, this.dw - 30, this.dh - 14, d.verb, d.verb.length > 5 ? 6 : 7, -0.12));
    // Photo
    if (t?.photo && (d.photo || d.photoState === 'missing')) {
      const ph = t.photo;
      if (d.photo)
        this.addBody(
          makePortrait(bs, ph.x + (ph.w - 32) / 2, ph.y + (ph.h - 40) / 2, d.photo as never, d.photoKey, 0.5),
        );
      else this.addBody(this.tornOut(ph));
      // Round 18 (D-092): the Hall's dry stamp, pressed across the photograph's corner onto the page. Put back in,
      // the photograph's quarter of the ring no longer meets the page's.
      if (d.type === 'id_booklet') this.addBody(this.dryStamp(ph, d.photoState === 'resealed'));
      this.fieldZone('_photo', new Phaser.Geom.Rectangle(ph.x, ph.y, ph.w, ph.h));
    }
    // Seal (or its absence)
    if (t?.seal) {
      const g = bs.add.graphics();
      if (d.sealed !== false && look.seal) {
        // A forger's own seal (Round 17): REAL, SEEL — one ring, the wrong colour.
        g.lineStyle(1.25, look.seal.color, 0.8).strokeCircle(t.seal.x, t.seal.y, 10);
        if (look.seal.rings === 2) g.lineStyle(1, look.seal.color, 0.5).strokeCircle(t.seal.x, t.seal.y, 7);
        const st = bs.txt(t.seal.x, t.seal.y, look.seal.text, {
          face: look.face === 'hand' ? 'hand' : 'label',
          size: look.face === 'hand' ? 6 : 4,
          color: look.seal.color,
          align: 'center',
        });
        st.setOrigin(0.5).setAlpha(0.85);
        this.addBody(g);
        this.addBody(st);
      } else if (d.sealed !== false && d.sealForged) {
        // A counterfeit: one ring, browner, lettered wrong.
        g.lineStyle(1, 0x8a4a32, 0.75).strokeCircle(t.seal.x, t.seal.y, 10);
        const st = bs.txt(t.seal.x, t.seal.y, 'SEAI', {
          face: 'label',
          size: 4,
          color: 0x8a4a32,
          align: 'center',
        });
        st.setOrigin(0.5).setAlpha(0.8);
        this.addBody(g);
        this.addBody(st);
      } else if (d.sealed !== false) {
        g.lineStyle(1, PAL.stampRed, 0.7).strokeCircle(t.seal.x, t.seal.y, 11);
        g.lineStyle(1, PAL.stampRed, 0.5).strokeCircle(t.seal.x, t.seal.y, 8);
        const st = bs.txt(t.seal.x, t.seal.y, 'SEAL', {
          face: 'label',
          size: 4,
          color: PAL.stampRed,
          align: 'center',
        });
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
      const sig = bs.txt(this.dw - 12, this.dh - 22, d.signature.name, {
        face: 'hand',
        size: 8,
        color: inkColor,
        align: 'right',
      });
      sig.setOrigin(1, 0);
      this.addBody(sig);
      const sw = Math.min(this.dw - 16, sig.width + 6);
      this.fieldZone('_sig', new Phaser.Geom.Rectangle(this.dw - 10 - sw, this.dh - 24, sw, 16));
      if (d.signature.hand === 'spouse') {
        // Her full stop: a small drawn moth.
        const mx = this.dw - 8,
          my = this.dh - 15;
        const g = bs.add.graphics();
        g.fillStyle(inkColor, 0.9)
          .fillEllipse(mx, my, 2, 4)
          .fillTriangle(mx, my, mx - 4, my - 3, mx - 3, my + 2)
          .fillTriangle(mx, my, mx + 4, my - 3, mx + 3, my + 2);
        this.addBody(g);
      }
    }
    // An image clipped to the paper (seed packet, photograph).
    if (d.image && bs.textures.exists(d.image)) {
      const isPhoto = d.type === 'photo';
      const img = bs.add.image(isPhoto ? 8 : this.dw - 6, 8, d.image).setOrigin(isPhoto ? 0 : 1, 0);
      if (isPhoto)
        img.setDisplaySize(this.dw - 16, Math.min(this.dh - 24, (img.height * (this.dw - 16)) / img.width));
      else img.setRotation(0.06);
      this.addBody(img);
      const sx = img.displayWidth / img.width;
      for (const o of d.imageOverlay ?? []) {
        const t2 = bs.txt(img.x + o.x * sx, img.y + o.y * sx, o.text, {
          face: o.face as 'stone',
          size: o.size * sx,
          color: parseInt(o.color.slice(1), 16),
          align: 'center',
          fixedFace: true,
        });
        t2.setOrigin(0.5, 0);
        this.addBody(t2);
      }
      if (!isPhoto) this.addBody(bs.add.rectangle(this.dw - 30, 6, 3, 12, PAL.steel).setOrigin(0, 0));
    }
    // UV-only marks
    for (const u of d.uv ?? []) {
      const ut = bs.txt(u.x, u.y, u.text, {
        face: u.size && u.size > 10 ? 'stone' : 'hand',
        size: u.size ?? 7,
        color: 0xd8c8ff,
        bold: !!u.size && u.size > 10,
      });
      if (u.angle) ut.setAngle(u.angle);
      // A stamp in fluorescent ink: it glows, edged darker, so it reads under the violet light.
      if (u.size && u.size > 10) ut.setColor('#f0e4ff').setStroke('#5a2aa0', 3);
      ut.setAlpha(0).setData('layer', 'uv');
      this.addBody(ut);
      this.hiddenLayers.push(ut);
    }
    if (d.carbon) {
      // Raised from the carbon below any note written on it (it used to print on top of the note).
      const ct = bs.txt(14, Math.max(40, this.bodyBottom + 10), d.carbon, {
        face: 'type',
        size: 6.5,
        color: 0x2a3048,
        wrap: this.dw - 28,
        lineSpacing: 2,
      });
      ct.setAlpha(0).setData('layer', 'carbon');
      this.addBody(ct);
      this.hiddenLayers.push(ct);
    }
    if (d.watermark === 'heron') {
      const wm = bs.add
        .image(this.dw / 2, this.dh / 2, 'doc.heron_watermark')
        .setAlpha(0)
        .setData('layer', 'uv');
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
    const head = bs.txt(4, 3, code ? `${code} · ${title}` : title, {
      face: 'label',
      size: 4,
      color: PAL.inkSoft,
    });
    fit(head, FOLD_W - 8, 8);
    const name = this.doc.values.name ?? this.doc.values.nameA ?? this.doc.values.lostName ?? '';
    const who = bs.txt(4, 16, name, { face: this.hand() ? 'hand' : 'type', size: 5.5, color: PAL.ink });
    fit(who, FOLD_W - 8, 12);
    c.add([head, who]);
    return c;
  }

  /** Is a local point on the fold corner? */
  isFoldTab(lx: number, ly: number): boolean {
    const w = this.vw;
    return lx >= w - TAB && ly <= TAB && lx <= w && ly >= 0;
  }

  /** Highlight the dog-ear when hovered. */
  hoverTab(on: boolean): void {
    this.drawTab(on);
  }

  private drawTab(hot: boolean): void {
    const g = this.tab;
    g.clear();
    const x = this.vw,
      s = TAB,
      lift = hot ? 2 : 0;
    // Hovered, the corner lifts a little off the paper.
    g.fillStyle(PAL.woodDark, hot ? 0.9 : 0.55).fillTriangle(x - s, 0, x, 0, x, s);
    if (hot) g.fillStyle(0x000000, 0.25).fillTriangle(x - s + 1, 1, x - s + 1, s + 1, x + 1, s + 1);
    g.fillStyle(hot ? PAL.paperLight : PAL.paperShadow, 1).fillTriangle(
      x - s - lift,
      -lift,
      x - s - lift,
      s,
      x,
      s,
    );
    g.lineStyle(1, PAL.paperDark, 1).lineBetween(x - s - lift, -lift, x, s);
    this.corner.setPosition(this.vw - TAB, 0);
  }

  /** The paper that would be grabbed: a subtle lift. */
  setHover(on: boolean): void {
    if (on === this.hovered) return;
    this.hovered = on;
    this.redrawOutline();
    this.shadow.setPosition(on ? 3 : 2, on ? 3 : 2).setAlpha(on ? 0.32 : 0.25);
  }

  /** Keyboard / gamepad focus. */
  setFocus(on: boolean): void {
    this.focused = on;
    this.redrawOutline();
  }

  private redrawOutline(): void {
    const g = this.hoverG;
    g.clear();
    if (this.focused) g.lineStyle(1.5, PAL.highlight, 1).strokeRect(-1.5, -1.5, this.vw + 3, this.vh + 3);
    else if (this.hovered)
      g.lineStyle(1, PAL.highlight, 0.45).strokeRect(-0.5, -0.5, this.vw + 1, this.vh + 1);
  }

  fold(on: boolean, animate = true): void {
    if (on === this.folded) return;
    this.folded = on;
    const hit = this.input?.hitArea as Phaser.Geom.Rectangle | undefined;
    hit?.setTo(0, 0, this.vw, this.vh);
    this.setSize(this.vw, this.vh);
    this.shadow.setSize(this.vw, this.vh);
    this.drawTab(false);
    this.redrawOutline();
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
    // The most specific zone wins: a form's revision box sits inside the wide Name line, and a seal
    // or photograph inside the paper; the smallest zone under the pen is the one meant.
    let best: { field: string; area: number } | null = null;
    for (let i = this.fieldZones.length - 1; i >= 0; i--) {
      const z = this.fieldZones[i]!;
      if (!Phaser.Geom.Rectangle.Contains(z.rect, lx, ly)) continue;
      const area = z.rect.width * z.rect.height;
      if (!best || area < best.area) best = { field: z.field, area };
    }
    return best?.field ?? null;
  }

  /** Fields that can't be circled at their own centre (another zone wins there). Empty when all can. */
  zoneAudit(): string[] {
    if (this.folded) return [];
    return this.fieldZones
      .filter((z) => this.fieldAt(z.rect.centerX, z.rect.centerY) !== z.field)
      .map((z) => `${this.doc.type}.${z.field}→${this.fieldAt(z.rect.centerX, z.rect.centerY)}`);
  }

  /** Centre of a field in the paper's own coordinates (the folded slip's centre when folded). */
  fieldCenterLocal(field: string): { x: number; y: number } | null {
    const z = this.fieldZones.find((f) => f.field === field);
    if (!z) return null;
    if (this.folded) return { x: FOLD_W / 2, y: FOLD_H / 2 };
    return { x: z.rect.centerX, y: z.rect.centerY };
  }

  /**
   * Where a thread's pin goes into an entry: in the margin at its left, level with its label, so the pin and
   * the thread leave the words being compared readable (Round 14: they sat on the middle of the value).
   */
  fieldPinLocal(field: string): { x: number; y: number } | null {
    const z = this.fieldZones.find((f) => f.field === field);
    if (!z) return null;
    if (this.folded) return { x: FOLD_W / 2, y: FOLD_H / 2 };
    return { x: Math.max(3, z.rect.x - 3), y: z.rect.y + Math.min(5, z.rect.height / 2) };
  }

  fieldSize(field: string): { w: number; h: number } | null {
    const z = this.fieldZones.find((f) => f.field === field);
    return z
      ? { w: this.folded ? FOLD_W - 4 : z.rect.width, h: this.folded ? FOLD_H - 4 : z.rect.height }
      : null;
  }

  /** Keyboard/gamepad focus is on this paper. */
  get focusOn(): boolean {
    return this.focused;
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
      const r = z.rect;
      const state = this.stateOf(z.field);
      if (state === 'pending') {
        const c = patterns ? PAL.cbA : PAL.highlight;
        g.fillStyle(c, 0.3).fillRect(r.x, r.y, r.width, r.height);
        g.lineStyle(1, c, 1).strokeRect(r.x + 0.5, r.y + 0.5, r.width - 1, r.height - 1);
        if (patterns)
          for (let x = r.x; x < r.x + r.width; x += 4)
            g.lineStyle(1, c, 0.6).lineBetween(x, r.y + r.height, x + 3, r.y);
      } else if (state === 'flagged') {
        const c = patterns ? PAL.cbB : PAL.bad;
        g.fillStyle(c, 0.16).fillRect(r.x, r.y, r.width, r.height);
        g.lineStyle(1.5, c, 1).strokeRect(r.x + 0.5, r.y + 0.5, r.width - 1, r.height - 1);
        if (patterns)
          for (let x = r.x; x < r.x + r.width; x += 5)
            g.lineStyle(1, c, 0.5).lineBetween(x, r.y, x + 4, r.y + r.height);
      } else if (state === 'match') {
        g.lineStyle(1.5, PAL.good, 1).strokeRect(r.x + 0.5, r.y + 0.5, r.width - 1, r.height - 1);
      } else if (hover === z.field) {
        g.fillStyle(PAL.highlight, 0.14).fillRect(r.x, r.y, r.width, r.height);
        g.lineStyle(1, PAL.highlight, 0.9).strokeRect(r.x + 0.5, r.y + 0.5, r.width - 1, r.height - 1);
      } else if (this.crossRefMode) {
        g.lineStyle(1, PAL.inkFaded, 0.22).strokeRect(r.x + 0.5, r.y + 0.5, r.width - 1, r.height - 1);
      }
    }
  }

  /** A thread has just been tied here: the entry flashes (red for a mismatch, green for a match). */
  pulse(field: string, color: number): void {
    const z = this.fieldZones.find((f) => f.field === field);
    if (!z || this.folded) return;
    const g = this.bs.add.graphics();
    const r = z.rect;
    g.fillStyle(color, 0.22).fillRect(r.x, r.y, r.width, r.height);
    g.lineStyle(1.5, color, 1).strokeRect(r.x + 0.5, r.y + 0.5, r.width - 1, r.height - 1);
    this.addBody(g);
    this.bs.tweens.add({
      targets: g,
      alpha: 0,
      delay: 350,
      duration: services.settings.reducedMotion ? 1 : 650,
      onComplete: () => g.destroy(),
    });
  }

  /** Where a photograph was torn out (Round 18): the pale square it left, smears of glue, a corner still stuck. */
  private tornOut(ph: { x: number; y: number; w: number; h: number }): Phaser.GameObjects.Graphics {
    const g = this.bs.add.graphics();
    g.fillStyle(0xf6efdc, 1).fillRect(ph.x + 4, ph.y + 4, ph.w - 8, ph.h - 8);
    g.lineStyle(1, 0xc8b890, 0.7).strokeRect(ph.x + 4.5, ph.y + 4.5, ph.w - 9, ph.h - 9);
    // glue, gone yellow
    for (const [gx, gy, gw] of [
      [8, 9, 14],
      [18, 24, 10],
      [10, 38, 16],
      [24, 44, 8],
    ] as const)
      g.fillStyle(0xd8c070, 0.45).fillRect(ph.x + gx, ph.y + gy, gw, 2);
    // a torn corner of the photograph left behind, grey on the white
    g.fillStyle(0x6a6a66, 1).fillTriangle(
      ph.x + ph.w - 4,
      ph.y + 4,
      ph.x + ph.w - 4,
      ph.y + 13,
      ph.x + ph.w - 12,
      ph.y + 4,
    );
    g.lineStyle(1, 0xf6efdc, 1).lineBetween(ph.x + ph.w - 12, ph.y + 4, ph.x + ph.w - 4, ph.y + 13);
    return g;
  }

  /** The dry stamp's embossed ring across the photograph's lower right corner; `broken`: its photograph quarter shifted. */
  private dryStamp(
    ph: { x: number; y: number; w: number; h: number },
    broken: boolean,
  ): Phaser.GameObjects.Graphics {
    const g = this.bs.add.graphics();
    const cx = ph.x + ph.w - 4,
      cy = ph.y + ph.h - 6;
    const D = Phaser.Math.DegToRad;
    const ring = (dx: number, dy: number, a0: number, a1: number) => {
      for (const [r, col, off] of [
        [7, 0xffffff, -0.5],
        [7, 0x7a6a50, 0.5],
        [5, 0xffffff, -0.5],
        [5, 0x7a6a50, 0.5],
      ] as const) {
        g.lineStyle(1, col, col === 0xffffff ? 0.55 : 0.5);
        g.beginPath();
        g.arc(cx + dx + off, cy + dy + off, r, D(a0), D(a1), false);
        g.strokePath();
      }
    };
    // The page's three quarters, then the photograph's (up and to the left of the corner).
    ring(0, 0, -90, 180);
    ring(broken ? 2.5 : 0, broken ? -2 : 0, 180, 270);
    return g;
  }

  // ------------------------------------------------------------------ Round 17: what the instruments see (D-088)

  /** The line of microprint along a permit's band, as the loupe reads it (null: not a permit). */
  microprint(): string | null {
    // Round 18: on a booklet the loupe reads the dry stamp across the photograph.
    if (this.doc.type === 'id_booklet' && (this.doc.photo || this.doc.photoState))
      return this.doc.photoState === 'resealed'
        ? 'DRY STAMP: THE RING DOES NOT MEET'
        : this.doc.photoState === 'missing'
          ? 'DRY STAMP: NO PHOTOGRAPH UNDER IT'
          : 'DRY STAMP: THE RING RUNS ON UNBROKEN';
    return this.docType?.tint ? this.microWords() : null;
  }

  private microWords(): string {
    if (this.doc.forgery?.kind !== 'microprint') return 'HALL OF RECORDS · ANSELBURY · HALL OF RECORDS';
    const forged = [
      '· · · · · · · · · · · · · · · · · · ·',
      'HALL OF RECORS · ANSELBURY · HALL OF RECORS',
      'HALL OF RECORDS · ANSELBURG · HALL OF RECORDS',
      'HAIL OF RECORDS · ANSELBURY · HAIL OF RECORDS',
    ];
    return forged[(this.doc.id.length * 7 + this.doc.id.charCodeAt(this.doc.id.length - 1)) % forged.length]!;
  }

  /** A drop of reagent on an entry: blue-black where the ink is the Hall's; a brown bleed where it is not. */
  addStain(field: string, kind: 'hall' | 'bleeds'): void {
    const z = this.fieldZones.find((f) => f.field === field);
    if (!z) return;
    const vt = this.valueTexts.get(field);
    const cx = vt ? Math.min(vt.x + vt.displayWidth + 4, z.rect.right - 4) : z.rect.right - 6,
      cy = z.rect.centerY + 2;
    const g = this.bs.add.graphics();
    this.addBody(g);
    const rnd = cosmeticRng(`${this.doc.id}:${field}:stain`);
    const blobs = Array.from({ length: kind === 'bleeds' ? 7 : 3 }, () => ({
      dx: (rnd() - 0.5) * 6,
      dy: (rnd() - 0.5) * 4,
      r: 0.6 + rnd(),
    }));
    const st = { k: services.settings.reducedMotion ? 1 : 0 };
    const draw = () => {
      g.clear();
      if (kind === 'hall') {
        g.fillStyle(0x1a2238, 0.75).fillCircle(cx, cy, 1.8 * st.k + 0.4);
        g.lineStyle(0.75, 0x2a3a6a, 0.5 * st.k).strokeCircle(cx, cy, 2.8 * st.k);
      } else {
        for (const b of blobs)
          g.fillStyle(0x8a5a2a, 0.45).fillCircle(
            cx + b.dx * st.k,
            cy + b.dy * st.k,
            (b.r + 1.4) * st.k + 0.3,
          );
        g.fillStyle(0x6a3a1a, 0.6).fillCircle(cx, cy, 2.2 * st.k + 0.4);
        // the bleed runs along the entry, under the letters
        if (vt)
          g.fillStyle(0x8a5a2a, 0.18 * st.k).fillRect(
            vt.x - 1,
            vt.y + vt.displayHeight * 0.4,
            (vt.displayWidth + 2) * st.k,
            vt.displayHeight * 0.5,
          );
      }
    };
    draw();
    if (st.k < 1)
      this.bs.tweens.add({
        targets: st,
        k: 1,
        duration: kind === 'bleeds' ? 900 : 300,
        ease: 'Sine.easeOut',
        onUpdate: draw,
        onComplete: draw,
      });
  }

  // ------------------------------------------------------------------ the pen's circle (Round 17, D-085)

  private circleG: Phaser.GameObjects.Graphics | null = null;
  private previewG: Phaser.GameObjects.Graphics | null = null;
  private circleTween: Phaser.Tweens.Tween | null = null;
  private circled: string | null = null;

  /** The entry circled in red pencil on this paper, if any. */
  circledField(): string | null {
    return this.circled;
  }

  /**
   * Circle an entry in red pencil (or take the circle off): drawn on the paper itself, so it turns and moves with
   * it and lies under any paper on top; traced by hand, a little past where it began, then gone over once more.
   */
  setCircle(field: string | null, animate = true): void {
    if (field === this.circled && (field === null || this.circleG)) return;
    this.circleTween?.stop();
    this.circleTween = null;
    this.circleG?.destroy();
    this.circleG = null;
    this.circled = field;
    if (!field) return;
    const z = this.fieldZones.find((f) => f.field === field);
    if (!z) return;
    const g = this.bs.add.graphics();
    this.addBody(g);
    this.circleG = g;
    const rnd = cosmeticRng(`${this.doc.id}:${field}:circle`);
    const shape = {
      cx: z.rect.centerX,
      cy: z.rect.centerY,
      rx: z.rect.width / 2 + 5,
      ry: z.rect.height / 2 + 4,
      a0: -2.5 - rnd() * 0.4,
      phase: rnd() * 6,
    };
    const pen = { k: animate && !services.settings.reducedMotion ? 0 : 1 };
    const draw = () => {
      g.clear();
      const k1 = Math.min(1, pen.k * 1.4),
        k2 = Math.max(0, (pen.k - 0.55) / 0.45);
      traceEllipse(g, shape, k1, 1.4, 0.9, 0);
      if (k2 > 0)
        traceEllipse(
          g,
          {
            ...shape,
            cx: shape.cx + 0.8,
            cy: shape.cy - 0.6,
            rx: shape.rx + 1.5,
            ry: shape.ry - 1,
            a0: shape.a0 + 0.35,
          },
          k2,
          1,
          0.5,
          1,
        );
    };
    draw();
    if (pen.k < 1)
      this.circleTween = this.bs.tweens.add({
        targets: pen,
        k: 1,
        duration: 320,
        ease: 'Sine.easeInOut',
        onUpdate: draw,
        onComplete: draw,
      });
  }

  /** Where the circle would go, pencilled faintly with a hand's slight tremor (the pen hovering over an entry). */
  previewCircle(field: string | null, now = 0): void {
    if (!field || field === this.circled || this.folded) {
      this.previewG?.destroy();
      this.previewG = null;
      return;
    }
    const z = this.fieldZones.find((f) => f.field === field);
    if (!z) return;
    if (!this.previewG) {
      this.previewG = this.bs.add.graphics();
      this.addBody(this.previewG);
    }
    const g = this.previewG;
    g.clear();
    const wob = services.settings.reducedMotion ? 0 : Math.sin(now / 160) * 0.7;
    traceEllipse(
      g,
      {
        cx: z.rect.centerX,
        cy: z.rect.centerY,
        rx: z.rect.width / 2 + 5 + wob,
        ry: z.rect.height / 2 + 4 - wob,
        a0: -2.6,
        phase: 0,
      },
      1,
      1,
      0.4,
      0,
    );
  }

  /**
   * The correction goes through: the clerk's red pencil strikes out the wrong entry and writes the true
   * value above it (a fault with no value — a seal, a face, a missing paper — is crossed out). Animated.
   */
  strike(field: string, value: string | null): void {
    const z = this.fieldZones.find((f) => f.field === field);
    if (!z || this.folded) return;
    const bs = this.bs;
    const red = 0xb0342a;
    const quick = services.settings.reducedMotion;
    const r = z.rect;
    const vt = this.valueTexts.get(field);
    const g = bs.add.graphics();
    this.addBody(g);
    const pen = { k: 0 };
    let draw: () => void;
    if (vt && vt.text.trim()) {
      // One quick stroke through the words, slightly rising, slightly long.
      const x0 = vt.x - 2,
        x1 = vt.x + vt.displayWidth + 2,
        y0 = vt.y + vt.displayHeight * 0.58,
        y1 = vt.y + vt.displayHeight * 0.48;
      draw = () => {
        g.clear();
        g.lineStyle(1.25, red, 0.9).lineBetween(x0, y0, x0 + (x1 - x0) * pen.k, y0 + (y1 - y0) * pen.k);
      };
    } else {
      // A cross through the seal, the photograph, the header of a paper that shouldn't be.
      const pad = 2;
      draw = () => {
        g.clear();
        const k1 = Math.min(1, pen.k * 2),
          k2 = Math.max(0, pen.k * 2 - 1);
        g.lineStyle(1.25, red, 0.85).lineBetween(
          r.x + pad,
          r.y + pad,
          r.x + pad + (r.width - 2 * pad) * k1,
          r.y + pad + (r.height - 2 * pad) * k1,
        );
        if (k2 > 0)
          g.lineBetween(
            r.right - pad,
            r.y + pad,
            r.right - pad - (r.width - 2 * pad) * k2,
            r.y + pad + (r.height - 2 * pad) * k2,
          );
      };
    }
    bs.tweens.add({
      targets: pen,
      k: 1,
      duration: quick ? 1 : 180,
      ease: 'Quad.easeOut',
      onUpdate: draw,
      onComplete: draw,
    });
    if (!value) return;
    // The true value, pencilled small above the entry (inside the paper).
    const t = bs.txt(0, 0, value, { face: 'hand', size: 6.5, color: red, bold: true });
    const w = Math.min(t.width, this.dw - 8);
    if (t.width > w) t.setScale(w / t.width);
    const tx = Phaser.Math.Clamp((vt?.x ?? r.x) + 4, 4, this.dw - 4 - w);
    const ty = Math.max(2, r.y - t.displayHeight * 0.55);
    t.setPosition(tx, ty).setRotation(-0.03).setAlpha(0);
    this.addBody(t);
    bs.tweens.add({ targets: t, alpha: 1, delay: quick ? 0 : 150, duration: quick ? 1 : 220 });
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

  /** The imprint itself, built off-screen so it can be drawn into the paper's ink texture. */
  private imprint(s: StampMark): Phaser.GameObjects.Container {
    const bs = this.bs;
    const act = s.action && s.action !== 'TRAY' ? ACTION_INK[s.action] : null;
    const color = act?.color ?? STAMP_COLORS[s.stamp];
    const word = act?.word ?? STAMP_WORDS[s.stamp];
    const ink = s.ink ?? 0.9;
    const pressure = s.pressure ?? 1;
    const rnd = cosmeticRng(`${s.seed ?? s.x * 31 + s.y}`);
    const z = this.zoom;
    const c = bs.make.container({ x: 0, y: 0 }, false).setName('imprint');
    const style = buildStyle(
      { face: 'stamp', size: (s.action === 'HERON' ? 7 : 8) * z, color, bold: true, fixedFace: true },
      services.settings,
    );
    const t = bs.make.text({ x: 0, y: 0, text: word, style }, false).setOrigin(0.5);
    const w = Math.max(56 * z, t.width + 12 * z),
      h = 18 * z;
    const g = bs.make.graphics({}, false);
    g.lineStyle(2 * z, color, 0.92).strokeRect(-w / 2, -h / 2, w, h);
    g.lineStyle(1 * z, color, 0.5).strokeRect(-w / 2 + 2 * z, -h / 2 + 2 * z, w - 4 * z, h - 4 * z);
    c.add([g, t]);
    // A heavy press bleeds a little: a soft halo of ink round the frame.
    if (pressure > 1) {
      const halo = bs.make.graphics({}, false);
      halo.lineStyle(4 * z, color, 0.12 * (pressure - 0.9) * 4).strokeRect(-w / 2, -h / 2, w, h);
      c.add(halo);
    }
    if (s.action === 'HERON' || s.stamp === 'HERON')
      c.add(bs.make.image({ x: -w / 2 - 12 * z, y: 0, key: 'fx.heron_emblem', scale: 0.4 * z }, false));
    // Gaps in the ink, heavier on the side the stamp rocked off.
    const gaps = bs.make.graphics({}, false);
    const side = rnd() < 0.5 ? -1 : 1;
    const n = Math.floor((1.25 - ink * Math.min(1.1, pressure)) * 80);
    for (let i = 0; i < n; i++) {
      const bias = rnd() < 0.6 ? side : rnd() < 0.5 ? -1 : 1;
      gaps
        .fillStyle(PAL.paperLight, 0.5 + rnd() * 0.5)
        .fillRect(
          (bias * (0.2 + rnd() * 0.8) * w) / 2,
          (rnd() - 0.5) * h,
          (1 + Math.floor(rnd() * 2)) * z,
          z,
        );
    }
    c.add(gaps);
    c.add(
      bs.make
        .image({ x: 0, y: 0, key: 'fx.ink_wear' }, false)
        .setDisplaySize(w + 4 * z, h + 4 * z)
        .setAlpha(0.45),
    );
    c.setRotation(s.rot);
    return c;
  }

  /**
   * Draw a stamp impression exactly where it landed, clipped to the paper. Animated, the ink spreads
   * outward over a fifth of a second before it dries.
   */
  drawStamp(s: StampMark, animate = true): void {
    const z = this.zoom;
    const c = this.imprint(s);
    const ink = s.ink ?? 0.9;
    const final = Math.min(1, 0.62 + ink * 0.33 * (s.pressure ?? 1));
    const commit = () => {
      c.setScale(1).setAlpha(final);
      this.ink.draw(c, s.x * z, s.y * z);
      this.wet.clear();
      c.destroy();
    };
    if (!animate || services.settings.reducedMotion) {
      commit();
      return;
    }
    const st = { k: 0 };
    this.bs.tweens.add({
      targets: st,
      k: 1,
      duration: 200,
      ease: 'Quad.easeOut',
      onUpdate: () => {
        this.wet.clear();
        c.setScale(0.9 + 0.1 * st.k).setAlpha(Math.min(1, final + 0.2) * (0.5 + 0.5 * st.k));
        this.wet.draw(c, s.x * z, s.y * z);
      },
      onComplete: commit,
    });
  }

  /** Test hook: how much ink is on the paper at a local point (0 = none, 1 = solid). */
  inkAlpha(lx: number, ly: number): Promise<number> {
    const z = this.zoom;
    return new Promise((res) => {
      this.ink.snapshotPixel(Math.round(lx * z), Math.round(ly * z), (c) =>
        res((c as Phaser.Display.Color).alpha / 255),
      );
    });
  }

  /** Under a heavy stamp the paper dips and compresses, then settles. */
  dip(): void {
    if (services.settings.reducedMotion) return;
    const p = this.paper;
    this.bs.tweens.add({
      targets: p,
      scaleX: 0.992,
      scaleY: 0.985,
      x: this.dw * 0.004,
      y: this.dh * 0.008,
      duration: 60,
      yoyo: true,
      ease: 'Quad.easeOut',
      onComplete: () => p.setScale(1).setPosition(0, 0),
    });
  }

  /** Knocked by a stamp coming down nearby. */
  jostle(strength = 1): void {
    if (services.settings.reducedMotion) return;
    const x = this.x,
      y = this.y,
      r = this.rotation;
    const dx = (Math.random() - 0.5) * 3 * strength,
      dy = (Math.random() - 0.5) * 2 * strength;
    this.bs.tweens.add({
      targets: this,
      x: x + dx,
      y: y + dy,
      rotation: r + (Math.random() - 0.5) * 0.02 * strength,
      duration: 70,
      yoyo: true,
      ease: 'Quad.easeOut',
      onComplete: () => this.setPosition(x, y).setRotation(r),
    });
  }

  /** The paper jumps a little under the stamp. */
  jolt(): void {
    const y = this.y;
    this.bs.tweens.add({
      targets: this,
      y: y + 1.5,
      duration: 45,
      yoyo: true,
      ease: 'Quad.easeOut',
      onComplete: () => this.setY(y),
    });
  }

  /** Lift effect while dragging. */
  setLifted(on: boolean): void {
    this.shadow.setPosition(on ? 4 : 2, on ? 5 : 2).setAlpha(on ? 0.35 : 0.25);
  }

  colorFor(): string {
    return hex(PAL.ink);
  }
}
