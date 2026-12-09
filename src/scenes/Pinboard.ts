/**
 * The Private Ledger: a cork board in the flat. Notebook items become pinned index cards: click one to
 * read it, drag it to move it, drag from its pin to another card to tie a red thread between them (it
 * says what they share). The assertion sheet holds the fill-in-the-blank deductions, confirmed in threes;
 * a blank is filled by choosing, or by dragging a note onto it — the note is the source.
 */
import Phaser from 'phaser';
import { BaseScene } from './BaseScene';
import { Coach } from '../ui/Coach';
import { services } from '../app/services';
import { PAL } from '../ui/palette';
import { toast } from '../ui/widgets';
import type { Game } from '../sim/game';
import type { NotebookItem } from '../sim/state';
import type { Assertion, Chapter } from '../content/schemas';
import { TUNING } from '../sim/tuning';

const CARD_W = 120,
  CARD_H = 72;
const BOARD = { x: 18, y: 16, w: 604, h: 300 };
/** The assertion sheet starts here; the notes column sits to its left. */
const SHEET_X = 168;

/** Cut a wrapped text at a word, with an ellipsis, so it is no taller than `maxH`. */
function clampLines(t: Phaser.GameObjects.Text, maxH: number): void {
  if (t.height <= maxH) return;
  const words = t.text.split(/\s+/);
  while (words.length > 1 && t.height > maxH) {
    words.pop();
    t.setText(`${words.join(' ').replace(/[,;:.—-]+$/, '')}…`);
  }
}

export class PinboardScene extends BaseScene {
  private coach!: Coach;
  private sim!: Game;
  private cards = new Map<string, Phaser.GameObjects.Container>();
  private strings!: Phaser.GameObjects.Graphics;
  /** A thread being drawn from a card's pin. */
  private stringFrom: string | null = null;
  /** Assertions confirmed by the last fill: their CERTAIN comes down like a stamp. */
  private justConfirmed = new Set<string>();
  private sheet: Phaser.GameObjects.Container | null = null;
  private dropdown: Phaser.GameObjects.Container | null = null;
  private detail: Phaser.GameObjects.Container | null = null;
  private moved = false;

  constructor() {
    super('Pinboard');
  }

  create(): void {
    this.setupScene();

    this.coach = new Coach(this);
    this.time.delayedCall(1000, () => this.coach.offer('pinboard.intro'));
    this.sim = services.session as Game;
    this.sim.backfillCaseNotes();
    this.cards.clear();
    this.sheet = null;
    this.dropdown = null;
    this.detail = null;
    this.stringFrom = null;
    this.justConfirmed.clear();
    this.add.image(0, 0, 'bg.pinboard').setOrigin(0, 0);
    this.strings = this.add.graphics().setDepth(500);
    if (!this.sim.state.flags[`pinboard:${this.sim.day}`]) {
      this.sim.setFlag(`pinboard:${this.sim.day}`);
      this.sim.adjust('fatigue', TUNING.fatigue.pinboardSession, 'an evening at the board');
    }
    for (const item of this.sim.state.notebook) this.addCard(item);
    this.drawStrings();

    const bar = this.add.container(0, 0).setDepth(900);
    const sheetBtn = this.button(18, 324, 'ASSERTIONS', () => this.openSheet(), { w: 96, h: 18, size: 8, face: 'label', bg: PAL.lamp, bgHover: PAL.highlight, border: PAL.ink });
    this.dragLine = this.add.graphics().setDepth(1900);
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => this.drawDragLine(p));
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => this.dropThread(p));
    this.touchScroll(
      () => !!this.sheet,
      (dy, p) => {
        if (this.dropdown) {
          this.input.emit('wheel', p, [], 0, dy / 0.3);
          return;
        }
        const overNotes = p.worldX < SHEET_X;
        if (this.sheetFrom) {
          this.sheetFrom = null;
          this.sheetFromAt = null;
          this.dragLine.clear();
        }
        this.scrollBy(dy, overNotes);
      },
    );
    const back = this.button(546, 324, 'Done', () => this.leave(), { w: 76, h: 18, size: 8, bg: PAL.paper, bgHover: PAL.paperLight, border: PAL.ink });
    bar.add([sheetBtn.container, back.container]);
    this.statusText = this.txt(124, 328, this.status(), { face: 'label', size: 6, color: PAL.paperLight });
    bar.add(this.statusText);
    if (!this.sim.state.notebook.length) {
      this.txt(320, 160, 'Nothing pinned yet.\nThe people whose cases you decide, the papers you thread or circle at the desk, posts you copy down at the Murmur and cards from the archive all end up here.', { face: 'hand', size: 9, color: PAL.ink, align: 'center', wrap: 360 }).setOrigin(0.5);
    }
    // Keyboard scrolling of the assertion sheet.
    this.input.keyboard?.on('keydown-DOWN', () => this.sheet && !this.dropdown && this.scrollBy(24, false));
    this.input.keyboard?.on('keydown-UP', () => this.sheet && !this.dropdown && this.scrollBy(-24, false));
    this.input.keyboard?.on('keydown-PAGE_DOWN', () => this.sheet && !this.dropdown && this.scrollBy(200, false));
    this.input.keyboard?.on('keydown-PAGE_UP', () => this.sheet && !this.dropdown && this.scrollBy(-200, false));
    this.input.keyboard?.on('keydown-ESC', () => {
      if (this.dropdown) return this.closeDropdown();
      if (this.detail) return this.closeDetail();
      if (this.sheet) return this.closeSheet();
      this.leave();
    });
    this.fadeIn(400);
    services.audio.ambience('ambience.canal_night', { fadeMs: 800 });
    // (The board's own lesson card explains it; a second toast saying the same lay across the sheet.)
    this.sim.setFlag('pinboardTutorial');
  }

  private statusText: Phaser.GameObjects.Text | null = null;

  private status(): string {
    const open = this.sim.deduction.openChapters();
    const tot = open.reduce((s, ch) => s + this.sim.deduction.chapterStatus(ch).total, 0);
    const conf = open.reduce((s, ch) => s + this.sim.deduction.chapterStatus(ch).confirmed, 0);
    return `${this.sim.state.notebook.length} notes · ${conf} of ${tot} certain`;
  }

  // ------------------------------------------------------------------ cards

  private defaultPos(i: number): { x: number; y: number } {
    const cols = 4;
    return { x: BOARD.x + 14 + (i % cols) * 146, y: BOARD.y + 12 + Math.floor(i / cols) * 92 };
  }

  private addCard(item: NotebookItem): void {
    const pins = this.sim.state.pinboard.pins;
    const idx = this.sim.state.notebook.indexOf(item);
    const pos = pins[item.id] ?? this.defaultPos(idx);
    pins[item.id] = pos;
    const c = this.add.container(pos.x, pos.y).setDepth(100 + idx);
    const bg = this.add.image(0, 0, 'ui.card').setOrigin(0, 0);
    const kindColor: Record<string, number> = { document: PAL.inkBlue, post: PAL.terminalBg, fiche: PAL.stampRed, letter: PAL.verdigris, map: PAL.brick, song: PAL.gold, finding: PAL.stampGreen, photo: PAL.gold, note: PAL.inkSoft };
    const band = this.add.rectangle(0, 0, CARD_W, 4, kindColor[item.kind] ?? PAL.inkSoft).setOrigin(0, 0);
    const title = this.txt(5, 6, this.sim.text(item.title), { face: 'label', size: 4.5, color: PAL.inkSoft, wrap: CARD_W - 10 });
    clampLines(title, 16);
    const sum = this.txt(5, 6 + title.height + 2, this.sim.text(item.summary), { face: 'hand', size: 6, color: PAL.inkBlue, wrap: CARD_W - 10, lineSpacing: -1 });
    // The whole note is on the card when it is opened; here it stops at a word, inside the card.
    clampLines(sum, CARD_H - 4 - sum.y);
    const pin = this.add.image(CARD_W / 2, 1, 'ui.pin');
    // The pin is the thread's handle: drag from it to another card.
    const pinZone = this.add.zone(CARD_W / 2 - 8, -5, 16, 12).setOrigin(0, 0).setInteractive({ useHandCursor: true });
    pinZone.on('pointerover', () => pin.setScale(1.4));
    pinZone.on('pointerout', () => pin.setScale(1));
    pinZone.on('pointerdown', (p: Phaser.Input.Pointer) => {
      p.event.stopPropagation();
      this.stringFrom = item.id;
      services.audio.sfx('sfx.string', { volume: 0.35, rate: 1.3 });
    });
    c.add([bg, band, title, sum, pin, pinZone]);
    c.setSize(CARD_W, CARD_H);
    // Containers offset their hit area by half their size; undo it (the same fix as the desk papers).
    c.setInteractive(new Phaser.Geom.Rectangle(0, 0, CARD_W, CARD_H), (area: Phaser.Geom.Rectangle, x: number, y: number, go: Phaser.GameObjects.GameObject) => {
      const k = go as Phaser.GameObjects.Container;
      return Phaser.Geom.Rectangle.Contains(area, x - k.displayOriginX, y - k.displayOriginY);
    });
    this.input.setDraggable(c);
    c.on('pointerdown', () => {
      this.moved = false;
      c.setDepth(400);
    });
    c.on('drag', (_p: Phaser.Input.Pointer, x: number, y: number) => {
      if (this.stringFrom) return;
      this.moved = true;
      c.setPosition(Phaser.Math.Clamp(x, BOARD.x, BOARD.x + BOARD.w - CARD_W), Phaser.Math.Clamp(y, BOARD.y, BOARD.y + BOARD.h - CARD_H));
      this.drawStrings();
    });
    c.on('dragend', () => {
      pins[item.id] = { x: Math.round(c.x), y: Math.round(c.y) };
      c.setDepth(100 + idx);
      services.audio.sfx('sfx.pin', { volume: 0.5 });
    });
    c.on('pointerup', () => {
      if (this.moved || this.stringFrom) return;
      this.openDetail(item);
    });
    this.cards.set(item.id, c);
  }

  private drawStrings(): void {
    const g = this.strings;
    g.clear();
    for (const [a, b] of this.sim.state.pinboard.strings) {
      const ca = this.cards.get(a),
        cb = this.cards.get(b);
      if (!ca || !cb) continue;
      const ax = ca.x + CARD_W / 2,
        ay = ca.y + 1,
        bx = cb.x + CARD_W / 2,
        by = cb.y + 1;
      // A little sag, like real string.
      const mx = (ax + bx) / 2,
        my = (ay + by) / 2 + Math.min(18, Math.hypot(bx - ax, by - ay) * 0.08);
      g.lineStyle(1.5, PAL.string, 0.9);
      const curve = new Phaser.Curves.QuadraticBezier(new Phaser.Math.Vector2(ax, ay), new Phaser.Math.Vector2(mx, my), new Phaser.Math.Vector2(bx, by));
      curve.draw(g, 16);
    }
  }

  /** Tie (or cut) a thread between two cards, and say what they share. */
  private tie(a: string, b: string): void {
    this.cards.get(a)?.setAlpha(1);
    this.stringFrom = null;
    const s = this.sim.state.pinboard.strings;
    const i = s.findIndex(([x, y]) => (x === a && y === b) || (x === b && y === a));
    if (i >= 0) {
      s.splice(i, 1);
      services.audio.sfx('sfx.string', { volume: 0.4, rate: 0.7 });
      toast(this, 'Thread cut.', 'info', 290);
    } else {
      s.push([a, b]);
      services.audio.sfx('sfx.string', { volume: 0.6 });
      const ia = this.sim.state.notebook.find((n) => n.id === a);
      const ib = this.sim.state.notebook.find((n) => n.id === b);
      const shared = (ia?.entities ?? []).filter((e) => ib?.entities.includes(e)).map((e) => this.sim.deduction.label(e));
      toast(this, shared.length ? `MATCH — both speak of ${shared.slice(0, 3).join(', ')}.` : "CAN'T COMPARE — nothing in common that you can see. Yet.", shared.length ? 'good' : 'info', 290);
    }
    this.drawStrings();
  }

  // ------------------------------------------------------------------ dragging a thread

  private dragLine!: Phaser.GameObjects.Graphics;
  /** In the assertion sheet: the card a thread is being drawn from. */
  private sheetFrom: NotebookItem | null = null;
  private sheetFromAt: { x: number; y: number } | null = null;
  /** Blanks on the sheet, in screen space (for dropping a thread on). */
  private blanks: { a: Assertion; slot: number; rect: Phaser.Geom.Rectangle }[] = [];

  private drawDragLine(p: Phaser.Input.Pointer): void {
    const g = this.dragLine;
    g.clear();
    if (!p.isDown) return;
    let from: { x: number; y: number } | null = null;
    if (this.sheetFrom && this.sheetFromAt) from = this.sheetFromAt;
    else if (this.stringFrom && !this.sheet) {
      const c = this.cards.get(this.stringFrom);
      if (c) from = { x: c.x + CARD_W / 2, y: c.y + 1 };
    }
    if (from) g.lineStyle(1.5, PAL.string, 0.85).lineBetween(from.x, from.y, p.worldX, p.worldY).fillStyle(PAL.string, 1).fillCircle(from.x, from.y, 2);
  }

  private dropThread(p: Phaser.Input.Pointer): void {
    this.dragLine.clear();
    if (this.sheetFrom) {
      const item = this.sheetFrom;
      this.sheetFrom = null;
      this.sheetFromAt = null;
      const b = this.blanks.find((x) => x.rect.contains(p.worldX, p.worldY));
      if (b) this.fillFromCard(b.a, b.slot, item, p.worldX, p.worldY);
      return;
    }
    if (this.stringFrom && !this.sheet) {
      // Let go over another card: tie them (or cut the thread they already share).
      const from = this.stringFrom;
      this.stringFrom = null;
      for (const [id, c] of this.cards) {
        if (id === from) continue;
        if (p.worldX >= c.x && p.worldX < c.x + CARD_W && p.worldY >= c.y && p.worldY < c.y + CARD_H) {
          this.tie(from, id);
          return;
        }
      }
    }
  }

  /** A card threaded to a blank: the blank takes what the card says of that kind. */
  private fillFromCard(a: Assertion, slot: number, item: NotebookItem, x: number, y: number): void {
    const d = this.sim.deduction;
    const type = a.slots[slot]?.type ?? 'person';
    const fits = d.options(type).filter((o) => item.entities.includes(o.id));
    if (!fits.length) {
      toast(this, `That card says nothing about a ${type} here.`, 'info', 250);
      services.audio.sfx('sfx.paper', { volume: 0.3, rate: 0.7 });
      return;
    }
    if (fits.length === 1) this.choose(a, slot, fits[0]!.id);
    else this.openDropdown(a, slot, x, y + 8, fits.map((o) => o.id));
  }

  private openDetail(item: NotebookItem): void {
    this.closeDetail();
    const c = this.add.container(0, 0).setDepth(2000);
    const shade = this.add.rectangle(0, 0, 640, 360, 0x000000, 0.5).setOrigin(0, 0).setInteractive();
    shade.on('pointerup', () => this.closeDetail());
    const g = this.add.graphics();
    g.fillStyle(0xf0e8d4, 1).fillRect(110, 40, 420, 270);
    g.lineStyle(1, PAL.ink, 1).strokeRect(110.5, 40.5, 419, 269);
    c.add([shade, g]);
    c.add(this.txt(122, 50, this.sim.text(item.title).toUpperCase(), { face: 'label', size: 6, color: PAL.stampRed, wrap: 396 }));
    const body = this.txt(122, 68, this.sim.text(item.summary), { face: item.kind === 'post' ? 'terminal' : item.kind === 'letter' ? 'hand' : 'type', size: item.kind === 'post' ? 9 : 7, color: PAL.ink, wrap: 396, lineSpacing: 2 });
    if (body.height > 230) body.setScale(Math.max(0.6, 230 / body.height));
    c.add(body);
    this.detail = c;
  }

  private closeDetail(): void {
    this.detail?.destroy();
    this.detail = null;
  }

  // ------------------------------------------------------------------ assertions

  private openSheet(): void {
    this.closeSheet();
    const c = this.add.container(0, 0).setDepth(1500);
    const shade = this.add.rectangle(0, 0, 640, 360, 0x000000, 0.45).setOrigin(0, 0).setInteractive();
    c.add(shade);
    const g = this.add.graphics();
    g.fillStyle(0xeee4cc, 1).fillRect(SHEET_X, 14, 600 - SHEET_X, 332);
    g.lineStyle(1, PAL.ink, 1).strokeRect(SHEET_X + 0.5, 14.5, 599 - SHEET_X, 331);
    for (let y = 40; y < 340; y += 12) g.lineStyle(1, 0x8aa0c0, 0.25).lineBetween(SHEET_X + 8, y, 592, y);
    // The sources: your notes, down the left. Drag one onto a blank.
    g.fillStyle(0x2a2620, 0.92).fillRect(6, 14, SHEET_X - 12, 332);
    c.add(g);
    c.add(this.txt(12, 18, 'YOUR NOTES — drag one to a blank', { face: 'label', size: 4.5, color: PAL.paperLight, wrap: SHEET_X - 22 }));
    // Every note, newest first; the column scrolls with the wheel (it used to show only the last 26, so
    // the first week's clues fell off the bottom of a long game).
    const notes = this.add.container(0, 0);
    const notebook = [...this.sim.state.notebook].reverse();
    notebook.forEach((n, i) => {
      const y = 32 + i * 12;
      // One line each: long titles are cut short (the whole note is on its card).
      const t = this.txt(12, y, `· ${this.sim.text(n.title)}`, { face: 'hand', size: 6, color: 0xe6dcc4 });
      while (t.width > SHEET_X - 22 && t.text.length > 4) t.setText(`${t.text.slice(0, -2)}…`);
      t.setInteractive({ useHandCursor: true });
      t.on('pointerdown', (p: Phaser.Input.Pointer) => {
        this.sheetFrom = n;
        this.sheetFromAt = { x: SHEET_X - 8, y: y + 5 - this.notesScroll };
        this.drawDragLine(p);
        services.audio.sfx('sfx.string', { volume: 0.35, rate: 1.3 });
      });
      notes.add(t);
    });
    notes.setMask(this.make.graphics({}).fillRect(6, 30, SHEET_X - 12, 300).createGeometryMask());
    this.notesScroll = 0;
    this.notesMax = Math.max(0, 32 + notebook.length * 12 - 326);
    this.notesBody = notes;
    c.add(notes);
    this.notesCue = this.txt(SHEET_X - 12, 336, '', { face: 'label', size: 4.5, color: PAL.paperLight, align: 'right' }).setOrigin(1, 0);
    c.add(this.notesCue);
    c.add(this.txt(SHEET_X + 12, 20, 'WHAT I CAN PROVE', { face: 'label', size: 7, color: PAL.stampRed }));
    c.add(this.txt(588, 20, 'Three right answers confirm together.', { face: 'hand', size: 7, color: PAL.inkSoft, align: 'right' }).setOrigin(1, 0));
    const close = this.button(552, 330, 'Close', () => this.closeSheet(), { w: 44, h: 12, size: 7 });
    c.add(close.container);
    this.sheet = c;
    this.renderSheet();
  }

  private sheetBody: Phaser.GameObjects.Container | null = null;
  private sheetScroll = 0;
  private sheetMax = 0;
  private sheetCue: Phaser.GameObjects.Text | null = null;
  private notesBody: Phaser.GameObjects.Container | null = null;
  private notesScroll = 0;
  private notesMax = 0;
  private notesCue: Phaser.GameObjects.Text | null = null;

  /** "more below / more above" under each scrolling column. */
  private refreshCues(): void {
    const cue = (scroll: number, max: number) => (max <= 0 ? '' : scroll <= 0 ? '▼ more below — scroll' : scroll >= max ? '▲ more above' : '▲ ▼ scroll');
    this.sheetCue?.setText(cue(this.sheetScroll, this.sheetMax));
    this.notesCue?.setText(cue(this.notesScroll, this.notesMax));
  }

  /** Scroll the sheet (or, over the left column, the notes). */
  private scrollBy(dy: number, overNotes: boolean): void {
    if (overNotes) {
      this.notesScroll = Phaser.Math.Clamp(this.notesScroll + dy, 0, this.notesMax);
      if (this.notesBody) this.notesBody.y = -this.notesScroll;
    } else {
      this.sheetScroll = Phaser.Math.Clamp(this.sheetScroll + dy, 0, this.sheetMax);
      if (this.sheetBody) this.sheetBody.y = -this.sheetScroll;
    }
    this.refreshCues();
  }

  private renderSheet(): void {
    if (!this.sheet) return;
    this.sheetBody?.destroy();
    const body = this.add.container(0, -this.sheetScroll);
    const d = this.sim.deduction;
    let y = 38;
    const chapters = d.openChapters();
    this.blanks = [];
    if (!chapters.length) body.add(this.txt(SHEET_X + 16, y, 'Nothing to prove yet.', { face: 'hand', size: 9, color: PAL.inkSoft }));
    for (const ch of chapters) {
      y = this.renderChapter(body, ch, y) + 8;
    }
    const mask = this.make.graphics({}).fillRect(SHEET_X + 4, 34, 596 - SHEET_X, 292);
    body.setMask(mask.createGeometryMask());
    this.sheet.add(body);
    this.sheetBody = body;
    this.sheetMax = Math.max(0, y - 320);
    this.sheetScroll = Math.min(this.sheetScroll, this.sheetMax);
    body.y = -this.sheetScroll;
    if (!this.sheetCue) {
      this.sheetCue = this.txt(SHEET_X + 12, 334, '', { face: 'label', size: 5, color: PAL.stampRed });
      this.sheet.add(this.sheetCue);
    }
    this.refreshCues();
    this.input.off('wheel');
    this.input.on('wheel', (p: Phaser.Input.Pointer, _o: unknown, _dx: number, dy: number) => {
      if (!this.sheet || this.dropdown) return;
      this.scrollBy(dy * 0.4, p.worldX < SHEET_X);
    });
  }

  private renderChapter(body: Phaser.GameObjects.Container, ch: Chapter, y: number): number {
    const d = this.sim.deduction;
    const st = d.chapterStatus(ch);
    body.add(this.txt(SHEET_X + 12, y, `${ch.title.toUpperCase()}  ·  ${st.confirmed}/${st.total}`, { face: 'label', size: 6, color: PAL.ink }));
    y += 11;
    if (ch.blurb) {
      body.add(this.txt(SHEET_X + 12, y, this.sim.text(ch.blurb), { face: 'hand', size: 7, color: PAL.inkSoft, wrap: 590 - SHEET_X - 20 }));
      y += 12;
    }
    for (const a of d.assertions(ch)) y = this.renderAssertion(body, a, y) + 4;
    return y;
  }

  /** An assertion as a sentence with clickable blanks. */
  private renderAssertion(body: Phaser.GameObjects.Container, a: Assertion, y: number): number {
    const d = this.sim.deduction;
    const confirmed = d.isConfirmed(a.id);
    const assisted = !!this.sim.state.assertions[a.id]?.assisted;
    const fills = d.fills(a.id);
    const parts = this.sim.text(a.text).split(/(\[\d\])/);
    let x = SHEET_X + 20;
    let lineY = y;
    // Leave the right-hand column for CERTAIN / TOLD (a long sentence ran under it).
    const maxX = 512;
    const put = (obj: Phaser.GameObjects.Text) => {
      if (x + obj.width > maxX) {
        x = SHEET_X + 20;
        lineY += 12;
      }
      obj.setPosition(x, lineY);
      x += obj.width - 2;
      body.add(obj);
    };
    for (const p of parts) {
      if (!p) continue;
      const m = /^\[(\d)\]$/.exec(p);
      if (m) {
        const slot = Number(m[1]);
        const val = fills[String(slot)];
        const label = val ? d.label(val) : '__________';
        const t = this.txt(0, 0, label, { face: 'hand', size: 8, color: confirmed ? PAL.stampGreen : val ? PAL.inkBlue : PAL.inkFaded, bold: !!val });
        if (!confirmed) {
          t.setInteractive({ useHandCursor: true });
          t.on('pointerup', () => !this.touchScrolled && this.openDropdown(a, slot, t.x, t.y + lineY - t.y + 12 - this.sheetScroll));
        }
        put(t);
        if (!confirmed) {
          const ul = this.add.rectangle(t.x, t.y + t.height, t.width, 1, PAL.inkFaded).setOrigin(0, 0);
          body.add(ul);
          this.blanks.push({ a, slot, rect: new Phaser.Geom.Rectangle(t.x - 4, t.y - this.sheetScroll - 3, t.width + 8, t.height + 6) });
        }
      } else {
        for (const word of p.split(/(\s+)/)) {
          if (!word) continue;
          if (/^\s+$/.test(word)) {
            x += 4;
            continue;
          }
          put(this.txt(0, 0, word, { face: 'hand', size: 8, color: PAL.ink }));
        }
      }
    }
    if (confirmed) {
      const stamp = this.txt(560, y - 1, assisted ? 'TOLD' : 'CERTAIN', { face: 'label', size: 6, color: assisted ? PAL.inkSoft : PAL.stampGreen, align: 'right' }).setOrigin(1, 0);
      body.add(stamp);
      if (this.justConfirmed.has(a.id) && !services.settings.reducedMotion) {
        const i = [...this.justConfirmed].indexOf(a.id);
        stamp.setScale(2.4).setAlpha(0).setRotation(-0.12);
        this.tweens.add({
          targets: stamp,
          scale: 1,
          alpha: 1,
          rotation: -0.04,
          delay: 250 + i * 320,
          duration: 130,
          ease: 'Quad.easeIn',
          onStart: () => services.audio.sfx('sfx.stamp_record', { volume: 0.5, rate: 1.1 + i * 0.05 }),
          onComplete: () => this.shake(50, 0.002),
        });
      }
    }
    return lineY + 12;
  }

  private openDropdown(a: Assertion, slot: number, x: number, y: number, only?: string[]): void {
    this.closeDropdown();
    const d = this.sim.deduction;
    const type = a.slots[slot]?.type ?? 'person';
    const opts = d.options(type).filter((o) => !only || only.includes(o.id));
    const c = this.add.container(0, 0).setDepth(1800);
    const shade = this.add.rectangle(0, 0, 640, 360, 0x000000, 0.001).setOrigin(0, 0).setInteractive();
    shade.on('pointerup', () => this.closeDropdown());
    c.add(shade);
    const w = 240,
      rowH = 12;
    const h = Math.min(300, (opts.length + 1) * rowH + 8);
    const px = Phaser.Math.Clamp(x, 44, 600 - w),
      py = Phaser.Math.Clamp(y, 20, 350 - h);
    const g = this.add.graphics();
    g.fillStyle(0xf8f0dc, 1).fillRect(px, py, w, h);
    g.lineStyle(1, PAL.ink, 1).strokeRect(px + 0.5, py + 0.5, w - 1, h - 1);
    c.add(g);
    const list = this.add.container(0, 0);
    c.add(list);
    const items: (string | null)[] = [null, ...opts.map((o) => o.id)];
    items.forEach((id, i) => {
      const label = id ? d.label(id) : '(clear)';
      const t = this.txt(px + 6, py + 4 + i * rowH, label, { face: 'hand', size: 7.5, color: id ? PAL.ink : PAL.inkFaded, wrap: w - 12 });
      t.setInteractive({ useHandCursor: true });
      t.on('pointerover', () => t.setColor('#9a3b32'));
      t.on('pointerout', () => t.setColor(id ? '#2a2e3a' : '#6a7288'));
      t.on('pointerup', () => !this.touchScrolled && this.choose(a, slot, id));
      list.add(t);
    });
    if (opts.length * rowH > 290) {
      const mask = this.make.graphics({}).fillRect(px, py, w, h);
      list.setMask(mask.createGeometryMask());
      let off = 0;
      this.input.on('wheel', (_p: unknown, _o: unknown, _dx: number, dy: number) => {
        if (!this.dropdown) return;
        off = Phaser.Math.Clamp(off + dy * 0.3, 0, opts.length * rowH - h + 16);
        list.y = -off;
      });
    }
    if (!opts.length) c.add(this.txt(px + 6, py + 16, 'You know of nothing that fits yet.', { face: 'hand', size: 7, color: PAL.inkSoft }));
    this.dropdown = c;
  }

  private closeDropdown(): void {
    this.dropdown?.destroy();
    this.dropdown = null;
  }

  private choose(a: Assertion, slot: number, id: string | null): void {
    this.closeDropdown();
    const res = this.sim.deduction.fill(a.id, slot, id);
    services.audio.sfx('sfx.paper', { volume: 0.4, rate: 1.3 });
    if (res.confirmed.length) {
      services.audio.sfx('sfx.confirm', { volume: 0.8 });
      toast(this, `${res.confirmed.length} certain. Paper is not truth, but this is.`, 'good', 180);
      this.justConfirmed = new Set(res.confirmed);
    }
    // The count under the board follows the sheet (it kept the number from when the board was opened).
    this.statusText?.setText(this.status());
    this.renderSheet();
    this.justConfirmed.clear();
  }

  private closeSheet(): void {
    this.closeDropdown();
    this.sheet?.destroy();
    this.sheet = null;
    this.sheetBody = null;
    this.sheetCue = null;
    this.notesBody = null;
    this.notesCue = null;
  }

  private leave(): void {
    this.goto('Evening', undefined, 400);
  }

  /** Test hooks */
  testOpenSheet(): void {
    this.openSheet();
  }
  /** Thread a notebook card to a blank; returns the confirmed ids. */
  testThreadCard(noteId: string, assertionId: string, slot: number): string {
    const item = this.sim.state.notebook.find((n) => n.id === noteId);
    const a = this.sim.deduction.find(assertionId)?.a;
    if (!item || !a) return 'none';
    const before = JSON.stringify(this.sim.deduction.fills(a.id));
    this.fillFromCard(a, slot, item, 300, 200);
    return JSON.stringify(this.sim.deduction.fills(a.id)) !== before ? 'filled' : this.dropdown ? 'choose' : 'nothing';
  }
  testTie(a: string, b: string): void {
    this.tie(a, b);
  }
  testFill(id: string, slot: number, ent: string): string[] {
    const a = this.sim.deduction.find(id)?.a;
    if (!a) return [];
    const r = this.sim.deduction.fill(id, slot, ent);
    this.renderSheet();
    return r.confirmed;
  }
}
