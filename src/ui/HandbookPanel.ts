/**
 * The Clerk's Handbook (docs/DESK_REDESIGN.md §12): today's rules as short facts in five tabbed chapters
 * — Anselbury (the map and the Ledger prefixes), Restrictions, Papers, Exceptions, Duties. Every fact has
 * a CROSS-REFERENCE button: press it and the page is one end of a thread; the next entry clicked on the
 * papers is the other (or, if an entry is already in hand, the thread is tied at once).
 */
import Phaser from 'phaser';
import type { BaseScene } from '../scenes/BaseScene';
import type { District, Rule } from '../content/schemas';
import { PAL, mix } from './palette';

const COLOUR_WORD: Record<string, string> = { permit_residence: 'green', permit_work: 'ochre', permit_visit: 'rose', permit_provision: 'blue', permit_property: 'brown', permit_dog: 'olive' };
const EMBLEM_WORD: Record<string, string> = { house: 'a house', hammer: 'a hammer', door: 'a door', loaf: 'a loaf', paw: 'a paw', duck: 'a duck' };
import { PERMIT_DOC } from '../sim/cases/permits';
import { services } from '../app/services';

export { CHAPTERS, chapterOf, type Chapter } from '../sim/rules/chapters';
import { CHAPTERS, chapterOf, lawRole, type Chapter } from '../sim/rules/chapters';
import { drawEmblem, EMBLEM_OF } from './forgery';

// The open book, in screen coordinates.
const BOOK = { x: 92, y: 42, w: 456, h: 292 };
const LEFT = { x: 104, y: 56, w: 206, h: 252 };
const RIGHT = { x: 330, y: 56, w: 206, h: 252 };

/** The chapter the book last showed (it falls open where it was left). */
let lastChapter: Chapter = 'Laws';

export interface HandbookOpts {
  /** Papers are on the desk and the thread is in hand: the CROSS-REFERENCE buttons work. */
  canCrossRef: boolean;
  /** The entry already picked up, if any ("Identity Booklet: District"). */
  holding: string | null;
  onCrossRef: (ruleId: string) => void;
  onClose: () => void;
}

export class HandbookPanel {
  readonly container: Phaser.GameObjects.Container;
  private chapter: Chapter;
  private page = 0;
  private layer: Phaser.GameObjects.Container;
  private tabs: Phaser.GameObjects.Container;
  private closed = false;
  /** Where each fact's CROSS-REFERENCE button is on the open pages (for tests). */
  private buttons = new Map<string, { x: number; y: number }>();

  constructor(
    private scene: BaseScene,
    private rules: Rule[],
    private day: number,
    private opts: HandbookOpts,
  ) {
    const s = scene;
    const c = s.add.container(0, 0).setDepth(3000);
    const shade = s.add.rectangle(0, 0, 640, 360, 0x000000, 0.5).setOrigin(0, 0).setInteractive();
    shade.on('pointerup', () => this.close());
    c.add(shade);
    c.add(this.drawBook());
    this.tabs = s.add.container(0, 0);
    this.layer = s.add.container(0, 0);
    c.add([this.tabs, this.layer]);
    const close = s.button(BOOK.x + BOOK.w - 18, BOOK.y + 4, '✕', () => this.close(), { w: 14, h: 13, size: 7, bg: PAL.paperLight, border: PAL.ink });
    c.add(close.container);
    if (opts.holding || !opts.canCrossRef) {
      const msg = opts.holding ? `In hand: ${opts.holding}. CROSS-REFERENCE it with the page that governs it.` : 'Cross-reference when there are papers on the desk.';
      const hint = s.txt(320, 18, msg, { size: 6.5, color: opts.holding ? PAL.highlight : PAL.paperLight, align: 'center', wrap: 440 }).setOrigin(0.5);
      c.add(s.add.rectangle(320, 18, hint.width + 14, hint.height + 4, 0x000000, 0.75));
      c.add(hint);
    }
    this.container = c;
    // Open at a page added today, else where it was left.
    const fresh = rules.find((r) => r.from === day && day > 1);
    this.chapter = fresh ? chapterOf(fresh) : lastChapter;
    this.render();
    services.audio.sfx('sfx.page_turn', { volume: 0.6 });
  }

  /** The book itself: a green cloth binding, two cream pages, a ribbon. */
  private drawBook(): Phaser.GameObjects.Graphics {
    const g = this.scene.add.graphics();
    const { x, y, w, h } = BOOK;
    g.fillStyle(0x000000, 0.35).fillRect(x + 4, y + 5, w, h);
    g.fillStyle(0x2f4a3a, 1).fillRect(x, y, w, h);
    g.lineStyle(1, 0x1e3026, 1).strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    g.lineStyle(1, PAL.brass, 0.6).strokeRect(x + 3.5, y + 3.5, w - 7, h - 7);
    for (const p of [LEFT, RIGHT]) {
      g.fillStyle(0xd9cfb4, 1).fillRect(p.x - 4, p.y - 6, p.w + 8, p.h + 14);
      g.fillStyle(0xf0e8d2, 1).fillRect(p.x - 6, p.y - 8, p.w + 8, p.h + 14);
    }
    // the gutter's shadow and the stitching
    g.fillStyle(0x000000, 0.18).fillRect(312, LEFT.y - 8, 16, LEFT.h + 14);
    g.fillStyle(0x000000, 0.12).fillRect(316, LEFT.y - 8, 8, LEFT.h + 14);
    for (let yy = LEFT.y; yy < LEFT.y + LEFT.h; yy += 12) g.fillStyle(0x9a8a6c, 1).fillRect(319, yy, 2, 5);
    // a red ribbon down the right page
    g.fillStyle(PAL.stampRed, 1).fillRect(470, BOOK.y + BOOK.h - 10, 5, 16);
    g.fillTriangle(470, BOOK.y + BOOK.h + 6, 475, BOOK.y + BOOK.h + 6, 472.5, BOOK.y + BOOK.h + 2);
    return g;
  }

  private rulesIn(ch: Chapter): Rule[] {
    // Today's pages first, then sanctions (the restrictions most often missed), then in the order issued.
    // The permits' own pages together (the everyday business), in the order they come to the window.
    // The Lawbook in its own order: Law 1's heading, its clauses, then Law 2…
    if (ch === 'Laws') return this.rules.filter((r) => chapterOf(r) === ch).sort((a, b) => (a.law ?? 9) - (b.law ?? 9) || Number(b.id.startsWith('law.')) - Number(a.id.startsWith('law.')) || a.from - b.from || a.id.localeCompare(b.id));
    const rank = (r: Rule) => (r.from === this.day && this.day > 1 ? 0 : r.bar ? 1 : r.permit ? 2 : 3);
    return this.rules.filter((r) => chapterOf(r) === ch).sort((a, b) => rank(a) - rank(b) || a.from - b.from || a.id.localeCompare(b.id));
  }

  private renderTabs(): void {
    const s = this.scene;
    this.tabs.removeAll(true);
    const tw = 86;
    CHAPTERS.forEach((ch, i) => {
      const x = BOOK.x + 8 + i * (tw + 2),
        y = BOOK.y - 14;
      const on = ch === this.chapter;
      const fresh = this.rulesIn(ch).some((r) => r.from === this.day && this.day > 1);
      const g = s.add.graphics();
      g.fillStyle(on ? 0xf0e8d2 : [0x7a5a42, 0x6b4a3a, 0x5c4130, 0x4a5a48, 0x3b4a6b][i]!, 1).fillRoundedRect(x, y, tw, 18, { tl: 3, tr: 3, bl: 0, br: 0 });
      if (!on) g.fillStyle(0x000000, 0.2).fillRect(x, y + 14, tw, 4);
      const t = s.txt(x + tw / 2, y + 7, ch.toUpperCase(), { face: 'label', size: 5.5, color: on ? PAL.stampRed : PAL.paperLight, align: 'center' }).setOrigin(0.5);
      const z = s.add.zone(x, y, tw, 16).setOrigin(0, 0).setInteractive({ useHandCursor: true });
      z.on('pointerup', () => {
        if (this.chapter === ch) return;
        this.chapter = ch;
        lastChapter = ch;
        this.page = 0;
        services.audio.sfx('sfx.page_turn', { volume: 0.5, rate: 1.1 });
        this.render();
      });
      this.tabs.add([g, t, z]);
      if (fresh) this.tabs.add(s.add.circle(x + tw - 7, y + 6, 2.5, PAL.stampRed));
    });
  }

  private render(): void {
    this.renderTabs();
    this.layer.removeAll(true);
    this.buttons.clear();
    if (this.chapter === 'Map') return this.renderAnselbury();
    if (this.chapter === 'Laws') return this.renderLawbook();
    // Facts flow down the left page, then the right; further pages behind ‹ ›.
    const rules = this.rulesIn(this.chapter);
    const sides: Rule[][] = [];
    let side: Rule[] = [];
    let used = 0;
    for (const r of rules) {
      const h = this.measure(r, LEFT.w);
      if (side.length && used + h > LEFT.h) {
        sides.push(side);
        side = [];
        used = 0;
      }
      side.push(r);
      used += h + 6;
    }
    if (side.length) sides.push(side);
    const spreads = Math.max(1, Math.ceil(sides.length / 2));
    this.page = Math.min(this.page, spreads - 1);
    [LEFT, RIGHT].forEach((p, k) => {
      let y = p.y;
      for (const r of sides[this.page * 2 + k] ?? []) y += this.renderFact(r, p.x, y, p.w) + 6;
    });
    if (!rules.length) this.layer.add(this.scene.txt(LEFT.x, LEFT.y, 'Nothing in force.', { face: 'type', size: 7, color: PAL.inkFaded }));
    if (spreads > 1) this.pager(spreads);
  }

  private pager(spreads: number): void {
    const s = this.scene;
    const y = BOOK.y + BOOK.h - 16;
    const prev = s.button(LEFT.x, y, '‹', () => this.turn(-1, spreads), { w: 18, h: 12, size: 8, bg: PAL.paper, bgHover: PAL.paperLight, border: PAL.inkSoft, disabled: this.page === 0 });
    const next = s.button(RIGHT.x + RIGHT.w - 18, y, '›', () => this.turn(1, spreads), { w: 18, h: 12, size: 8, bg: PAL.paper, bgHover: PAL.paperLight, border: PAL.inkSoft, disabled: this.page >= spreads - 1 });
    const n = s.txt(320, y + 2, `${this.page + 1} / ${spreads}`, { face: 'type', size: 6, color: PAL.paperLight, align: 'center' }).setOrigin(0.5, 0);
    this.layer.add([prev.container, next.container, n]);
  }

  private turn(d: number, spreads: number): void {
    this.page = Phaser.Math.Clamp(this.page + d, 0, spreads - 1);
    services.audio.sfx('sfx.page_turn', { volume: 0.5, rate: 1.1 });
    this.render();
  }

  private text(r: Rule): string {
    const t = r.text.trim();
    return services.session ? services.session.text(t) : t;
  }

  private measure(r: Rule, w: number): number {
    const objs = this.factTexts(r, 0, 0, w);
    const h = objs.reduce((m, o) => Math.max(m, o.y + o.height), 0) + 20 + this.specimenH(r);
    for (const o of objs) o.destroy();
    return h;
  }

  /** The title, the fact in one line, and the fine print. */
  private factTexts(r: Rule, x: number, y: number, w: number, body = true): Phaser.GameObjects.Text[] {
    const s = this.scene;
    const isNew = r.from === this.day && this.day > 1;
    // A law's own heading (Round 16) stands out from its clauses: red, and a size larger.
    const isLaw = r.id.startsWith('law.');
    const title = s.txt(x, y, r.title.toUpperCase(), { face: 'label', size: isLaw ? 6.5 : 5.5, color: isNew || isLaw ? PAL.stampRed : PAL.inkBlue, wrap: r.permit ? w - 26 : w });
    const out = [title];
    let yy = y + title.height + 2;
    if (r.short) {
      const short = s.txt(x, yy, r.short, { face: 'ui', size: 7, color: PAL.ink, wrap: w, lineSpacing: 1 });
      out.push(short);
      yy += short.height + 2;
    }
    if (body) {
      const t = s.txt(x, yy, this.text(r), { face: 'type', size: 5.8, color: r.short ? PAL.inkSoft : PAL.ink, wrap: w, lineSpacing: 1 });
      if (r.steer) t.setFontStyle('italic');
      out.push(t);
    }
    return out;
  }

  /** One fact on the page, with its CROSS-REFERENCE button. Returns its height. */
  private renderFact(r: Rule, x: number, y: number, w: number, body = true, extraH = 0): number {
    const s = this.scene;
    const texts = this.factTexts(r, x + 4, y + 3, w - 8, body);
    const textBottom = texts.reduce((m, o) => Math.max(m, o.y + o.height), y) + extraH + this.specimenH(r);
    // A lore page is read, not cross-referenced: no button, so no room kept for one.
    const h = textBottom - y + (r.lore ? (r.memo ? 16 : 6) : 19);
    const bg = s.add.graphics();
    bg.fillStyle(0xffffff, 0.35).fillRect(x, y, w, h);
    bg.lineStyle(1, PAL.paperShadow, 1).strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    if (r.from === this.day && this.day > 1) bg.fillStyle(PAL.stampRed, 1).fillRect(x - 4, y + 2, 2, h - 4);
    // A permit's page carries a swatch of its card: the colour, the band, a ruled foot.
    const tint = r.permit ? services.content.docTypeById.get(PERMIT_DOC[r.permit])?.tint : undefined;
    if (tint) {
      const c = parseInt(tint.slice(1), 16);
      const sx = x + w - 26,
        sy = y + 3;
      bg.fillStyle(0x000000, 0.25).fillRect(sx + 1, sy + 1, 22, 15);
      bg.fillStyle(mix(PAL.cream, c, 0.25), 1).fillRect(sx, sy, 22, 15);
      bg.fillStyle(mix(c, PAL.cream, 0.4), 1).fillRect(sx, sy, 22, 4);
      bg.fillStyle(c, 1).fillRect(sx, sy, 2, 15).fillRect(sx, sy + 4, 22, 1);
      bg.lineStyle(1, mix(c, PAL.black, 0.3), 1).strokeRect(sx + 0.5, sy + 0.5, 21, 14);
      bg.fillStyle(mix(c, PAL.black, 0.2), 0.6).fillRect(sx + 4, sy + 7, 12, 1).fillRect(sx + 4, sy + 10, 9, 1);
    }
    this.layer.add(bg);
    this.layer.add(texts);
    if (r.permit) this.drawSpecimen(r, x + 4, textBottom - this.specimenH(r) + 2, w - 8);
    if (r.memo) {
      const m = s.txt(x + 4, y + h - 13, `${r.memo.author} · ${r.memo.date}`, { face: 'label', size: 5, color: PAL.stampRed });
      m.setAlpha(0.85);
      this.layer.add(m);
    }
    if (r.lore) return h;
    const label = this.opts.holding ? '⇄ CROSS-REFERENCE IT' : '⇄ CROSS-REFERENCE';
    const btn = s.button(x + w - 90, y + h - 15, label, () => this.crossRef(r.id), {
      w: 86,
      h: 12,
      size: 5.5,
      face: 'label',
      bg: PAL.stampRed,
      bgHover: 0xb04a40,
      border: 0x6a2a22,
      textColor: PAL.paperLight,
      disabled: !this.opts.canCrossRef,
    });
    this.layer.add(btn.container);
    this.buttons.set(r.id, { x: x + w - 47, y: y + h - 9 });
    return h;
  }

  // ------------------------------------------------------------------ Round 17: the Lawbook on one spread (D-087)

  /**
   * The eight laws, four a page: each its red heading, one plain sentence, the exceptions that are not faults, and
   * a ⇄ button for each clause in force a thread can be tied to. No paging: smaller type if it must, never a page two.
   */
  private renderLawbook(): void {
    const heads = this.rules.filter((r) => lawRole(r) === 'heading').sort((a, b) => (a.law ?? 0) - (b.law ?? 0));
    const sides = [heads.filter((r) => (r.law ?? 0) <= 4), heads.filter((r) => (r.law ?? 0) > 4)];
    for (const k of [1, 0.92, 0.85, 0.8]) {
      this.layer.removeAll(true);
      this.buttons.clear();
      let fits = true;
      [LEFT, RIGHT].forEach((p, i) => {
        let y = p.y;
        for (const law of sides[i] ?? []) y += this.renderLaw(law, p.x, y, p.w, k) + 5 * k;
        if (y - p.y > p.h + 6) fits = false;
      });
      if (fits) return;
    }
  }

  /** One law: heading, sentence, not-a-fault lines, ⇄ buttons. Returns its height. */
  private renderLaw(law: Rule, x: number, y: number, w: number, k: number): number {
    const s = this.scene;
    const n = law.law ?? 0;
    const clauses = this.rules.filter((r) => r.law === n && r !== law);
    const fresh = clauses.some((r) => r.from === this.day && this.day > 1);
    const objs: Phaser.GameObjects.GameObject[] = [];
    const title = s.txt(x + 4, y + 3, law.title.toUpperCase(), { face: 'label', size: 6 * k, color: PAL.stampRed, wrap: w - 8 });
    objs.push(title);
    let yy = title.y + title.height + 1;
    const sentence = s.txt(x + 4, yy, law.short ?? '', { face: 'ui', size: 6.6 * k, color: PAL.ink, wrap: w - 8, lineSpacing: 0 });
    objs.push(sentence);
    yy += sentence.height + 1;
    for (const ex of clauses.filter((r) => lawRole(r) === 'exception')) {
      const said = (ex.short ?? ex.title).replace(/\s*Not a fault\.?\s*(?:[—–-]\s*)?/gi, ' ').trim();
      const t = s.txt(x + 4, yy, `Not a fault: ${said}`, { face: 'type', size: 5.3 * k, color: PAL.inkSoft, wrap: w - 8, lineSpacing: 0, italic: true });
      objs.push(t);
      yy += t.height + 1;
    }
    // ⇄ buttons, flowed in rows; the law's own clauses, and for Laws 3 and 4 the Map's pages.
    const chips = clauses.filter((r) => lawRole(r) === 'chip').sort((a, b) => a.from - b.from || a.id.localeCompare(b.id));
    let cx = x + 4;
    const ch = Math.round(11 * Math.max(k, 0.85));
    if (chips.length) yy += 1;
    for (const r of chips) {
      const label = s.txt(0, 0, `⇄ ${r.chip}`, { face: 'label', size: 5 * k, color: this.opts.canCrossRef ? PAL.paperLight : PAL.inkFaded });
      const cw = Math.ceil(label.width) + 8;
      if (cx + cw > x + w - 2 && cx > x + 4) {
        cx = x + 4;
        yy += ch + 2;
      }
      const isNew = r.from === this.day && this.day > 1;
      const g = s.add.graphics();
      const bg = this.opts.canCrossRef ? (isNew ? 0xb04a40 : PAL.stampRed) : PAL.paperShadow;
      g.fillStyle(bg, 1).fillRoundedRect(cx, yy, cw, ch, 2);
      g.lineStyle(1, this.opts.canCrossRef ? 0x6a2a22 : PAL.inkFaded, 1).strokeRoundedRect(cx + 0.5, yy + 0.5, cw - 1, ch - 1, 2);
      label.setPosition(cx + cw / 2, yy + ch / 2).setOrigin(0.5);
      const z = s.add.zone(cx, yy, cw, ch).setOrigin(0, 0).setInteractive({ useHandCursor: this.opts.canCrossRef });
      z.on('pointerover', () => this.opts.canCrossRef && g.setAlpha(0.8));
      z.on('pointerout', () => g.setAlpha(1));
      z.on('pointerup', () => this.crossRef(r.id));
      objs.push(g, label, z);
      this.buttons.set(r.id, { x: cx + cw / 2, y: yy + ch / 2 });
      cx += cw + 3;
    }
    if (chips.length) yy += ch;
    const h = yy - y + 4;
    const box = s.add.graphics();
    box.fillStyle(0xffffff, 0.35).fillRect(x, y, w, h);
    box.lineStyle(1, PAL.paperShadow, 1).strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    if (fresh) box.fillStyle(PAL.stampRed, 1).fillRect(x - 4, y + 2, 2, h - 4);
    this.layer.add(box);
    this.layer.add(objs);
    return h;
  }

  // ------------------------------------------------------------------ Round 17: each permit's specimen (D-086)

  private specimenH(r: Rule): number {
    return r.permit ? 62 : 0;
  }

  /**
   * The specimen card on a permit's page in Forms: the card as the Hall prints it (its band in its colour, its
   * emblem, its heading, a typed entry, the seal's two rings) and, beside it, the same in words.
   */
  private drawSpecimen(r: Rule, x: number, y: number, w: number): void {
    const s = this.scene;
    const type = services.content.docTypeById.get(PERMIT_DOC[r.permit as keyof typeof PERMIT_DOC]);
    if (!type?.tint) return;
    const tint = parseInt(type.tint.slice(1), 16);
    const cw = 92,
      chh = 58;
    const g = s.add.graphics();
    g.fillStyle(0x000000, 0.25).fillRect(x + 2, y + 2, cw, chh);
    g.fillStyle(mix(PAL.cream, tint, 0.2), 1).fillRect(x, y, cw, chh);
    g.fillStyle(mix(tint, PAL.cream, 0.55), 1).fillRect(x + 2, y + 2, cw - 4, 11);
    g.fillStyle(tint, 1).fillRect(x + 2, y + 13, cw - 4, 1).fillRect(x, y, 2, chh);
    drawEmblem(g, EMBLEM_OF[type.id] ?? 'house', x + 5, y + 3, mix(tint, PAL.black, 0.35), mix(tint, PAL.cream, 0.55), 0.8);
    g.lineStyle(1, PAL.stampRed, 0.7).strokeCircle(x + cw - 12, y + chh - 14, 8);
    g.lineStyle(1, PAL.stampRed, 0.5).strokeCircle(x + cw - 12, y + chh - 14, 5.5);
    g.lineStyle(1, mix(tint, PAL.black, 0.2), 0.6).lineBetween(x + 5, y + chh - 6, x + cw - 24, y + chh - 6);
    this.layer.add(g);
    const head = s.txt(x + cw / 2 + 5, y + 4, (type.header ?? type.title).toUpperCase(), { face: 'label', size: 4.2, color: mix(tint, 0x000000, 0.45), align: 'center' }).setOrigin(0.5, 0);
    if (head.width > cw - 22) head.setScale((cw - 22) / head.width);
    const label = s.txt(x + 5, y + 17, 'NAME', { face: 'label', size: 3.6, color: mix(tint, PAL.ink, 0.6) });
    const entry = s.txt(x + 5, y + 22, 'A. Specimen', { face: 'type', size: 6, color: PAL.ink });
    const seal = s.txt(x + cw - 12, y + chh - 14, 'SEAL', { face: 'label', size: 3.2, color: PAL.stampRed, align: 'center' }).setOrigin(0.5);
    const stamp = s.txt(x + 6, y + chh - 16, 'SPECIMEN', { face: 'label', size: 5, color: PAL.stampRed, bold: true }).setAlpha(0.55).setAngle(-8);
    this.layer.add([head, label, entry, seal, stamp]);
    const words = [`Heading: ${type.header ?? type.title}`, `Band: ${COLOUR_WORD[type.id] ?? 'its colour'}`, `Emblem: ${EMBLEM_WORD[EMBLEM_OF[type.id] ?? 'house']}`, 'Entries typewritten', 'Seal: two red rings, SEAL'];
    const t = s.txt(x + cw + 6, y, words.join('\n'), { face: 'type', size: 5.2, color: PAL.inkSoft, wrap: w - cw - 6, lineSpacing: 1 });
    if (t.height > chh) t.setScale(Math.max(0.8, chh / t.height));
    this.layer.add(t);
  }

  private crossRef(ruleId: string): void {
    if (!this.opts.canCrossRef) return;
    services.audio.sfx('sfx.string', { volume: 0.4, rate: 1.3 });
    this.close();
    this.opts.onCrossRef(ruleId);
  }

  // ------------------------------------------------------------------ Anselbury

  private renderAnselbury(): void {
    const s = this.scene;
    const map = this.rules.find((r) => r.check === 'map');
    const prefixes = this.rules.find((r) => r.check === 'prefix');
    this.drawMap();
    let y = RIGHT.y;
    if (map) y += this.renderFact(map, RIGHT.x, y, RIGHT.w) + 6;
    if (prefixes) {
      // The prefix table is the page: the fact's own words are the table's caption.
      const top = y;
      const h = this.renderFact(prefixes, RIGHT.x, y, RIGHT.w, false, this.tableHeight());
      const tableY = top + h - 19 - this.tableHeight() + 2;
      this.drawPrefixTable(RIGHT.x + 4, tableY, RIGHT.w - 8);
      y += h + 6;
    }
    // Anything else filed here (none today) follows.
    for (const r of this.rulesIn('Map').filter((x) => x !== map && x !== prefixes)) y += this.renderFact(r, RIGHT.x, y, RIGHT.w) + 6;
    void s;
  }

  private districts(): District[] {
    return services.content.districts.filter((d) => d.listed);
  }

  private tableHeight(): number {
    return 10 + this.districts().length * 9;
  }

  private drawPrefixTable(x: number, y: number, w: number): void {
    const s = this.scene;
    const g = s.add.graphics();
    const cols = [x, x + w * 0.5, x + w * 0.68];
    const head = ['THE DISTRICTS', 'LETTERS', 'POSTAL'];
    head.forEach((h, i) => this.layer.add(s.txt(cols[i]!, y, h, { face: 'label', size: 4.5, color: PAL.inkFaded })));
    g.lineStyle(1, PAL.inkFaded, 0.6).lineBetween(x, y + 8.5, x + w, y + 8.5);
    this.districts().forEach((d, i) => {
      const yy = y + 10 + i * 9;
      if (i % 2) g.fillStyle(PAL.paperShadow, 0.25).fillRect(x, yy - 1, w, 9);
      const postal = d.postal.map(([a, b]) => `${d.prefix} ${a}–${b}`).join(', ');
      this.layer.add(s.txt(cols[0]!, yy, d.name, { face: 'type', size: 5.8, color: PAL.ink }));
      this.layer.add(s.txt(cols[1]!, yy, d.prefix, { face: 'type', size: 5.8, color: PAL.stampRed, bold: true }));
      this.layer.add(s.txt(cols[2]!, yy, postal, { face: 'type', size: 4.6, color: PAL.inkSoft, wrap: w * 0.32 }));
    });
    this.layer.addAt(g, 0);
  }

  /**
   * The public map (Revision 11): the seven districts, the railway through Hallow Junction, the Cold
   * Sound. Above Ostrel the Rise Road and the rail spur run up to the edge of nothing and stop.
   */
  private drawMap(): void {
    const s = this.scene;
    const { x: ox, y: oy, w, h } = LEFT;
    const g = s.add.graphics();
    // paper tint and a ruled border
    g.fillStyle(0xe8dcc0, 1).fillRect(ox, oy, w, h);
    g.lineStyle(1, PAL.inkSoft, 1).strokeRect(ox + 0.5, oy + 0.5, w - 1, h - 1);
    g.lineStyle(1, PAL.inkSoft, 0.5).strokeRect(ox + 3.5, oy + 3.5, w - 7, h - 7);
    const P = (px: number, py: number) => new Phaser.Math.Vector2(ox + px, oy + py);
    // the Cold Sound, down the west
    g.fillStyle(0xb8c4c8, 1).fillPoints([P(4, 4), P(34, 4), P(40, 40), P(30, 70), P(44, 96), P(36, 130), P(26, 170), P(34, 214), P(26, h - 4), P(4, h - 4)], true);
    for (let k = 0; k < 9; k++) g.lineStyle(1, 0x8a9aa0, 0.7).lineBetween(ox + 10 + (k % 3) * 6, oy + 30 + k * 22, ox + 16 + (k % 3) * 6, oy + 30 + k * 22);
    // the land's edge, and the hills: the Kessmoor moors and the Rise
    g.lineStyle(1, PAL.inkSoft, 1).strokePoints([P(34, 4), P(40, 40), P(30, 70), P(44, 96), P(36, 130), P(26, 170), P(34, 214), P(26, h - 4)]);
    const hill = (hx: number, hy: number) => {
      g.lineStyle(1, PAL.sepia, 0.9).beginPath();
      g.arc(ox + hx, oy + hy + 4, 5, Math.PI * 1.1, Math.PI * 1.9);
      g.strokePath();
    };
    for (const [hx, hy] of [[84, 26], [96, 20], [108, 28], [122, 22], [90, 40], [114, 42]]) hill(hx, hy);
    // the Rise: a long ridge above Ostrel
    for (let k = 0; k < 6; k++) hill(150 + k * 8, 58 - (k % 2) * 3);
    // fens to the east: tufts
    for (let k = 0; k < 14; k++) {
      const fx = 150 + (k % 5) * 9 + (k % 2) * 4,
        fy = 150 + Math.floor(k / 5) * 12;
      g.lineStyle(1, PAL.stampGreen, 0.8).lineBetween(ox + fx, oy + fy, ox + fx - 2, oy + fy - 3).lineBetween(ox + fx, oy + fy, ox + fx + 2, oy + fy - 3);
    }
    // the river Varrow
    g.lineStyle(1.5, 0x8aa0a8, 1).strokePoints([P(36, 150), P(52, 156), P(62, 166), P(80, 170), P(96, 182), P(112, 200)]);
    const town = (name: string, tx: number, ty: number, o: { capital?: boolean; label?: 'l' | 'r' | 'b' } = {}) => ({ name, tx, ty, ...o });
    const towns = [
      town('Saltmere', 50, 82, { label: 'r' }),
      town('Kessmoor', 104, 54, { label: 'b' }),
      town('Ostrel', 160, 88, { label: 'r' }),
      town('Hallow Junction', 104, 120, { label: 'r' }),
      town('Varrow', 58, 164, { label: 'b' }),
      town('Corrow', 112, 196, { capital: true, label: 'r' }),
      town('Fennick', 172, 172, { label: 'b' }),
    ].filter((t) => this.districts().some((d) => d.name === t.name));
    // the railway: four lines meet at Hallow Junction
    const hj = towns.find((t) => t.name === 'Hallow Junction');
    if (hj)
      for (const t of towns.filter((x) => ['Saltmere', 'Kessmoor', 'Ostrel', 'Corrow'].includes(x.name))) {
        g.lineStyle(1, PAL.ink, 1).lineBetween(ox + hj.tx, oy + hj.ty, ox + t.tx, oy + t.ty);
        const n = Math.floor(Phaser.Math.Distance.Between(hj.tx, hj.ty, t.tx, t.ty) / 6);
        for (let k = 1; k < n; k++) {
          const ax = hj.tx + ((t.tx - hj.tx) * k) / n,
            ay = hj.ty + ((t.ty - hj.ty) * k) / n;
          const ang = Math.atan2(t.ty - hj.ty, t.tx - hj.tx) + Math.PI / 2;
          g.lineBetween(ox + ax - Math.cos(ang) * 1.5, oy + ay - Math.sin(ang) * 1.5, ox + ax + Math.cos(ang) * 1.5, oy + ay + Math.sin(ang) * 1.5);
        }
      }
    // Above Ostrel: the Rise Road and the goods spur climb, and end at the edge of a blank.
    const os = towns.find((t) => t.name === 'Ostrel');
    if (os) {
      g.lineStyle(1, PAL.inkSoft, 1).lineBetween(ox + os.tx, oy + os.ty, ox + os.tx + 10, oy + os.ty - 30);
      g.lineBetween(ox + os.tx + 8, oy + os.ty - 30, ox + os.tx + 12, oy + os.ty - 30);
      g.lineStyle(1, PAL.ink, 1).lineBetween(ox + os.tx + 4, oy + os.ty, ox + os.tx + 20, oy + os.ty - 26);
      g.lineBetween(ox + os.tx + 18, oy + os.ty - 27, ox + os.tx + 22, oy + os.ty - 25);
      this.layer.add(s.txt(ox + os.tx + 16, oy + os.ty - 20, 'Rise Rd.', { face: 'type', size: 3.8, color: PAL.inkFaded }));
    }
    this.layer.add(g);
    for (const t of towns) {
      const d = s.add.graphics();
      if (t.capital) {
        d.fillStyle(PAL.stampRed, 1).fillCircle(ox + t.tx, oy + t.ty, 3.5);
        d.lineStyle(1, PAL.ink, 1).strokeCircle(ox + t.tx, oy + t.ty, 5);
      } else {
        d.fillStyle(PAL.ink, 1).fillCircle(ox + t.tx, oy + t.ty, 2.5);
        d.fillStyle(0xe8dcc0, 1).fillCircle(ox + t.tx, oy + t.ty, 1);
      }
      this.layer.add(d);
      const lx = t.label === 'r' ? ox + t.tx + 6 : ox + t.tx;
      const ly = t.label === 'b' ? oy + t.ty + 4 : oy + t.ty - 4;
      const label = s.txt(lx, ly, t.name, { face: 'label', size: 5, color: PAL.ink });
      if (t.label === 'b') label.setOrigin(0.5, 0);
      this.layer.add(label);
    }
    // the cartouche and a compass
    this.layer.add(s.txt(ox + w - 8, oy + h - 26, 'ANSELBURY', { face: 'stone', size: 9, color: PAL.ink, align: 'right' }).setOrigin(1, 0));
    this.layer.add(s.txt(ox + w - 8, oy + h - 13, 'Map Revision 11 · Central Registry', { face: 'type', size: 4.2, color: PAL.inkFaded, align: 'right' }).setOrigin(1, 0));
    const cg = s.add.graphics();
    const cx = ox + 22,
      cy = oy + h - 24;
    cg.fillStyle(PAL.ink, 1).fillTriangle(cx, cy - 9, cx - 3, cy, cx + 3, cy);
    cg.fillStyle(PAL.paperShadow, 1).fillTriangle(cx, cy + 9, cx - 3, cy, cx + 3, cy);
    cg.lineStyle(1, PAL.inkSoft, 1).strokeCircle(cx, cy, 6);
    this.layer.add(cg);
    this.layer.add(s.txt(cx, cy - 17, 'N', { face: 'label', size: 4.5, color: PAL.ink, align: 'center' }).setOrigin(0.5, 0));
  }

  /** Test hooks: the open chapter, where a fact's button is, the centre of a chapter's tab. */
  testChapter(): Chapter {
    return this.chapter;
  }
  testButton(ruleId: string): { x: number; y: number } | null {
    return this.buttons.get(ruleId) ?? null;
  }
  testTab(ch: Chapter): { x: number; y: number } {
    return { x: BOOK.x + 8 + CHAPTERS.indexOf(ch) * 88 + 43, y: BOOK.y - 7 };
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    lastChapter = this.chapter;
    this.container.destroy();
    this.opts.onClose();
  }
}
