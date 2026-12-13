/**
 * The basement archive of the Customs House, after hours. Four cabinets (Grey, Amber, Crimson, Heron),
 * locked sections behind 4-digit codes, drawers of catalogue cards, and a microfiche reader.
 */
import Phaser from 'phaser';
import { RoomScene } from './RoomScene';
import { fitLabel, fitWrapped } from './BaseScene';
import { Coach } from '../ui/Coach';
import { services } from '../app/services';
import { PAL } from '../ui/palette';
import { toast } from '../ui/widgets';
import { renderFiche } from '../ui/FicheView';
import { TUNING } from '../sim/tuning';
import type { Card } from '../content/schemas';
import type { SectionId } from '../sim/archives/archive';
import { t } from '../i18n/i18n';

const SECTIONS: SectionId[] = ['grey', 'amber', 'crimson', 'heron'];
/** Round 15: the brass index tabs on the cabinets, in the order the colours were set; and what they spell. */
const ARCHIVE_TABS = ['K', 'E', 'P', 'T'];
const DRAWER0_WORD = ARCHIVE_TABS.join('');
/** The drawer with no number is found in Act IV. */
const DRAWER0_DAY = 24;

export class ArchiveScene extends RoomScene {
  private coach!: Coach;
  private reader: Phaser.GameObjects.Container | null = null;
  private closeReader: (() => void) | null = null;

  constructor() {
    super('Archive');
  }

  /** Came down from the Customs House after hours (Round 9): back upstairs, not home. */
  private fromNight = false;

  create(data: { open?: { sid: SectionId; drawerId: string }; from?: string } = {}): void {
    this.setupRoom();
    this.reader = null;
    this.closeReader = null;
    const sim = this.sim;
    this.fromNight = data.from === 'AfterHours' || (this.fromNight && !!sim.night && !sim.night.over);
    this.add.image(0, 0, 'bg.archive').setOrigin(0, 0);
    this.setupRoomUI();
    if (!sim.state.flags[`archive:${sim.day}`]) {
      sim.setFlag(`archive:${sim.day}`);
      sim.adjust('fatigue', TUNING.fatigue.archiveVisit, 'late in the archive');
    }
    SECTIONS.forEach((sid, s) => {
      const sec = sim.archive.section(sid);
      const x0 = 20 + s * 150;
      const open = sim.archive.isOpen(sid);
      // Readable on its own bar: dark ink on the grey and amber bars, paper-white on crimson and heron green.
      const onDark = sid === 'crimson' || sid === 'heron';
      // What each cabinet holds, on its bar (Round 14: the colours alone explained nothing).
      fitLabel(this.txt(x0 + 70, 76, `${sid.toUpperCase()} · ${t(`archive.plate.${sid}`)}${open ? '' : ' · LOCKED'}`, { face: 'label', size: 5, color: onDark ? PAL.paperLight : PAL.ink, align: 'center' }).setOrigin(0.5, 0), 128, 8);
      const rims = this.add.graphics();
      // A brass index tab at the bar's left end, a letter on each (Round 15): nothing, until it is something.
      rims.fillStyle(PAL.brass, 1).fillRect(x0 + 2, 72, 9, 11);
      rims.lineStyle(1, PAL.ink, 0.6).strokeRect(x0 + 2.5, 72.5, 8, 10);
      this.txt(x0 + 6.5, 73, ARCHIVE_TABS[s] as string, { face: 'label', size: 5.5, color: PAL.ink, align: 'center' }).setOrigin(0.5, 0);
      sec?.drawers.forEach((d, i) => {
        const dx = x0 + 8 + (i % 4) * 32,
          dy = 90 + Math.floor(i / 4) * 32;
        // A drawer with cards in it: a brass rim and a lit label, so the real ones stand out from the rows.
        rims.lineStyle(1, open ? PAL.brass : PAL.paperDark, open ? 0.9 : 0.5).strokeRect(dx + 0.5, dy + 0.5, 27, 27);
        if (open) rims.fillStyle(PAL.lamp, 0.12).fillRect(dx + 1, dy + 1, 26, 26);
        fitLabel(this.txt(dx + 14, dy + 6, d.label.split('·')[0]!.trim(), { face: 'label', size: 5, color: PAL.ink, align: 'center' }).setOrigin(0.5, 0), 15, 7);
        this.hotspot(dx, dy, 28, 28, d.label, () => this.openDrawer(sid, d.id));
      });
    });
    const back = this.button(560, 314, this.fromNight ? 'Back out ›' : 'Go home ›', () => (this.fromNight && this.sim.night && !this.sim.night.over ? this.goto('AfterHours', { resume: true }, 500) : this.goto('Evening', undefined, 600)), { w: 70, h: 16, size: 8, bg: PAL.sootDark, bgHover: PAL.soot, border: PAL.paperDark, textColor: PAL.paperLight });
    back.container.setDepth(950);
    if (sim.state.archive.canFalsifyLog || sim.state.flags.brannockTaughtLog) {
      const f = this.button(440, 314, 'Retype the access log', () => {
        const n = sim.archive.falsifyLog();
        toast(this, n ? `${n} line(s) retyped in "log hand".` : 'The log is clean.', n ? 'good' : 'info', 290);
      }, { w: 114, h: 16, size: 7, bg: PAL.sootDark, bgHover: PAL.soot, border: PAL.paperDark, textColor: PAL.paperLight });
      f.container.setDepth(950);
    }
    services.audio.ambience('ambience.archive', { fadeMs: 1000 });
    services.audio.stop('music', 1000);
    this.fadeIn(700);

    this.coach = new Coach(this);
    this.time.delayedCall(1000, () => this.coach.offer('archive.intro'));    // What the room is to him changes as he learns what is in it (Round 15).
    this.setCaption(t(`archive.caption.a${Math.min(5, Math.max(1, sim.act))}`));
    const open = data.open;
    if (open) this.time.delayedCall(250, () => this.openDrawer(open.sid, open.drawerId));
    // Brannock's rule, pinned over her chair; and from Act IV, a drawer with no number (Round 15).
    const card = this.add.graphics();
    card.fillStyle(0x000000, 0.3).fillRect(26, 34, 40, 26);
    card.fillStyle(0xe8dcc0, 1).fillRect(24, 32, 40, 26);
    card.fillStyle(PAL.stampRed, 1).fillCircle(44, 33, 1.6);
    card.fillStyle(PAL.inkSoft, 1);
    for (let k = 0; k < 4; k++) card.fillRect(28, 38 + k * 5, 30 - (k % 2) * 8, 1);
    this.hotspot(20, 28, 48, 34, "Brannock's card, pinned by the stair", () => this.showText(t('archive.rule.title'), sim.text(t('archive.rule.text'))));
    if (sim.day >= DRAWER0_DAY) this.drawerZero();
    if (!sim.state.flags.metBrannock && services.content.dialogues.has('brannock.first')) {
      sim.setFlag('metBrannock');
      this.time.delayedCall(800, () => this.runDialogue('brannock.first'));
    } else {
      // Each act, she says one more thing about the room (and by Act V, about herself).
      const id = `brannock.a${Math.min(5, sim.act)}`;
      if (!sim.state.flags[`said:${id}`] && services.content.dialogues.has(id)) {
        sim.setFlag(`said:${id}`);
        this.time.delayedCall(900, () => this.runDialogue(id));
      }
    }
  }

  /** A card of text in the modal slot. */
  private showText(title: string, body: string): void {
    const m = this.modalPanel(130, 70, 380, 200, 0xece4d0);
    m.container.add(this.txt(146, 82, title.toUpperCase(), { face: 'label', size: 6, color: PAL.stampRed }));
    const b = this.txt(146, 98, body, { face: 'hand', size: 8.5, color: PAL.ink, wrap: 348, lineSpacing: 3 });
    fitWrapped(b, body, { x: 146, y: 98, w: 348, h: 160 });
    m.container.add(b);
  }

  /**
   * Drawer 0 (Round 15): low in the plinth under the Heron cabinet, no number, a ring of letters for a lock. The
   * letters are on the cabinets' tabs, in the order the colours were set; Brannock's card says how to read them.
   */
  private drawerZero(): void {
    const sim = this.sim;
    const g = this.add.graphics();
    g.fillStyle(0x2a1c12, 1).fillRect(470, 292, 96, 16);
    g.fillStyle(0x5a3e26, 1).fillRect(474, 294, 88, 12);
    g.lineStyle(1, PAL.brass, 0.9).strokeRect(474.5, 294.5, 87, 11);
    g.fillStyle(PAL.brass, 1).fillRect(512, 298, 12, 3);
    for (let k = 0; k < 4; k++) g.fillStyle(PAL.steel, 1).fillCircle(540 + k * 5, 300, 1.6);
    this.hotspot(468, 290, 100, 20, sim.state.flags.archiveDrawer0 ? 'Drawer 0: the first copy' : 'A drawer with no number', () => (sim.state.flags.archiveDrawer0 ? this.readFirstCopy() : this.ringsLock()));
  }

  private ringsLock(): void {
    const sim = this.sim;
    const rings = ['A', 'A', 'A', 'A'];
    const m = this.modalPanel(180, 90, 280, 160, 0xe8dcc0);
    m.container.add(this.txt(196, 100, t('archive.drawer0.title').toUpperCase(), { face: 'label', size: 6, color: PAL.stampRed }));
    m.container.add(this.txt(196, 114, t('archive.drawer0.lock'), { face: 'ui', size: 7, color: PAL.ink, wrap: 248 }));
    const labels: Phaser.GameObjects.Text[] = [];
    rings.forEach((_, i) => {
      const x = 236 + i * 44;
      const b = this.button(x, 150, 'A', () => {
        rings[i] = String.fromCharCode(((rings[i]!.charCodeAt(0) - 65 + 1) % 26) + 65);
        labels[i]?.setText(rings[i]!);
        services.audio.sfx('sfx.keypad', { volume: 0.4, rate: 1.4 });
      }, { w: 34, h: 30, size: 14, face: 'label', bg: PAL.brass, bgHover: PAL.lamp, border: PAL.ink });
      labels.push(b.label);
      m.container.add(b.container);
    });
    m.container.add(this.txt(320, 186, t('archive.drawer0.hint'), { face: 'ui', size: 5.5, color: PAL.inkSoft, align: 'center' }).setOrigin(0.5, 0));
    const tryIt = this.button(260, 204, t('archive.drawer0.try'), () => {
      if (rings.join('') === DRAWER0_WORD) {
        m.close();
        sim.setFlag('archiveDrawer0');
        sim.learn(['district.upper', 'clue.first-ledger']);
        sim.addNote({ id: 'archive:drawer0', kind: 'note', title: sim.text(t('archive.drawer0.noteTitle')), summary: sim.text(t('archive.drawer0.note')), day: sim.day, entities: ['district.upper', 'clue.first-ledger'] });
        services.audio.sfx('sfx.drawer_open', { volume: 0.8, rate: 0.8 });
        this.readFirstCopy(() => services.content.dialogues.has('brannock.drawer0') && this.runDialogue('brannock.drawer0'));
      } else {
        // A wrong try is heard, and the log takes a line.
        sim.adjust('scrutiny', 1, 'a lock tried in the Archive');
        toast(this, t('archive.drawer0.wrong'), 'bad', 230);
      }
    }, { w: 120, h: 18, size: 7, face: 'label', bg: PAL.paper, bgHover: PAL.paperLight, border: PAL.ink });
    m.container.add(tryIt.container);
  }

  private readFirstCopy(then?: () => void): void {
    const sim = this.sim;
    const m = this.modalPanel(110, 40, 420, 270, 0xeae0c6);
    m.container.add(this.txt(126, 50, sim.text(t('archive.firstCopy.title')).toUpperCase(), { face: 'label', size: 6.5, color: PAL.stampRed }));
    const body = sim.text(t('archive.firstCopy.text'));
    const b = this.txt(126, 68, body, { face: 'hand', size: 8.5, color: 0x3a2a1a, wrap: 388, lineSpacing: 3 });
    fitWrapped(b, body, { x: 126, y: 68, w: 388, h: 228 });
    m.container.add(b);
    if (then) this.time.delayedCall(400, () => m.container.once('destroy', then));
  }

  private openDrawer(sid: SectionId, drawerId: string): void {
    const sim = this.sim;
    if (!sim.archive.isOpen(sid)) return this.keypad(sid, drawerId);
    sim.archive.openDrawer(sid, drawerId);
    services.audio.sfx('sfx.drawer_open', { volume: 0.7 });
    const cards = sim.archive.cards(sid, drawerId);
    const drawer = sim.archive.section(sid)?.drawers.find((d) => d.id === drawerId);
    const m = this.modalPanel(90, 50, 460, 250, 0xe8dcc0);
    m.container.add(this.txt(100, 58, drawer?.label.toUpperCase() ?? '', { face: 'label', size: 6, color: PAL.stampRed }));
    if (!sim.archive.isAuthorized(sid)) m.container.add(this.txt(540, 58, 'access logged', { face: 'label', size: 5, color: PAL.stampRed, align: 'right' }).setOrigin(1, 0));
    if (!cards.length) m.container.add(this.txt(100, 80, 'Empty but for dust.', { face: 'hand', size: 8, color: PAL.inkSoft }));
    cards.forEach((card, i) => {
      const y = 74 + i * 34;
      const g = this.add.graphics();
      g.fillStyle(0xf0e8d4, 1).fillRect(100, y, 440, 30);
      g.lineStyle(1, PAL.stampRed, 0.6).lineBetween(104, y + 9.5, 536, y + 9.5);
      g.lineStyle(1, PAL.paperShadow, 1).strokeRect(100.5, y + 0.5, 439, 29);
      m.container.add(g);
      const seen = sim.state.archive.fichesViewed.includes(card.id);
      m.container.add(this.txt(106, y + 1, card.ref, { face: 'label', size: 5, color: PAL.inkSoft }));
      m.container.add(this.txt(106, y + 12, sim.text(card.title), { face: 'type', size: 7, color: seen ? PAL.inkSoft : PAL.ink }));
      const zone = this.add.zone(100, y, 440, 30).setOrigin(0, 0).setInteractive({ useHandCursor: true });
      zone.on('pointerup', () => {
        m.close();
        this.openReader(card, () => this.openDrawer(sid, drawerId));
      });
      m.container.add(zone);
    });
  }

  private keypad(sid: SectionId, drawerId: string): void {
    let code = '';
    const m = this.modalPanel(230, 90, 180, 190, PAL.steelDark);
    const c = m.container;
    c.add(this.txt(320, 98, `${sid.toUpperCase()} CABINET`, { face: 'label', size: 6, color: PAL.paperLight, align: 'center' }).setOrigin(0.5, 0));
    const display = this.txt(320, 114, '_ _ _ _', { face: 'terminal', size: 14, color: PAL.lamp, align: 'center' }).setOrigin(0.5, 0);
    c.add(display);
    const press = (k: string) => {
      services.audio.sfx('sfx.keypad', { volume: 0.6, rate: 0.9 + Math.random() * 0.2 });
      if (k === 'C') code = '';
      else if (code.length < 4) code += k;
      display.setText((code + '____').slice(0, 4).split('').join(' '));
      if (code.length === 4) {
        const ok = this.sim.archive.tryCode(sid, code);
        if (ok) {
          services.audio.sfx('sfx.drawer_open', { volume: 0.8 });
          m.close();
          toast(this, `The ${sid} cabinet opens.`, 'good', 60);
          // The restart redraws the cabinet unlocked; the drawer that was asked for opens in the new scene
          // (a timer set here would die with this one).
          this.scene.restart({ open: { sid, drawerId } });
        } else {
          services.audio.sfx('sfx.wrong', { volume: 0.5 });
          this.time.delayedCall(300, () => {
            code = '';
            display.setText('_ _ _ _');
          });
        }
      }
    };
    ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0'].forEach((k, i) => {
      const b = this.button(262 + (i % 3) * 40, 138 + Math.floor(i / 3) * 30, k, () => press(k), { w: 36, h: 26, size: 10, face: 'terminal', bg: PAL.soot, bgHover: PAL.sootLight, border: PAL.paperDark, textColor: PAL.paperLight });
      c.add(b.container);
    });
    const handler = (e: KeyboardEvent) => {
      if (/^[0-9]$/.test(e.key)) press(e.key);
      if (e.key === 'Backspace') press('C');
    };
    this.input.keyboard?.on('keydown', handler);
    c.once(Phaser.GameObjects.Events.DESTROY, () => this.input.keyboard?.off('keydown', handler));
  }

  openReader(card: Card, back?: () => void): void {
    const sim = this.sim;
    sim.archive.viewCard(card);
    this.reader?.destroy();
    const c = this.add.container(0, 0).setDepth(2500);
    c.add(this.add.image(0, 0, 'bg.fiche_reader').setOrigin(0, 0).setInteractive());
    const view = this.add.container(0, 0);
    const content = renderFiche(this, card.fiche, 60, 34, 520, { dark: true });
    view.add(content);
    const mask = this.make.graphics({}).fillRect(52, 26, 536, 276);
    view.setMask(mask.createGeometryMask());
    c.add(view);
    let zoom = 1;
    let panX = 0,
      panY = 0;
    const apply = () => {
      content.setScale(zoom);
      content.setPosition(60 + panX, 34 + panY);
    };
    const zone = this.add.zone(52, 26, 536, 276).setOrigin(0, 0).setInteractive({ draggable: true });
    this.input.setDraggable(zone);
    let start = { x: 0, y: 0, px: 0, py: 0 };
    zone.on('dragstart', (p: Phaser.Input.Pointer) => (start = { x: p.worldX, y: p.worldY, px: panX, py: panY }));
    zone.on('drag', (p: Phaser.Input.Pointer) => {
      panX = start.px + (p.worldX - start.x);
      panY = start.py + (p.worldY - start.y);
      apply();
    });
    c.add(zone);
    const wheel = (_p: unknown, _o: unknown, _dx: number, dy: number) => {
      if (!this.reader) return;
      zoom = Phaser.Math.Clamp(zoom * (dy > 0 ? 0.9 : 1.1), 0.6, 3);
      apply();
    };
    this.input.on('wheel', wheel);
    const btn = (x: number, label: string, fn: () => void, w = 60) => {
      const b = this.button(x, 312, label, fn, { w, h: 14, size: 7, face: 'label', bg: PAL.steelDark, bgHover: PAL.steel, border: PAL.paperDark, textColor: PAL.paperLight });
      c.add(b.container);
      return b;
    };
    btn(60, 'Zoom +', () => ((zoom = Math.min(3, zoom * 1.25)), apply()));
    btn(124, 'Zoom −', () => ((zoom = Math.max(0.6, zoom / 1.25)), apply()));
    const noted = sim.state.notebook.some((n) => n.id === `fiche:${card.id}`);
    const note = btn(410, noted ? 'Copied' : 'Copy into notebook', () => {
      if (sim.addNote(sim.archive.noteFor(card))) toast(this, 'Copied into your notebook.', 'good', 200);
      note.setDisabled(true);
    }, 110);
    if (noted) note.setDisabled(true);
    const close = () => {
      this.input.off('wheel', wheel);
      c.destroy();
      this.reader = null;
      this.closeReader = null;
      back?.();
    };
    btn(526, 'Close', close);
    this.closeReader = close;
    services.audio.sfx('sfx.uv_hum', { volume: 0.3 });
    this.reader = c;
  }

  /** ESC closes the fiche reader (back to its drawer) before it opens the pause menu. */
  protected override escapeOverlay(): boolean {
    if (!this.closeReader) return false;
    this.closeReader();
    return true;
  }

  /** Test hook */
  testRead(cardId: string): void {
    const card = services.content.cardById.get(cardId);
    if (card) this.openReader(card);
  }
}
