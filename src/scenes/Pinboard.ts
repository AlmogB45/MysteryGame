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
import { dayToDate, formatLong, formatOfficial, weekdayIndex, WEEKDAYS } from '../sim/calendar/calendar';
import { addHelpButton } from '../ui/help';

const CARD_W = 120,
  CARD_H = 72;
const BOARD = { x: 18, y: 16, w: 604, h: 300 };
/** Cards per page of the board: four across, three down, newest first. */
const PER_PAGE = 12;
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
  /** Which page of notes is up (0 = the newest). */
  private page = 0;
  private pageText: Phaser.GameObjects.Text | null = null;
  private pageButtons: Phaser.GameObjects.Container[] = [];
  /** What is over the board: the "it adds up" card, or a story turn on black (test hooks read it). */
  private overlayKind: 'adds-up' | 'reveal' | null = null;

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
    this.overlayKind = null;
    this.add.image(0, 0, 'bg.pinboard').setOrigin(0, 0);
    this.strings = this.add.graphics().setDepth(500);
    if (!this.sim.state.flags[`pinboard:${this.sim.day}`]) {
      this.sim.setFlag(`pinboard:${this.sim.day}`);
      this.sim.adjust('fatigue', TUNING.fatigue.pinboardSession, 'an evening at the board');
    }
    this.page = 0;
    this.layoutPage(true);

    const bar = this.add.container(0, 0).setDepth(900);
    const sheetBtn = this.button(18, 324, 'PIECE IT TOGETHER', () => this.openSheet(), { w: 104, h: 18, size: 7, face: 'label', bg: PAL.lamp, bgHover: PAL.highlight, border: PAL.ink });
    // Something on the sheet can be answered from what he knows: the button says so.
    if (this.answerable() > 0 && !services.settings.reducedMotion) this.tweens.add({ targets: sheetBtn.container, alpha: 0.72, duration: 620, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    // Round 14: a vague hint when the story has stood still, or after a while at the board with nothing new.
    addHelpButton(this, this.sim, 130, 326);
    const prev = this.button(300, 326, '◂ newer', () => this.turnPage(-1), { w: 46, h: 14, size: 6, face: 'label', bg: PAL.paper, bgHover: PAL.paperLight, border: PAL.ink });
    const next = this.button(394, 326, 'older ▸', () => this.turnPage(1), { w: 46, h: 14, size: 6, face: 'label', bg: PAL.paper, bgHover: PAL.paperLight, border: PAL.ink });
    this.pageText = this.txt(370, 330, '', { face: 'label', size: 5, color: PAL.paperLight, align: 'center' }).setOrigin(0.5, 0);
    this.pageButtons = [prev.container, next.container];
    bar.add([prev.container, next.container, this.pageText]);
    this.refreshPageNav();
    this.header();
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
    this.statusText = this.txt(128, 329, this.status(), { face: 'label', size: 5, color: PAL.paperLight });
    bar.add(this.statusText);
    if (!this.sim.state.notebook.length) {
      this.txt(320, 160, 'Nothing pinned yet.\nWhat people tell him, the cases that stay with him, the papers he threads at the desk, posts copied down at the Murmur and cards from the archive all end up here.', { face: 'hand', size: 9, color: PAL.ink, align: 'center', wrap: 360 }).setOrigin(0.5);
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
    const n = this.answerable();
    return `${this.sim.state.notebook.length} notes · ${conf} of ${tot} certain${n ? ` · ${n} to work out` : ''}`;
  }

  /** Open questions whose every blank has something he knows that could fill it. */
  private answerable(): number {
    const d = this.sim.deduction;
    return d
      .openChapters()
      .flatMap((ch) => d.assertions(ch))
      .filter((a) => !d.isConfirmed(a.id) && a.slots.every((sl) => d.options(sl.type).length > 0)).length;
  }

  /** The notes, newest first (today's at the front). */
  private ordered(): NotebookItem[] {
    return this.sim.state.notebook
      .map((n, i) => ({ n, i }))
      .sort((a, b) => b.n.day - a.n.day || a.i - b.i)
      .map((x) => x.n);
  }

  private refreshPageNav(): void {
    const pages = Math.max(1, Math.ceil(this.sim.state.notebook.length / PER_PAGE));
    const show = pages > 1;
    for (const b of this.pageButtons) b.setVisible(show);
    this.pageButtons[0]?.setAlpha(this.page > 0 ? 1 : 0.4);
    this.pageButtons[1]?.setAlpha(this.page < pages - 1 ? 1 : 0.4);
    this.pageText?.setText(show ? `${this.page + 1} / ${pages}` : '').setVisible(show);
  }

  private turnPage(d: number): void {
    const pages = Math.max(1, Math.ceil(this.sim.state.notebook.length / PER_PAGE));
    const p = Phaser.Math.Clamp(this.page + d, 0, pages - 1);
    if (p === this.page) return;
    this.page = p;
    services.audio.sfx('sfx.page_turn', { volume: 0.4, rate: 1.1 });
    this.layoutPage(false);
    this.refreshPageNav();
  }

  /** Lay this page's cards out in rows, newest first; cards pinned since last time drop in one by one. */
  private layoutPage(arrive: boolean): void {
    for (const c of this.cards.values()) c.destroy();
    this.cards.clear();
    const items = this.ordered().slice(this.page * PER_PAGE, (this.page + 1) * PER_PAGE);
    const pins = this.sim.state.pinboard.pins;
    let k = 0;
    items.forEach((item, i) => {
      const fresh = arrive && !pins[item.id];
      this.addCard(item, this.defaultPos(i));
      const c = this.cards.get(item.id);
      if (fresh && c && !services.settings.reducedMotion) {
        const y = c.y;
        c.setAlpha(0).setScale(1.15).setY(y - 14);
        this.tweens.add({
          targets: c,
          alpha: 1,
          scale: 1,
          y,
          delay: 350 + k * 260,
          duration: 180,
          ease: 'Quad.easeIn',
          onComplete: () => {
            services.audio.sfx('sfx.note_pin', { volume: 0.7, rate: 0.92 + Math.random() * 0.16 });
            this.tweens.add({ targets: c, angle: { from: -2.5, to: 0 }, duration: 260, ease: 'Back.easeOut' });
          },
        });
        k++;
      }
    });
    // Seen: next time they are simply there.
    for (const n of this.sim.state.notebook) if (!pins[n.id]) pins[n.id] = { x: 0, y: 0 };
    this.drawStrings();
  }

  /** The evening, along the top of the board: the date, and what's new. */
  private header(): void {
    const today = this.sim.state.notebook.filter((n) => n.day === this.sim.day).length;
    const n = this.answerable();
    const line = today ? `${today} new ${today === 1 ? 'note' : 'notes'} tonight.${n ? ' Something on the sheet can be worked out.' : ''}` : n ? 'Nothing new tonight. Something on the sheet can be worked out.' : 'Nothing new tonight.';
    const t = this.txt(320, 3, `${formatLong(dayToDate(this.sim.day))} — ${line}`, { face: 'hand', size: 6.5, color: PAL.paperLight, align: 'center' }).setOrigin(0.5, 0).setDepth(900);
    t.setStroke('#2a2018', 3);
  }

  // ------------------------------------------------------------------ cards

  private defaultPos(i: number): { x: number; y: number } {
    const cols = 4;
    return { x: BOARD.x + 14 + (i % cols) * 146, y: BOARD.y + 12 + Math.floor(i / cols) * 92 };
  }

  private addCard(item: NotebookItem, pos: { x: number; y: number }): void {
    const idx = this.sim.state.notebook.indexOf(item);
    const c = this.add.container(pos.x, pos.y).setDepth(100 + idx);
    const bg = this.add.image(0, 0, 'ui.card').setOrigin(0, 0);
    const kindColor: Record<string, number> = { document: PAL.inkBlue, post: PAL.terminalBg, fiche: PAL.stampRed, letter: PAL.verdigris, map: PAL.brick, song: PAL.gold, finding: PAL.stampGreen, photo: PAL.gold, note: PAL.inkSoft };
    const band = this.add.rectangle(0, 0, CARD_W, 4, kindColor[item.kind] ?? PAL.inkSoft).setOrigin(0, 0);
    // (The card says its own day at the foot: a date in the title is said twice.)
    const title = this.txt(5, 6, this.sim.text(item.title).replace(/\s*\(\d+\.[IVX]+\.\d+\)$/, ''), { face: 'label', size: 4.5, color: PAL.inkSoft, wrap: CARD_W - 10 });
    clampLines(title, 16);
    const sum = this.txt(5, 6 + title.height + 2, this.sim.text(item.summary), { face: 'hand', size: 6, color: PAL.inkBlue, wrap: CARD_W - 10, lineSpacing: -1 });
    // The whole note is on the card when it is opened; here it stops at a word, inside the card.
    clampLines(sum, CARD_H - 4 - sum.y);
    // When: today's notes say so in red pencil; older ones carry their day.
    const isToday = item.day === this.sim.day;
    const date = dayToDate(item.day);
    const when = this.txt(CARD_W - 4, CARD_H - 10, isToday ? 'today' : `${WEEKDAYS[weekdayIndex(date)].slice(0, 3)} ${formatOfficial(date).replace(/\.\d+$/, '')}`, { face: 'hand', size: 5.5, color: isToday ? PAL.stampRed : PAL.inkFaded, align: 'right' }).setOrigin(1, 0);
    const pin = this.add.image(CARD_W / 2, 1, 'ui.pin');
    if (isToday) pin.setTint(0xff8070);
    // The pin is the thread's handle: drag from it to another card.
    const pinZone = this.add.zone(CARD_W / 2 - 8, -5, 16, 12).setOrigin(0, 0).setInteractive({ useHandCursor: true });
    pinZone.on('pointerover', () => pin.setScale(1.4));
    pinZone.on('pointerout', () => pin.setScale(1));
    pinZone.on('pointerdown', (p: Phaser.Input.Pointer) => {
      p.event.stopPropagation();
      this.stringFrom = item.id;
      services.audio.sfx('sfx.string', { volume: 0.35, rate: 1.3 });
    });
    clampLines(sum, CARD_H - 12 - sum.y);
    c.add([bg, band, title, sum, when, pin, pinZone]);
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
      this.justConfirmed = new Set(res.confirmed);
      this.time.delayedCall(250 + res.confirmed.length * 320, () => this.celebrate(res.confirmed));
    } else if (id && a.slots.every((_, i) => this.sim.deduction.fills(a.id)[String(i)])) {
      // Nothing says which are right: only the rule (three answers that hold together become certain).
      toast(this, 'Written in. Three answers that hold together become certain.', 'info', 200);
    }
    // The count under the board follows the sheet (it kept the number from when the board was opened).
    this.statusText?.setText(this.status());
    this.renderSheet();
    this.justConfirmed.clear();
  }

  /** It adds up: the sentences he can now prove, written out whole, with the board's own little music. */
  private celebrate(ids: string[]): void {
    const d = this.sim.deduction;
    const found = ids.map((id) => d.find(id)?.a).filter((a): a is Assertion => !!a);
    const sentence = (a: Assertion) => this.sim.text(a.text).replace(/\[(\d)\]/g, (_, n: string) => d.label(d.fills(a.id)[n] ?? ''));
    const c = this.add.container(0, 0).setDepth(2600);
    const shade = this.add.rectangle(0, 0, 640, 360, 0x000000, 0.6).setOrigin(0, 0).setInteractive();
    c.add(shade);
    const w = 440;
    const body = found.map((a) => this.txt(0, 0, sentence(a), { face: 'hand', size: 8.5, color: PAL.inkBlue, wrap: w - 40, lineSpacing: 1 }));
    const h = 54 + body.reduce((sum, t) => sum + t.height + 8, 0);
    const x = 320 - w / 2,
      y = Math.max(16, 180 - h / 2);
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.35).fillRect(x + 4, y + 4, w, h);
    g.fillStyle(0xf4ecd8, 1).fillRect(x, y, w, h);
    g.lineStyle(1, PAL.ink, 1).strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    for (let ly = y + 34; ly < y + h - 6; ly += 12) g.lineStyle(1, 0x8aa0c0, 0.22).lineBetween(x + 12, ly, x + w - 12, ly);
    c.add(g);
    const head = this.txt(320, y + 10, 'IT ADDS UP', { face: 'label', size: 9, color: PAL.stampRed, align: 'center' }).setOrigin(0.5, 0);
    c.add(head);
    let ty = y + 34;
    body.forEach((t, i) => {
      t.setPosition(x + 20, ty).setAlpha(0);
      ty += t.height + 8;
      c.add(t);
      this.tweens.add({ targets: t, alpha: 1, x: { from: x + 14, to: x + 20 }, delay: 700 + i * 650, duration: 420 });
    });
    const hint = this.txt(320, y + h + 6, 'click to go on', { face: 'hand', size: 6.5, color: PAL.paperLight, align: 'center' }).setOrigin(0.5, 0).setAlpha(0);
    c.add(hint);
    this.tweens.add({ targets: hint, alpha: 0.8, delay: 900 + found.length * 650, duration: 400 });
    c.setAlpha(0);
    this.tweens.add({ targets: c, alpha: 1, duration: 260 });
    services.audio.sfx('sfx.realize', { volume: 0.85 });
    this.overlayKind = 'adds-up';
    this.cameras.main.flash(220, 255, 240, 200, false);
    const reveal = found.flatMap((a) => a.reveal ?? []);
    let ready = false;
    this.time.delayedCall(900 + found.length * 650, () => (ready = true));
    shade.on('pointerup', () => {
      if (!ready) return;
      c.destroy();
      this.overlayKind = null;
      this.statusText?.setText(this.status());
      if (reveal.length) this.reveal(reveal.map((l) => this.sim.text(l)));
    });
  }

  /** One of the story's turns: the room goes, and what it means is said once, slowly. */
  private reveal(lines: string[]): void {
    const c = this.add.container(0, 0).setDepth(2900);
    const black = this.add.rectangle(0, 0, 640, 360, 0x000000, 1).setOrigin(0, 0).setInteractive().setAlpha(0);
    c.add(black);
    services.audio.setDuck(0.25);
    services.audio.sfx('sfx.reveal', { volume: 1 });
    this.overlayKind = 'reveal';
    this.tweens.add({ targets: black, alpha: 1, duration: 900 });
    if (!services.settings.reducedMotion) this.cameras.main.shake(600, 0.004);
    let y = 180 - lines.length * 14;
    lines.forEach((l, i) => {
      const t = this.txt(320, y, l, { face: 'type', size: 10, color: PAL.paperShadow, align: 'center', wrap: 520, lineSpacing: 3 }).setOrigin(0.5, 0).setAlpha(0);
      y += t.height + 12;
      c.add(t);
      this.tweens.add({ targets: t, alpha: 1, delay: 1400 + i * 2200, duration: 1200 });
    });
    let ready = false;
    this.time.delayedCall(1400 + lines.length * 2200, () => {
      ready = true;
      const hint = this.txt(320, 336, 'click', { face: 'hand', size: 6.5, color: PAL.paperShadow, align: 'center' }).setOrigin(0.5, 0).setAlpha(0);
      c.add(hint);
      this.tweens.add({ targets: hint, alpha: 0.6, duration: 600 });
    });
    black.on('pointerup', () => {
      if (!ready) return;
      services.audio.setDuck(1);
      this.overlayKind = null;
      this.tweens.add({ targets: c, alpha: 0, duration: 900, onComplete: () => c.destroy() });
    });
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
  testOverlay(): 'adds-up' | 'reveal' | null {
    return this.overlayKind;
  }
  /** Fill a blank as a player would (through the sheet's own choice), the confirmation moment included. */
  testChoose(id: string, slot: number, ent: string): void {
    const a = this.sim.deduction.find(id)?.a;
    if (a) this.choose(a, slot, ent);
  }
  testCardPos(id: string): { x: number; y: number } | null {
    const c = this.cards.get(id);
    return c ? { x: Math.round(c.x), y: Math.round(c.y) } : null;
  }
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
