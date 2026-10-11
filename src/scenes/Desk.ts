/**
 * The desk: the Papers, Please layer. Booth window above, desk below. Petitioners, papers, stamps,
 * inspection (click two entries; a discrepancy is strung in red), questioning, the Ledger terminal,
 * the rulebook, the telephone, the clock and the quota. Papers can be folded and tidied away.
 */
import Phaser from 'phaser';
import { BaseScene, type UIButton } from './BaseScene';
import { services } from '../app/services';
import { newSession } from '../app/flow';
import { defaultFamily } from '../sim/state';
import type { Game } from '../sim/game';
import type { Shift, StampResult } from '../sim/shift/shift';
import type { Case, Doc, Stamp, StampMark } from '../sim/cases/types';
import type { XRef, XResult } from '../sim/cases/crossref';
import { DocumentView, FOLD_H, FOLD_W } from '../ui/DocumentView';
import { RulebookPanel } from '../ui/RulebookPanel';
import { TerminalPanel } from '../ui/TerminalPanel';
import { DialogueBox, playDialogue } from '../ui/DialogueBox';
import { makePortrait } from '../ui/portrait';
import { toast } from '../ui/widgets';
import { PAL, hex } from '../ui/palette';
import { TUNING } from '../sim/tuning';
import { MONTHS, WEEKDAYS, weekdayIndex, formatClock, formatOfficial } from '../sim/calendar/calendar';
import { docType } from '../sim/cases/analyze';
import { DeskTools, type DeskHost } from '../ui/DeskTools';
import { Coach } from '../ui/Coach';

type DeskState = 'intro' | 'idle' | 'arriving' | 'serving' | 'leaving' | 'closing' | 'report';

const STAMP_ORDER: Stamp[] = ['APPROVE', 'AMEND', 'REJECT', 'REFER', 'SEAL', 'HERON'];
const STAMP_FRAME: Record<Stamp, number> = { APPROVE: 0, AMEND: 1, REJECT: 2, REFER: 3, SEAL: 4, HERON: 5 };
const RACK_X = 458;
const RACK_Y = 320;

/** A discrepancy strung between two things on the desk (or one, for a missing seal). */
interface Link {
  a: XRef;
  b: XRef | null;
  findingId: string;
}

export class DeskScene extends BaseScene implements DeskHost {
  sim!: Game;
  shift!: Shift;
  private deskState: DeskState = 'intro';
  private docViews = new Map<string, DocumentView>();
  private topDepth = 100;
  private clockG!: Phaser.GameObjects.Graphics;
  private tallyText!: Phaser.GameObjects.Text;
  private timeText!: Phaser.GameObjects.Text;
  private portrait: Phaser.GameObjects.Container | null = null;
  private speech!: Phaser.GameObjects.Text;
  private speechBg!: Phaser.GameObjects.Graphics;
  private askBtn: UIButton | null = null;
  private questionBtn: UIButton | null = null;
  // inspect mode
  private crossRefOn = false;
  private pending: XRef | null = null;
  private links = new Map<string, Link[]>();
  private linkG!: Phaser.GameObjects.Graphics;
  private inspectTint!: Phaser.GameObjects.Rectangle;
  private compareBtn!: UIButton;
  private findingsText!: Phaser.GameObjects.Text;
  private ruleChip: Phaser.GameObjects.Container | null = null;
  // stamps
  private heldStamp: Stamp | null = null;
  private stampCursor: Phaser.GameObjects.Container | null = null;
  private stampImg: Phaser.GameObjects.Image | null = null;
  private stampShadow: Phaser.GameObjects.Ellipse | null = null;
  private pressing = false;
  private rackStamps = new Map<Stamp, Phaser.GameObjects.Image>();
  // misc
  private overlay: { close(): void } | null = null;
  private dialogue: DialogueBox | null = null;
  private phone!: Phaser.GameObjects.Image;
  private phoneRinging = false;
  private ringTimer = 0;
  private realAccum = 0;
  private bellRung = false;
  private tutorialCard: Phaser.GameObjects.Container | null = null;
  private truthText: Phaser.GameObjects.Text | null = null;
  private dragMoved = false;
  private ledgerSlipOffset = 0;
  private envelope: Phaser.GameObjects.Container | null = null;
  private hoverTabView: DocumentView | null = null;
  tools!: DeskTools;
  coach!: Coach;

  constructor() {
    super('Desk');
  }

  create(): void {
    this.setupScene();
    this.deskState = 'intro';
    this.docViews.clear();
    this.links.clear();
    this.pending = null;
    this.crossRefOn = false;
    this.heldStamp = null;
    this.pressing = false;
    this.overlay = null;
    this.dialogue = null;
    this.bellRung = false;
    this.phoneRinging = false;
    this.envelope = null;
    this.rackStamps.clear();
    if (!services.session) newSession(defaultFamily(), 'DEVSEED1');
    this.sim = services.session as Game;
    this.sim.beginDay(); // idempotent: applies the day's unlocks, mail and scheduled capsules once
    this.shift = this.sim.shift && this.sim.shift.plan.day === this.sim.day && !this.sim.shift.ended ? this.sim.shift : this.sim.startShift();

    this.add.image(0, 0, 'desk.booth').setOrigin(0, 0);
    this.add.image(0, 144, 'desk.surface').setOrigin(0, 0);
    this.coach = new Coach(this);
    this.buildBooth();
    this.buildDesk();
    this.buildStamps();
    this.buildInput();
    this.tools = new DeskTools(this);
    this.tools.build();
    this.linkG = this.add.graphics().setDepth(7600);
    this.inspectTint = this.add.rectangle(0, 0, 640, 360, PAL.highlight, 0.06).setOrigin(0, 0).setDepth(7500).setVisible(false);
    // Whatever came up the tube overnight is waiting in the basket.
    this.tools.tick(this.shift.clock);
    // Papers left on the desk for today.
    this.shift.plan.deskDocs.forEach((d, i) => {
      if (!this.shift.references.get('')?.some((r) => r.id === d.id)) this.shift.receive(d, true);
      this.placeDoc({ ...d, reference: true, persistent: true }, 156 + i * 150, 150 + i * 12, false);
    });

    services.audio.stop('music', 1500);
    services.audio.ambience('ambience.office', { fadeMs: 1200 });
    this.fadeIn(600);
    this.updateClock();

    const intro = this.shift.plan.script?.shiftIntro;
    if (intro && this.shift.processed === 0 && !this.sim.state.flags[`seen:${intro}`]) {
      this.sim.setFlag(`seen:${intro}`);
      this.time.delayedCall(700, () => this.runDialogue(intro, undefined, () => this.toIdle()));
    } else this.toIdle();
  }

  // ------------------------------------------------------------------ building

  private buildBooth(): void {
    // Calendar
    const d = this.shift.plan.date;
    this.txt(460, 16, MONTHS[d.m - 1]!.toUpperCase(), { face: 'label', size: 5, color: PAL.paperLight, align: 'center' }).setOrigin(0.5, 0);
    this.txt(460, 30, String(d.d), { face: 'stone', size: 20, color: PAL.ink, align: 'center', bold: true, fixedFace: true }).setOrigin(0.5, 0);
    this.txt(460, 60, `${WEEKDAYS[weekdayIndex(d)]}\n${formatOfficial(d)}`, { face: 'type', size: 5, color: PAL.inkSoft, align: 'center' }).setOrigin(0.5, 0);
    const cal = this.add.zone(434, 14, 52, 64).setOrigin(0, 0).setInteractive({ useHandCursor: true });
    cal.on('pointerup', () => {
      if (this.crossRefOn) this.inspectClick({ kind: 'calendar' });
    });
    this.coach.anchor('calendar', 434, 14, 52, 64);
    this.calendarMarker = this.add.graphics();
    // Clock
    this.clockG = this.add.graphics();
    this.timeText = this.txt(392, 68, '', { face: 'label', size: 5, color: PAL.ink, align: 'center' }).setOrigin(0.5, 0);
    this.coach.anchor('clock', 370, 18, 46, 60);
    // Quota tally on the notice board
    this.tallyText = this.txt(512, 21, '', { face: 'hand', size: 7, color: PAL.ink, wrap: 30 });
    this.coach.anchor('quota', 504, 14, 60, 50);
    // Speech
    this.speechBg = this.add.graphics();
    this.speech = this.txt(220, 18, '', { face: 'ui', size: 7, color: PAL.ink, wrap: 104, lineSpacing: 1 });
    this.speech.setDepth(50);
    this.speechBg.setDepth(49);
    this.coach.anchor('window', 20, 10, 320, 110);
    const face = this.add.zone(136, 40, 72, 80).setOrigin(0, 0).setInteractive({ useHandCursor: false });
    face.on('pointerup', () => {
      if (this.crossRefOn && this.shift.current?.petitioner && this.deskState === 'serving') this.inspectClick({ kind: 'face' });
    });
    this.faceMarker = this.add.graphics().setDepth(40);
    // The bell on the counter: call the next petitioner.
    const bell = this.add.graphics();
    bell.fillStyle(PAL.brass, 1).fillEllipse(306, 133, 18, 8).fillRect(304, 126, 4, 4);
    bell.fillStyle(PAL.woodDark, 1).fillRect(296, 136, 20, 3);
    const bellZone = this.add.zone(290, 122, 34, 20).setOrigin(0, 0).setInteractive({ useHandCursor: true });
    bellZone.on('pointerup', () => this.callNext());
    this.bellLabel = this.txt(262, 128, 'NEXT', { face: 'label', size: 5, color: PAL.paperLight });
    this.coach.anchor('bell', 258, 120, 66, 24);
  }

  private calendarMarker!: Phaser.GameObjects.Graphics;
  private faceMarker!: Phaser.GameObjects.Graphics;
  private bellLabel!: Phaser.GameObjects.Text;

  private buildDesk(): void {
    // Rulebook
    if (this.sim.hasTool('rulebook')) {
      const binder = this.add.image(12, 156, 'desk.binder_closed').setOrigin(0, 0).setInteractive({ useHandCursor: true });
      binder.on('pointerup', () => this.openRulebook());
      this.txt(47, 244, 'RULES (B)', { face: 'label', size: 5, color: PAL.paperLight, align: 'center' }).setOrigin(0.5, 0);
      this.coach.anchor('rulebook', 10, 154, 76, 100);
    }
    const K = services.settings.keys;
    // Inspect
    this.compareBtn = this.button(10, 256, `INSPECT (${K.crossRef})`, () => this.toggleCrossRef(), { w: 74, h: 14, size: 6, face: 'label', bg: PAL.woodDark, bgHover: PAL.wood, border: PAL.brass, textColor: PAL.paperLight });
    this.compareBtn.container.setVisible(this.sim.hasTool('crossref'));
    this.coach.anchor('inspect', 8, 254, 78, 18);
    // Tidy: fold everything but the request and stack it.
    this.button(10, 274, `TIDY (${K.tidy})`, () => this.tidy(), { w: 74, h: 14, size: 6, face: 'label', bg: PAL.woodDark, bgHover: PAL.wood, border: PAL.brass, textColor: PAL.paperLight });
    this.coach.anchor('tidy', 8, 272, 78, 18);
    // Phone
    this.phone = this.add.image(14, 296, 'desk.phone').setOrigin(0, 0).setInteractive({ useHandCursor: true });
    this.phone.on('pointerup', () => this.answerPhone());
    this.phone.setVisible(this.sim.hasTool('phone') || !!this.shift.plan.script?.calls.length);
    this.coach.anchor('phone', 12, 294, 66, 50);
    // Terminal
    if (this.sim.hasTool('terminal')) {
      const term = this.add.image(500, 150, 'desk.terminal').setOrigin(0, 0).setInteractive({ useHandCursor: true });
      term.on('pointerup', () => this.openTerminal());
      this.txt(566, 170, `CIVIC\nLEDGER\n\n(${K.terminal})`, { face: 'terminal', size: 8, color: PAL.terminalGreen, align: 'center' }).setOrigin(0.5, 0);
      this.coach.anchor('terminal', 498, 148, 138, 104);
    }
    // Findings pad
    const g = this.add.graphics();
    g.fillStyle(PAL.paperLight, 1).fillRect(488, 254, 146, 58);
    g.lineStyle(1, PAL.paperDark, 1).strokeRect(488.5, 254.5, 145, 57);
    this.txt(492, 256, 'DISCREPANCIES', { face: 'label', size: 5, color: PAL.stampRed });
    this.findingsText = this.txt(492, 264, '', { face: 'hand', size: 5.5, color: PAL.inkBlue, wrap: 138, lineSpacing: 0 });
    this.coach.anchor('findings', 486, 252, 150, 62);
    this.coach.anchor('papers', 148, 146, 340, 212);
    // Debug truth
    if (__DEV_TOOLS__) {
      this.truthText = this.txt(160, 148, '', { face: 'terminal', size: 7, color: 0xff6060 }).setDepth(9000);
      this.truthText.setBackgroundColor('#000000aa');
    }
  }

  private buildStamps(): void {
    this.add.image(450, 318, 'desk.stamp_rack').setOrigin(0, 0);
    const available: Stamp[] = ['APPROVE', 'AMEND', 'REJECT', 'REFER'];
    if (this.sim.hasTool('seal')) available.push('SEAL');
    if (this.sim.hasTool('heron') || this.sim.state.act5.heronStamp) available.push('HERON');
    available.forEach((s, i) => {
      const x = RACK_X + i * 29;
      const img = this.add.image(x, RACK_Y, 'desk.stamps', STAMP_FRAME[s]).setOrigin(0, 0).setInteractive({ useHandCursor: true });
      img.on('pointerdown', (p: Phaser.Input.Pointer) => {
        p.event.stopPropagation();
        if (this.heldStamp === s) this.dropStamp();
        else this.pickStamp(s);
      });
      // Lift a little on hover, like a hand closing on the handle.
      img.on('pointerover', () => this.heldStamp !== s && this.tweens.add({ targets: img, y: RACK_Y - 3, duration: 80 }));
      img.on('pointerout', () => this.tweens.add({ targets: img, y: RACK_Y, duration: 80 }));
      this.rackStamps.set(s, img);
      const label = this.txt(x + 14, 352, String(STAMP_ORDER.indexOf(s) + 1), { face: 'label', size: 5, color: PAL.paperShadow, align: 'center' });
      label.setOrigin(0.5, 0);
    });
    this.txt(450, 308, 'STAMPS', { face: 'label', size: 5, color: PAL.paperShadow });
    this.coach.anchor('stamps', 448, 306, 32 + available.length * 29, 54);
  }

  private buildInput(): void {
    const kb = this.input.keyboard;
    if (!kb) return;
    const K = services.settings.keys;
    kb.on(`keydown-${K.crossRef}`, (e: KeyboardEvent) => {
      e.preventDefault();
      if (this.sim.hasTool('crossref') && !this.overlay) this.toggleCrossRef();
    });
    kb.on(`keydown-${K.next}`, () => {
      if (!this.dialogue && !this.overlay && !this.coach.blocking) this.callNext();
    });
    kb.on(`keydown-${K.confirm}`, () => {
      if (this.overlay || this.dialogue) return;
      if (this.heldStamp) {
        // Keyboard play: a held stamp goes on the request form.
        const v = this.requestView();
        if (v) this.press(v, v.dw / 2, v.dh * 0.6);
      }
    });
    kb.on(`keydown-${K.question}`, () => !this.overlay && !this.dialogue && this.question());
    kb.on(`keydown-${K.fold}`, () => {
      if (this.overlay || this.dialogue) return;
      const p = this.input.activePointer;
      const v = this.topDocAt(p.worldX, p.worldY);
      if (v) this.toggleFold(v);
    });
    kb.on(`keydown-${K.tidy}`, () => !this.overlay && !this.dialogue && this.tidy());
    kb.on(`keydown-${K.rulebook}`, () => !this.overlay && !this.dialogue && this.openRulebook());
    kb.on(`keydown-${K.terminal}`, () => !this.overlay && !this.dialogue && this.openTerminal());
    kb.on(`keydown-${K.pause}`, () => {
      if (this.heldStamp) this.dropStamp();
      else if (this.overlay) this.overlay.close();
      else if (this.pending) this.clearPending();
      else if (this.crossRefOn) this.toggleCrossRef();
    });
    const stampKeys: [string, Stamp][] = [[K.stampApprove, 'APPROVE'], [K.stampAmend, 'AMEND'], [K.stampReject, 'REJECT'], [K.stampRefer, 'REFER'], [K.stampSeal, 'SEAL'], ['SIX', 'HERON']];
    for (const [k, s] of stampKeys) kb.on(`keydown-${k}`, () => !this.overlay && !this.dialogue && this.rackStamps.has(s) && this.pickStamp(s));
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (this.crossRefOn) this.hoverFields(p.worldX, p.worldY);
      this.hoverFoldTab(p.worldX, p.worldY);
    });
    this.input.on('pointerdown', (p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      if (p.rightButtonDown()) {
        if (this.heldStamp) this.dropStamp();
        else {
          const v = this.topDocAt(p.worldX, p.worldY);
          if (v && !this.overlay && !this.dialogue) this.toggleFold(v);
        }
        return;
      }
      // A stamp brought down on bare wood: a thump, nothing more.
      if (this.heldStamp && !this.pressing && over.length === 0 && p.worldY > 144) this.thump(p.worldX, p.worldY);
    });
    this.input.mouse?.disableContextMenu();
  }

  protected override wantsTabForFocus(): boolean {
    return false;
  }

  // ------------------------------------------------------------------ flow

  private toIdle(): void {
    this.deskState = 'idle';
    this.speech.setText('');
    this.speechBg.clear();
    this.refreshTally();
    if (this.shift.over) this.endOfDay();
    else if (this.shift.processed === 0) this.say('(Ring the bell or press SPACE to call the next in the queue.)', true);
    this.coach.offer('desk.basics');
  }

  private callNext(): void {
    if (this.deskState !== 'idle' || this.dialogue || this.overlay) return;
    if (this.shift.over) return this.endOfDay();
    const c = this.shift.next();
    if (!c) return this.endOfDay();
    this.deskState = 'arriving';
    this.coach.event('bell');
    services.audio.sfx('sfx.footsteps', { volume: 0.5 });
    if (c.petitioner) {
      this.portrait = makePortrait(this, 140, 122, c.petitioner.portrait as never, c.petitioner.portraitKey);
      this.portrait.setDepth(5);
      // Behind the counter edge: mask by depth ordering; slide up into view.
      this.tweens.add({ targets: this.portrait, y: 42, duration: 700, ease: 'Sine.easeOut', onComplete: () => this.arrive(c) });
    } else this.arrive(c);
  }

  private arrive(c: Case): void {
    this.deskState = 'serving';
    if (c.petitioner) {
      this.say([c.petitioner.greet, c.petitioner.purpose, c.petitioner.bribe ? c.petitioner.bribeLine : ''].filter(Boolean).join(' '));
      this.askBtn?.container.destroy();
      if (c.petitioner.ask.length) {
        this.askBtn = this.button(222, 104, 'ASK', () => this.ask(c), { w: 30, h: 12, size: 6, face: 'label', bg: PAL.paper, bgHover: PAL.paperLight, border: PAL.ink });
      }
      if (c.petitioner.bribe) this.showEnvelope(c.petitioner.bribe);
    }
    services.audio.sfx('sfx.paper_slide', { volume: 0.8 });
    // Request form on the left; supporting papers fanned on the right, smallest on top.
    const req = c.docs.find((d) => d.type.startsWith('form_')) ?? c.docs[0];
    const rest = c.docs.filter((d) => d !== req).sort((a, b) => this.area(b) - this.area(a));
    if (req) this.placeDoc(req, 150, 148, true);
    rest.forEach((d, i) => this.placeDoc(d, 318 + i * 10, 150 + i * 46, true));
    if (c.tutorial.length) this.showTutorial(c.tutorial);
    this.refreshFindings();
    this.refreshQuestion();
    this.refreshTruth();
    this.time.delayedCall(500, () => this.coach.offer(this.shift.processed === 0 && this.sim.day === 1 ? 'desk.first-case' : 'desk.inspect'));
  }

  private area(d: Doc): number {
    const t = docType(services.content, d);
    const img = t ? (this.textures.get(t.stock).getSourceImage() as HTMLImageElement) : null;
    return img ? img.width * img.height : 0;
  }

  private ask(c: Case): void {
    const line = c.petitioner?.ask.shift();
    if (line) this.say(line);
    if (!c.petitioner?.ask.length) this.askBtn?.setDisabled(true);
    this.shift.tick(2);
  }

  private say(text: string, aside = false): void {
    this.speech.setText(text);
    this.speech.setFontStyle(aside ? 'italic' : 'normal');
    this.speechBg.clear();
    if (!text) return;
    const w = 112,
      h = Math.min(100, this.speech.height + 8);
    this.speechBg.fillStyle(aside ? PAL.sootDark : PAL.paperLight, aside ? 0.7 : 0.95).fillRect(216, 14, w, h);
    this.speechBg.lineStyle(1, PAL.ink, aside ? 0 : 1).strokeRect(216.5, 14.5, w - 1, h - 1);
    if (!aside) this.speechBg.fillStyle(PAL.paperLight, 0.95).fillTriangle(216, 30, 216, 38, 208, 34);
    this.speech.setColor(aside ? '#e6dcc4' : '#2a2e3a');
  }

  private placeDoc(d: Doc, x: number, y: number, fromCounter: boolean): DocumentView {
    const fatigue = Math.max(0, (this.sim.state.meters.fatigue - TUNING.fatigue.blurThreshold) / 40);
    const v = new DocumentView(this, fromCounter ? 172 : x, fromCounter ? 118 : y, d, docType(services.content, d), { fatigueBlur: fatigue });
    v.setDepth(++this.topDepth);
    this.docViews.set(d.id, v);
    this.makeDraggable(v);
    if (fromCounter) {
      v.setScale(0.4).setAlpha(0.2);
      this.tweens.add({ targets: v, x, y, scale: 1, alpha: 1, duration: 420, ease: 'Cubic.easeOut' });
    }
    v.setCrossRef(this.crossRefOn, services.settings.colorblindPatterns);
    return v;
  }

  private requestView(): DocumentView | undefined {
    const c = this.shift.current;
    const form = c?.docs.find((d) => d.type.startsWith('form_')) ?? c?.docs[0];
    return form ? this.docViews.get(form.id) : undefined;
  }

  private makeDraggable(v: DocumentView): void {
    v.setInteractive(new Phaser.Geom.Rectangle(0, 0, v.dw, v.dh), Phaser.Geom.Rectangle.Contains);
    this.input.setDraggable(v);
    v.on('pointerdown', (p: Phaser.Input.Pointer) => {
      this.dragMoved = false;
      if (p.rightButtonDown()) return;
      // A held stamp comes down on the paper.
      if (this.heldStamp && !this.pressing) {
        this.press(v, p.worldX - v.x, p.worldY - v.y);
        return;
      }
      v.setDepth(++this.topDepth);
    });
    v.on('dragstart', () => {
      if (this.heldStamp || this.pressing) return;
      services.audio.sfx('sfx.paper', { volume: 0.5, rate: 0.9 + Math.random() * 0.2 });
      v.setLifted(true);
    });
    v.on('drag', (_p: Phaser.Input.Pointer, dx: number, dy: number) => {
      if (this.heldStamp || this.pressing) return;
      if (Math.abs(dx - v.x) + Math.abs(dy - v.y) > 1) this.dragMoved = true;
      v.setPosition(Phaser.Math.Clamp(dx, -v.vw + 30, 610), Phaser.Math.Clamp(dy, 0, 340));
    });
    v.on('dragend', () => {
      v.setLifted(false);
      if (this.dragMoved) services.audio.sfx('sfx.paper_slide', { volume: 0.25 });
    });
    v.on('pointerup', (p: Phaser.Input.Pointer) => {
      if (this.dragMoved || this.heldStamp || this.pressing || p.rightButtonReleased()) return;
      const lx = p.worldX - v.x,
        ly = p.worldY - v.y;
      // Folding: the dog-ear folds; a folded paper opens on a click.
      if (v.isFoldTab(lx, ly) || v.folded) {
        this.toggleFold(v);
        return;
      }
      if (this.tools.mode === 'magnifier') {
        const f = v.fieldAt(lx, ly);
        if (f && v.doc.overwritten?.[f]) this.resolve([{ kind: 'field', docId: v.doc.id, field: f }]);
        return;
      }
      if (this.tools.mode && this.tools.click(v)) return;
      if (this.crossRefOn) {
        const f = v.fieldAt(lx, ly);
        if (f) this.inspectClick({ kind: 'field', docId: v.doc.id, field: f });
      }
    });
  }

  // ------------------------------------------------------------------ folding

  private toggleFold(v: DocumentView): void {
    if (this.heldStamp) return;
    v.fold(!v.folded);
    v.setDepth(++this.topDepth);
    services.audio.sfx('sfx.paper', { volume: 0.55, rate: v.folded ? 1.25 : 0.95 });
    if (v.folded) {
      // Keep the folded slip on the desk.
      v.setPosition(Phaser.Math.Clamp(v.x, 0, 640 - FOLD_W), Phaser.Math.Clamp(v.y, 146, 360 - FOLD_H));
      this.coach.event('fold');
    }
    this.hoverTabView = null;
  }

  private hoverFoldTab(x: number, y: number): void {
    const top = this.heldStamp ? null : this.topDocAt(x, y);
    const on = top && top.isFoldTab(x - top.x, y - top.y) ? top : null;
    if (on === this.hoverTabView) return;
    this.hoverTabView?.hoverTab(false);
    on?.hoverTab(true);
    this.hoverTabView = on;
  }

  /** Fold every paper except the request and stack them neatly to its right. */
  tidy(): void {
    if (this.overlay || this.dialogue || this.heldStamp) return;
    const req = this.requestView();
    let i = 0;
    const views = [...this.docViews.values()].filter((v) => v !== req).sort((a, b) => a.depth - b.depth);
    for (const v of views) {
      if (!v.folded) v.fold(true);
      const col = Math.floor(i / 6),
        row = i % 6;
      this.tweens.add({ targets: v, x: 410 - col * (FOLD_W + 6), y: 150 + row * (FOLD_H + 3), duration: 220 + i * 25, ease: 'Cubic.easeOut' });
      v.setDepth(++this.topDepth);
      i++;
    }
    if (req) {
      if (req.folded) req.fold(false);
      this.tweens.add({ targets: req, x: 150, y: 148, duration: 220, ease: 'Cubic.easeOut' });
      req.setDepth(++this.topDepth);
    }
    if (i || req) services.audio.sfx('sfx.paper_slide', { volume: 0.6, rate: 1.1 });
    this.coach.event('tidy');
  }

  // ------------------------------------------------------------------ inspect

  private toggleCrossRef(): void {
    this.crossRefOn = !this.crossRefOn;
    if (this.heldStamp) this.dropStamp();
    if (this.crossRefOn && this.tools.mode) this.tools.off();
    this.compareBtn.setSelected(this.crossRefOn);
    this.inspectTint.setVisible(this.crossRefOn);
    services.audio.sfx('sfx.paper', { volume: 0.3, rate: this.crossRefOn ? 1.7 : 1.4 });
    for (const v of this.docViews.values()) v.setCrossRef(this.crossRefOn, services.settings.colorblindPatterns);
    if (!this.crossRefOn) this.clearPending();
    this.refreshSelection();
    if (this.crossRefOn) this.coach.event('inspect-on');
  }

  /**
   * Inspect mode, Papers Please style: click one entry, then another. If they disagree, a red string
   * joins them and the discrepancy goes on the pad. A missing seal or a checklist clause needs one click.
   */
  private inspectClick(ref: XRef): void {
    if (this.deskState !== 'serving') {
      this.floatLabel(this.input.activePointer.worldX, this.input.activePointer.worldY, 'NOBODY AT THE WINDOW', PAL.inkSoft);
      return;
    }
    const c = this.shift.current;
    const checklist = ref.kind === 'rule' && !!c && !services.content.ruleById.get(ref.ruleId)?.cite && !!services.content.ruleById.get(ref.ruleId)?.requires[c.form];
    if ((ref.kind === 'field' && ref.field === '_seal') || checklist) {
      this.clearPending();
      this.resolve([ref]);
      return;
    }
    if (!this.pending) {
      this.pending = ref;
      services.audio.sfx('sfx.pin', { volume: 0.35, rate: 1.4 });
      this.refreshSelection();
      this.coach.event('inspect-first');
      return;
    }
    if (JSON.stringify(this.pending) === JSON.stringify(ref)) {
      this.clearPending();
      return;
    }
    const a = this.pending;
    this.pending = null;
    this.refreshSelection();
    this.resolve([a, ref]);
  }

  private clearPending(): void {
    this.pending = null;
    this.refreshSelection();
  }

  private resolve(refs: XRef[]): XResult {
    const res = this.shift.crossRef(refs);
    const c = this.shift.current;
    const at = this.anchorOf(refs[refs.length - 1]!) ?? { x: 320, y: 200 };
    if (res.result === 'finding' && res.finding && c) {
      const list = this.links.get(c.id) ?? [];
      if (!list.some((l) => l.findingId === res.finding!.id)) list.push({ a: refs[0]!, b: refs[1] ?? null, findingId: res.finding.id });
      this.links.set(c.id, list);
      const a = this.anchorOf(refs[0]!) ?? at;
      services.audio.sfx('sfx.typewriter_bell', { volume: 0.7, rate: 0.9 + Math.random() * 0.15 });
      services.audio.sfx('sfx.pin', { volume: 0.8, rate: 0.8 });
      this.shake(50, 0.002);
      this.floatLabel((a.x + at.x) / 2, (a.y + at.y) / 2 - 6, 'DISCREPANCY', PAL.bad, true);
      this.coach.event('finding');
      if (c.petitioner) this.time.delayedCall(900, () => this.coach.offer('desk.question'));
    } else if (res.result === 'consistent') {
      services.audio.sfx('sfx.pin', { volume: 0.3, rate: 1.8 });
      this.floatLabel(at.x, at.y - 10, 'MATCH', PAL.good);
      for (const r of refs) if (r.kind === 'field') this.docViews.get(r.docId)?.flashMatch([r.field], services.settings.colorblindPatterns);
      this.coach.event('match');
    } else if (res.result === 'explained') {
      this.floatLabel(at.x, at.y - 10, 'THE CORRECTION ASKED FOR', PAL.stampBlue);
      toast(this, res.text, 'info', 160);
    } else {
      services.audio.sfx('sfx.paper', { volume: 0.3, rate: 0.7 });
      this.floatLabel(at.x, at.y - 10, 'NO CONNECTION', PAL.inkSoft);
    }
    this.refreshSelection();
    this.refreshFindings();
    this.refreshQuestion();
    this.updateClock();
    this.coach.event('inspect-done');
    return res;
  }

  /** Where a selection sits on screen. */
  private anchorOf(r: XRef): { x: number; y: number } | null {
    if (r.kind === 'calendar') return { x: 460, y: 46 };
    if (r.kind === 'face') return { x: 172, y: 78 };
    if (r.kind === 'rule') return { x: 47, y: 200 };
    return this.docViews.get(r.docId)?.fieldCenter(r.field) ?? null;
  }

  private floatLabel(x: number, y: number, text: string, color: number, big = false): void {
    const t = this.txt(x, y, text, { face: 'label', size: big ? 8 : 6, color, align: 'center', bold: big }).setOrigin(0.5).setDepth(7700);
    t.setStroke('#f0e8d4', big ? 3 : 2);
    if (big) {
      t.setScale(1.6).setAlpha(0);
      this.tweens.add({ targets: t, scale: 1, alpha: 1, duration: 160, ease: 'Back.easeOut' });
      this.tweens.add({ targets: t, alpha: 0, y: y - 10, delay: 1300, duration: 500, onComplete: () => t.destroy() });
    } else this.tweens.add({ targets: t, y: y - 10, alpha: 0, delay: 500, duration: 600, onComplete: () => t.destroy() });
  }

  private refreshSelection(): void {
    const patterns = services.settings.colorblindPatterns;
    const c = this.shift.current;
    const links = c ? (this.links.get(c.id) ?? []) : [];
    for (const v of this.docViews.values()) {
      const p = this.pending;
      v.setSelected(p?.kind === 'field' && p.docId === v.doc.id ? [p.field] : [], patterns);
      const flagged: string[] = [];
      for (const l of links) for (const r of [l.a, l.b]) if (r && r.kind === 'field' && r.docId === v.doc.id) flagged.push(r.field);
      v.setFlagged(flagged, patterns);
    }
    this.calendarMarker.clear();
    this.faceMarker.clear();
    if (this.crossRefOn && this.shift.current?.petitioner && this.deskState === 'serving') {
      const sel = this.pending?.kind === 'face';
      const flagged = links.some((l) => l.a.kind === 'face' || l.b?.kind === 'face');
      this.faceMarker.lineStyle(sel || flagged ? 1.5 : 1, flagged && !sel ? PAL.bad : PAL.highlight, sel || flagged ? 1 : 0.45).strokeRect(136.5, 40.5, 71, 79);
    }
    if (this.crossRefOn) {
      const sel = this.pending?.kind === 'calendar';
      const flagged = links.some((l) => l.a.kind === 'calendar' || l.b?.kind === 'calendar');
      this.calendarMarker.lineStyle(sel || flagged ? 1.5 : 1, sel ? PAL.highlight : flagged ? PAL.bad : PAL.highlight, sel || flagged ? 1 : 0.5).strokeRect(433.5, 13.5, 53, 65);
    }
    this.ruleChip?.destroy();
    this.ruleChip = null;
    if (this.pending?.kind === 'rule') {
      const rule = services.content.ruleById.get(this.pending.ruleId);
      const c2 = this.add.container(10, 140).setDepth(7700);
      const t = this.txt(4, 2, `Clause: ${rule?.title ?? ''}`, { face: 'label', size: 5, color: PAL.ink, wrap: 140 });
      c2.add([this.add.rectangle(0, 0, t.width + 8, t.height + 4, PAL.highlight, 0.95).setOrigin(0, 0).setStrokeStyle(1, PAL.ink), t]);
      this.ruleChip = c2;
    }
  }

  private drawLinks(): void {
    const g = this.linkG;
    g.clear();
    const c = this.shift.current;
    if (!this.crossRefOn || !c) return;
    const color = services.settings.colorblindPatterns ? PAL.cbB : PAL.string;
    for (const l of this.links.get(c.id) ?? []) {
      const a = this.anchorOf(l.a);
      if (!a) continue;
      const b = l.b ? this.anchorOf(l.b) : null;
      if (b) {
        // A slightly sagging string between two pins.
        const mx = (a.x + b.x) / 2,
          my = (a.y + b.y) / 2 + Math.min(14, Math.hypot(a.x - b.x, a.y - b.y) * 0.08);
        g.lineStyle(1.5, color, 0.9);
        const curve = new Phaser.Curves.QuadraticBezier(new Phaser.Math.Vector2(a.x, a.y), new Phaser.Math.Vector2(mx, my), new Phaser.Math.Vector2(b.x, b.y));
        curve.draw(g, 16);
        g.fillStyle(color, 1).fillCircle(b.x, b.y, 2);
      } else g.lineStyle(1.5, color, 0.9).strokeCircle(a.x, a.y, 9);
      g.fillStyle(color, 1).fillCircle(a.x, a.y, 2);
    }
    // The pending selection follows the cursor with a faint thread.
    if (this.pending) {
      const a = this.anchorOf(this.pending);
      const p = this.input.activePointer;
      if (a) g.lineStyle(1, PAL.highlight, 0.6).lineBetween(a.x, a.y, p.worldX, p.worldY);
    }
  }

  private hoverFields(x: number, y: number): void {
    const patterns = services.settings.colorblindPatterns;
    const top = this.topDocAt(x, y);
    for (const v of this.docViews.values()) v.hover(v === top ? v.fieldAt(x - v.x, y - v.y) : null, patterns);
  }

  private refreshFindings(): void {
    const c = this.shift.current;
    const list = c ? (this.shift.findings.get(c.id) ?? []) : [];
    this.findingsText.setText(list.slice(-4).map((f) => `• ${f.text.length > 70 ? f.text.slice(0, 68) + '…' : f.text}`).join('\n') || (c ? '—' : ''));
  }

  // ------------------------------------------------------------------ questioning

  private refreshQuestion(): void {
    const c = this.shift.current;
    const show = this.deskState === 'serving' && !!c?.petitioner && this.shift.unasked().length > 0;
    if (show && !this.questionBtn) {
      const K = services.settings.keys;
      this.questionBtn = this.button(256, 104, `QUESTION (${K.question})`, () => this.question(), { w: 58, h: 12, size: 5.5, face: 'label', bg: PAL.lamp, bgHover: PAL.highlight, border: PAL.stampRed });
      this.questionBtn.container.setDepth(60);
      this.tweens.add({ targets: this.questionBtn.container, alpha: 0.6, yoyo: true, repeat: 2, duration: 200 });
      this.coach.anchor('question', 254, 102, 62, 16);
    } else if (!show && this.questionBtn) {
      this.questionBtn.container.destroy();
      this.questionBtn = null;
    }
  }

  /** Put the latest discrepancy to the petitioner. */
  private question(): void {
    if (this.deskState !== 'serving') return;
    const f = this.shift.unasked().pop();
    if (!f) return;
    const answer = this.shift.question(f.id);
    if (!answer) return;
    this.say('(You turn the papers round and point.)', true);
    services.audio.sfx('sfx.paper', { volume: 0.4, rate: 1.2 });
    this.time.delayedCall(700, () => this.deskState === 'serving' && this.say(answer));
    this.refreshQuestion();
    this.updateClock();
    this.coach.event('question');
  }

  // ------------------------------------------------------------------ bribes

  private showEnvelope(n: number): void {
    this.envelope?.destroy();
    const c = this.add.container(352, 122).setDepth(70);
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.3).fillRect(2, 2, 30, 16);
    g.fillStyle(PAL.cream, 1).fillRect(0, 0, 30, 16);
    g.lineStyle(1, PAL.paperDark, 1).strokeRect(0.5, 0.5, 29, 15).lineBetween(0, 0, 15, 8).lineBetween(30, 0, 15, 8);
    g.fillStyle(PAL.gold, 1).fillRect(20, 10, 7, 3);
    const t = this.txt(15, 18, `${n} cr`, { face: 'label', size: 4.5, color: PAL.paperLight, align: 'center' }).setOrigin(0.5, 0);
    c.add([g, t]);
    const zone = this.add.zone(0, 0, 30, 24).setOrigin(0, 0).setInteractive({ useHandCursor: true });
    zone.on('pointerup', () => {
      const got = this.shift.pocketBribe();
      if (!got) return;
      services.audio.sfx('sfx.coin', { volume: 0.7 });
      toast(this, `You pocket ${got} crowns. Nobody saw. Probably.`, 'bad', 160);
      this.tweens.add({ targets: c, y: 150, alpha: 0, duration: 250, onComplete: () => c.destroy() });
      this.envelope = null;
    });
    c.add(zone);
    this.envelope = c;
    this.coach.anchor('envelope', 350, 120, 34, 26);
    this.coach.offer('desk.bribe');
  }

  // ------------------------------------------------------------------ stamps

  private pickStamp(s: Stamp): void {
    if (this.deskState !== 'serving') return;
    if (this.crossRefOn) this.toggleCrossRef();
    this.tools.off();
    this.dropStamp(true);
    this.heldStamp = s;
    const rack = this.rackStamps.get(s);
    const p = this.input.activePointer;
    const c = this.add.container(rack ? rack.x + 14 : p.worldX, rack ? rack.y + 20 : p.worldY).setDepth(8000);
    this.stampShadow = this.add.ellipse(4, 6, 26, 9, 0x000000, 0.3);
    this.stampImg = this.add.image(0, 0, 'desk.stamps', STAMP_FRAME[s]).setOrigin(0.5, 0.9);
    c.add([this.stampShadow, this.stampImg]);
    this.stampCursor = c;
    rack?.setAlpha(0.25);
    services.audio.sfx('sfx.drawer_open', { volume: 0.35, rate: 1.8 });
    this.coach.event('stamp-picked');
  }

  /** Put the stamp back in the rack (it flies home). */
  private dropStamp(instant = false): void {
    const s = this.heldStamp;
    const c = this.stampCursor;
    this.heldStamp = null;
    this.stampCursor = null;
    this.stampImg = null;
    this.stampShadow = null;
    if (!s || !c) return;
    const rack = this.rackStamps.get(s);
    if (instant || !rack) {
      c.destroy();
      rack?.setAlpha(1);
      return;
    }
    this.tweens.add({
      targets: c,
      x: rack.x + 14,
      y: rack.y + 20,
      duration: 180,
      ease: 'Quad.easeIn',
      onComplete: () => {
        c.destroy();
        rack.setAlpha(1);
        services.audio.sfx('sfx.drawer_close', { volume: 0.3, rate: 1.8 });
      },
    });
  }

  /** The stamp comes down: squash, thump, ink, jolt; then it lifts and goes home. */
  private press(v: DocumentView, lx: number, ly: number): void {
    const s = this.heldStamp;
    const c = this.shift.current;
    const cur = this.stampCursor;
    if (!s || !c || !cur || this.pressing) return;
    if (v.folded) {
      toast(this, 'Unfold it first.', 'info', 160);
      return;
    }
    if (!v.doc.type.startsWith('form_') && c.form !== 'STORY' && c.form !== 'RR-1') {
      toast(this, 'Stamp the request form.', 'info', 160);
      this.thump(v.x + lx, v.y + ly);
      return;
    }
    this.pressing = true;
    const reduced = services.settings.reducedMotion;
    cur.setPosition(v.x + lx, v.y + ly);
    this.tweens.add({ targets: this.stampImg, scaleY: 0.86, scaleX: 1.04, y: 4, duration: reduced ? 1 : 70, ease: 'Quad.easeIn' });
    this.tweens.add({
      targets: this.stampShadow,
      scaleX: 0.55,
      scaleY: 0.55,
      alpha: 0.5,
      duration: reduced ? 1 : 70,
      ease: 'Quad.easeIn',
      onComplete: () => {
        this.applyStamp(v, lx, ly, s, c);
        // Lift.
        this.tweens.add({ targets: this.stampImg, scaleY: 1, scaleX: 1, y: -6, duration: 110, ease: 'Back.easeOut' });
        this.tweens.add({ targets: this.stampShadow, scaleX: 1.15, scaleY: 1.15, alpha: 0.2, duration: 110 });
        this.time.delayedCall(170, () => {
          this.pressing = false;
          this.dropStamp();
        });
      },
    });
  }

  /** Bring the stamp down on bare wood. */
  private thump(x: number, y: number): void {
    if (!this.stampCursor || this.pressing) return;
    this.pressing = true;
    this.stampCursor.setPosition(x, y);
    services.audio.sfx('sfx.stamp', { volume: 0.4, rate: 0.7 });
    this.tweens.add({
      targets: this.stampImg,
      scaleY: 0.9,
      y: 3,
      duration: 60,
      yoyo: true,
      onComplete: () => {
        this.pressing = false;
      },
    });
  }

  private applyStamp(v: DocumentView, lx: number, ly: number, s: Stamp, c: Case): StampResult | null {
    const mark: StampMark = {
      stamp: s,
      x: Phaser.Math.Clamp(lx, 30, v.dw - 30),
      y: Phaser.Math.Clamp(ly, 12, v.dh - 12),
      rot: (Math.random() - 0.5) * 0.16,
      ink: 0.62 + Math.random() * 0.38,
      seed: Math.floor(Math.random() * 1e9),
    };
    v.doc.stamps.push(mark);
    v.drawStamp(mark);
    v.jolt();
    services.audio.sfx('sfx.stamp', { volume: 0.95, rate: 0.9 + Math.random() * 0.2 });
    this.shake(70, 0.0035);
    this.inkSpatter(v.x + mark.x, v.y + mark.y, s);
    const res = this.shift.stamp(s);
    if (!res) return null;
    this.coach.event('stamped');
    if (!res.verdict.correct) {
      const reason = c.issues[0]?.text ?? 'The papers were in order.';
      this.citation(`CITATION — ${reason} Correct verdict: ${res.verdict.expected.join(' / ')}.${this.shift.warnings > TUNING.shift.freeWarningsPerDay ? ' Pay docked.' : ' (Warning)'}`);
    }
    if (res.tip) this.time.delayedCall(900, () => this.coinOnCounter(res.tip));
    if (res.streakBonus) this.time.delayedCall(1200, () => toast(this, `A clean run: ${res.streak} in a row. +${res.streakBonus} cr`, 'good', 150));
    this.deskState = 'leaving';
    this.time.delayedCall(650, () => this.dismiss(c, res.response));
    return res;
  }

  /** A few drops of ink thrown off by a heavy press. */
  private inkSpatter(x: number, y: number, s: Stamp): void {
    if (services.settings.reducedMotion) return;
    const color = { APPROVE: PAL.stampGreen, AMEND: PAL.stampBlue, REJECT: PAL.stampRed, REFER: PAL.stampBlack, SEAL: PAL.brass, HERON: PAL.verdigris }[s];
    for (let i = 0; i < 6; i++) {
      const d = this.add.circle(x, y, 1, color, 0.8).setDepth(7900);
      const a = Math.random() * Math.PI * 2,
        r = 14 + Math.random() * 18;
      this.tweens.add({ targets: d, x: x + Math.cos(a) * r, y: y + Math.sin(a) * r * 0.6, alpha: 0, duration: 260 + Math.random() * 120, ease: 'Quad.easeOut', onComplete: () => d.destroy() });
    }
  }

  private coinOnCounter(n: number): void {
    const coin = this.add.circle(300, 110, 3, PAL.gold).setStrokeStyle(1, PAL.brass).setDepth(80);
    services.audio.sfx('sfx.coin', { volume: 0.7 });
    this.tweens.add({ targets: coin, y: 130, duration: 220, ease: 'Bounce.easeOut' });
    this.floatLabel(300, 112, `+${n} cr`, PAL.gold, true);
    this.time.delayedCall(1400, () => this.tweens.add({ targets: coin, alpha: 0, duration: 300, onComplete: () => coin.destroy() }));
  }

  private citation(text: string): void {
    const g = this.add.container(240, 360).setDepth(7000);
    const t = this.txt(6, 5, text, { face: 'type', size: 6, color: PAL.ink, wrap: 150 });
    const bg = this.add.rectangle(0, 0, 162, t.height + 12, 0xf4d8d0).setOrigin(0, 0).setStrokeStyle(1, PAL.stampRed);
    g.add([bg, t]);
    services.audio.sfx('sfx.terminal_print', { volume: 0.4, rate: 1.4 });
    this.tweens.add({ targets: g, y: 360 - t.height - 16, duration: 500, ease: 'Sine.easeOut', hold: 3500 + text.length * 30, yoyo: true, onComplete: () => g.destroy() });
  }

  private dismiss(c: Case, response: string): void {
    if (response) this.say(response);
    // Papers back to the counter.
    for (const d of c.docs) {
      const v = this.docViews.get(d.id);
      if (!v) continue;
      this.tweens.add({ targets: v, x: 172, y: 118, scale: 0.35, alpha: 0, duration: 450, ease: 'Cubic.easeIn', onComplete: () => v.destroy() });
      this.docViews.delete(d.id);
    }
    for (const [id, v] of this.docViews) {
      if (v.doc.reference && !v.doc.persistent) {
        this.tweens.add({ targets: v, alpha: 0, duration: 300, onComplete: () => v.destroy() });
        this.docViews.delete(id);
      }
    }
    this.envelope?.destroy();
    this.envelope = null;
    this.pending = null;
    this.ledgerSlipOffset = 0;
    services.audio.sfx('sfx.paper_slide', { volume: 0.6 });
    this.askBtn?.container.destroy();
    this.askBtn = null;
    this.tutorialCard?.destroy();
    this.tutorialCard = null;
    this.refreshQuestion();
    this.refreshSelection();
    this.time.delayedCall(1100, () => {
      if (this.portrait) {
        const p = this.portrait;
        this.tweens.add({ targets: p, y: 140, duration: 600, ease: 'Sine.easeIn', onComplete: () => p.destroy() });
        this.portrait = null;
      }
      this.refreshTally();
      this.refreshFindings();
      this.time.delayedCall(500, () => {
        this.deskState = 'idle';
        this.speech.setText('');
        this.speechBg.clear();
        this.refreshQuestion();
        if (this.shift.over) this.endOfDay();
        else {
          this.checkPhone();
          this.coach.offer(this.nextLesson());
        }
      });
    });
  }

  /** Tool lessons, offered the first quiet moment after the tool arrives. */
  private nextLesson(): string {
    const order: [string, string][] = [
      ['stamps', 'desk.verdicts'],
      ['terminal', 'desk.terminal'],
      ['rulebook', 'desk.rulebook'],
      ['crossref', 'desk.tidy'],
      ['magnifier', 'tool.magnifier'],
      ['phone', 'tool.phone'],
      ['tube', 'tool.tube'],
      ['carbon', 'tool.carbon'],
      ['handwriting', 'tool.handwriting'],
      ['uv', 'tool.uv'],
      ['maps', 'tool.maps'],
    ];
    for (const [tool, id] of order) if (this.sim.hasTool(tool) && !this.coach.seen(id)) return id;
    return '';
  }

  // ------------------------------------------------------------------ panels

  private openRulebook(): void {
    if (this.overlay || !this.sim.hasTool('rulebook')) return;
    const selecting = this.crossRefOn;
    const panel = new RulebookPanel(this, this.sim.rules(), this.sim.day, {
      selecting,
      selected: this.pending?.kind === 'rule' ? [this.pending.ruleId] : [],
      onSelect: (id) => {
        this.inspectClick({ kind: 'rule', ruleId: id });
        // Close the book so the paper can be clicked next.
        if (this.pending?.kind === 'rule') panel.close();
      },
      onClose: () => (this.overlay = null),
    });
    this.overlay = panel;
    this.coach.event('rulebook');
  }

  private openTerminal(prefill?: { name?: string; ledgerNo?: string }): void {
    if (this.overlay || !this.sim.hasTool('terminal')) return;
    const powerCut = this.sim.state.flags.powerCut === this.sim.day;
    const panel = new TerminalPanel(this, this.shift, {
      prefill,
      disabled: powerCut ? 'NO POWER. THE TERMINAL IS DARK.' : null,
      onPrint: (doc) => {
        const v = this.placeDoc(doc, 330 + this.ledgerSlipOffset, 196 + this.ledgerSlipOffset, false);
        this.ledgerSlipOffset = (this.ledgerSlipOffset + 10) % 40;
        v.setAlpha(0);
        this.tweens.add({ targets: v, alpha: 1, duration: 300 });
        this.updateClock();
        this.coach.event('printed');
      },
      onClose: () => {
        this.overlay = null;
        this.updateClock();
      },
    });
    this.overlay = panel;
    this.coach.event('terminal');
  }

  private showTutorial(lines: string[]): void {
    this.tutorialCard?.destroy();
    const c = this.add.container(338, 82).setDepth(1500);
    const text = this.txt(8, 6, lines.map((l) => `• ${l}`).join('\n'), { face: 'hand', size: 6.5, color: PAL.inkBlue, wrap: 268, lineSpacing: 1 });
    const h = Math.min(160, text.height + 14);
    const bg = this.add.rectangle(0, 0, 296, h, 0xf2e6a0, 0.97).setOrigin(0, 0).setStrokeStyle(1, PAL.paperDark);
    const close = this.txt(288, 2, '✕', { size: 7, color: PAL.inkSoft }).setInteractive({ useHandCursor: true });
    close.on('pointerup', () => c.destroy());
    c.add([bg, text, close]);
    c.setAlpha(0);
    this.tweens.add({ targets: c, alpha: 1, duration: 300 });
    this.tutorialCard = c;
  }

  // ------------------------------------------------------------------ phone & dialogue

  private runDialogue(id: string, channel: string | undefined, done?: () => void): void {
    const d = services.content.dialogues.get(id);
    if (!d) {
      done?.();
      return;
    }
    this.dialogue = new DialogueBox(this, d, {
      channel,
      onDone: () => {
        this.dialogue = null;
        done?.();
      },
    });
  }

  private checkPhone(): void {
    if (this.shift.hasCalls() && !this.phoneRinging) {
      this.phoneRinging = true;
      this.phone.setVisible(true);
      this.ringTimer = 0;
      services.audio.sfx('sfx.phone_ring', { volume: 0.7 });
    }
  }

  private answerPhone(): void {
    if (!this.phoneRinging || this.dialogue || this.overlay) return;
    this.phoneRinging = false;
    this.phone.setAngle(0);
    services.audio.sfx('sfx.phone_pickup', { volume: 0.8 });
    const calls = this.shift.takeCalls();
    const playNext = () => {
      const id = calls.shift();
      if (!id) return;
      this.runDialogue(id, 'Telephone', playNext);
    };
    playNext();
  }

  // ------------------------------------------------------------------ time

  override update(_t: number, dt: number): void {
    if (!this.shift) return;
    this.updateStampCursor(dt);
    this.drawLinks();
    this.tutorialCard?.setVisible(!this.coach.active);
    if (this.deskState === 'report' || this.deskState === 'intro' || this.deskState === 'closing') return;
    const timer = services.settings.timer;
    if (timer !== 'off' && !this.dialogue && !this.coach.active) {
      let ms = TUNING.shift.msPerGameMinute * (timer === 'relaxed' ? TUNING.shift.relaxedMultiplier : 1);
      if (this.sim.state.meters.fatigue >= TUNING.fatigue.blurThreshold) ms *= TUNING.fatigue.fastClockFactor;
      this.realAccum += dt;
      while (this.realAccum >= ms) {
        this.realAccum -= ms;
        const before = this.shift.clock;
        this.shift.tick(1);
        if (Math.floor(before / 15) !== Math.floor(this.shift.clock / 15)) services.audio.sfx('sfx.clock_tick', { volume: 0.25 });
      }
      this.updateClock();
    }
    if (this.shift.hasCalls() && this.deskState === 'idle') this.checkPhone();
    if (this.deskState === 'idle' && !this.dialogue && !this.overlay && !this.coach.active) {
      const hatch = this.shift.takeHatch();
      if (hatch.length) {
        services.audio.sfx('sfx.door', { volume: 0.3, rate: 1.4 });
        const next = () => {
          const id = hatch.shift();
          if (id) this.runDialogue(id, 'Through the hatch', next);
        };
        next();
      }
    }
    this.tools.tick(this.shift.clock);
    if (this.phoneRinging) {
      this.ringTimer += dt;
      this.phone.setAngle(Math.sin(this.ringTimer / 30) * (services.settings.reducedMotion ? 0 : 4));
      if (this.ringTimer > 2600) {
        this.ringTimer = 0;
        services.audio.sfx('sfx.phone_ring', { volume: 0.6 });
      }
    }
    if (this.shift.over && !this.bellRung) {
      this.bellRung = true;
      services.audio.sfx('sfx.bell_shift', { volume: 0.8 });
      if (this.deskState === 'idle') this.endOfDay();
      else toast(this, 'The bell. Finish this one and go home.', 'info', 160);
    }
    this.refreshTruth();
  }

  /** The held stamp follows the hand with a little lag and leans into the movement. */
  private updateStampCursor(dt: number): void {
    const c = this.stampCursor;
    if (!c || this.pressing) return;
    const p = this.input.activePointer;
    const k = 1 - Math.pow(0.0005, dt / 1000);
    const dx = p.worldX - c.x,
      dy = p.worldY - c.y;
    c.x += dx * k;
    c.y += dy * k;
    if (this.stampImg && !services.settings.reducedMotion) this.stampImg.setRotation(Phaser.Math.Clamp(dx * 0.012, -0.25, 0.25));
  }

  private updateClock(): void {
    const g = this.clockG;
    g.clear();
    const m = this.shift.clock;
    const cx = 392,
      cy = 42;
    const ha = (((m / 60) % 12) / 12) * Math.PI * 2 - Math.PI / 2;
    const ma = ((m % 60) / 60) * Math.PI * 2 - Math.PI / 2;
    g.lineStyle(2, PAL.ink, 1).lineBetween(cx, cy, cx + Math.cos(ha) * 9, cy + Math.sin(ha) * 9);
    g.lineStyle(1, PAL.ink, 1).lineBetween(cx, cy, cx + Math.cos(ma) * 15, cy + Math.sin(ma) * 15);
    g.fillStyle(PAL.stampRed, 1).fillCircle(cx, cy, 1.5);
    this.timeText.setText(formatClock(m));
  }

  private refreshTally(): void {
    const q = this.shift.plan.quota;
    const n = this.shift.processed;
    this.tallyText.setText(`Quota ${q}\nDone ${n}${this.shift.streak >= 3 ? `\nRun ${this.shift.streak}` : ''}`);
    this.tallyText.setColor(n >= q ? '#4a6b44' : '#2a2e3a');
    this.bellLabel.setVisible(this.deskState === 'idle');
  }

  private refreshTruth(): void {
    if (!this.truthText) return;
    const on = !!this.registry.get('revealTruth');
    const c = this.shift.current;
    if (!on || !c) {
      this.truthText.setVisible(false);
      return;
    }
    this.truthText.setVisible(true);
    this.truthText.setText(`[${c.id}] expect ${c.expected.join('/')} (${c.intent.error ?? 'clean'})${c.petitioner?.personality ? ` · ${c.petitioner.personality}` : ''}\n${c.issues.map((i) => `- ${i.kind}: ${i.text}`).join('\n')}`);
  }

  // ------------------------------------------------------------------ end of day

  private endOfDay(): void {
    if (this.deskState === 'report' || this.deskState === 'closing') return;
    this.deskState = 'closing';
    this.dropStamp(true);
    if (this.crossRefOn) this.toggleCrossRef();
    const outro = this.shift.plan.script?.shiftOutro;
    const finish = () => this.showReport();
    if (this.shift.hasCalls()) {
      const calls = this.shift.takeCalls();
      const next = () => {
        const id = calls.shift();
        if (id) this.runDialogue(id, 'Telephone', next);
        else if (outro) this.runDialogue(outro, undefined, finish);
        else finish();
      };
      next();
    } else if (outro) this.runDialogue(outro, undefined, finish);
    else finish();
  }

  private showReport(): void {
    this.deskState = 'report';
    const report = this.sim.finishShift();
    const c = this.add.container(0, 0).setDepth(6000);
    c.add(this.add.rectangle(0, 0, 640, 360, 0x000000, 0.55).setOrigin(0, 0).setInteractive());
    const paper = this.add.image(232, 40, 'doc.memo').setOrigin(0, 0).setScale(1.04);
    c.add(paper);
    const lines = [
      `${WEEKDAYS[weekdayIndex(this.shift.plan.date)]} ${formatOfficial(this.shift.plan.date)}`,
      '',
      `Processed: ${report.processed} (quota ${report.quota})`,
      `Correct: ${report.correct}`,
      `Citations: ${report.wrong}`,
      `Discrepancies cited: ${this.shift.verdicts.reduce((s, v) => s + (v.correct ? v.cited : 0), 0)}`,
      report.bestStreak && report.bestStreak >= 3 ? `Longest clean run: ${report.bestStreak}` : '',
      '',
      `Wages: ${report.pay} cr`,
      report.streakBonus ? `Clean-run bonus: ${report.streakBonus} cr` : '',
      report.tips ? `Left on the counter: ${report.tips} cr` : '',
      report.bribes ? `In your pocket: ${report.bribes} cr` : '',
      report.penalties ? `Docked: −${report.penalties} cr` : '',
      `Purse: ${this.sim.state.meters.money} cr`,
      '',
      ...report.notes,
      standingWords(report.standingDelta),
    ].filter((l, i, a) => l !== '' || (a[i - 1] !== '' && i > 0));
    c.add(this.txt(262, 76, 'END OF DAY', { face: 'label', size: 7, color: PAL.stampRed }));
    c.add(this.txt(262, 90, lines.join('\n'), { face: 'type', size: 7, color: PAL.ink, wrap: 140, lineSpacing: 2 }));
    const btn = this.button(280, 250, 'Go home', () => this.leave(), { w: 80, h: 18, size: 9, bg: PAL.paper, bgHover: PAL.paperLight, border: PAL.ink });
    btn.container.setDepth(6001);
    services.audio.sfx('sfx.coin', { volume: report.pay > 0 ? 0.6 : 0 });
  }

  private leave(): void {
    services.audio.stop('ambience', 800);
    const elsewhere = this.shift.plan.script?.eveningScene;
    this.goto(elsewhere && this.scene.manager.keys[elsewhere] ? elsewhere : 'Evening', undefined, 700);
  }

  // ------------------------------------------------------------------ DeskHost

  docViewsList(): DocumentView[] {
    return [...this.docViews.values()];
  }

  topDocAt(x: number, y: number): DocumentView | null {
    let top: DocumentView | null = null;
    for (const v of this.docViews.values()) {
      if (!v.active) continue;
      if (x >= v.x && y >= v.y && x < v.x + v.vw && y < v.y + v.vh && (!top || v.depth > top.depth)) top = v;
    }
    return top;
  }

  placeReference(doc: Doc): void {
    const d = { ...doc, persistent: true, reference: true };
    this.shift.receive(d, true);
    const v = this.placeDoc(d, 300 + Math.floor(Math.random() * 30), 170 + Math.floor(Math.random() * 20), false);
    v.setAlpha(0);
    this.tweens.add({ targets: v, alpha: 1, duration: 300 });
  }

  setOverlay(o: { close(): void } | null): void {
    this.overlay = o;
  }

  hasOverlay(): boolean {
    return !!this.overlay || !!this.dialogue;
  }

  playBeat(dialogueId: string): void {
    this.runDialogue(dialogueId, undefined);
  }

  // ------------------------------------------------------------------ test hooks

  /** Playwright/automation: the current case. */
  currentCase(): Case | null {
    return this.shift.current;
  }
  testCallNext(): void {
    this.callNext();
  }
  /** Stamp the request form at once (no press animation). */
  testStamp(s: Stamp): void {
    const c = this.shift.current;
    if (!c || this.deskState !== 'serving') return;
    const v = this.requestView();
    if (!v) return;
    if (v.folded) v.fold(false, false);
    this.applyStamp(v, v.dw / 2, v.dh / 2, s, c);
  }
  /** Stamp the request with the full press animation (screenshots). */
  testPress(s: Stamp): void {
    const v = this.requestView();
    if (!v) return;
    this.pickStamp(s);
    this.press(v, v.dw / 2, v.dh * 0.6);
  }
  testCompare(refs: XRef[]): string {
    return this.resolve(refs).result;
  }
  testState(): string {
    return this.deskState;
  }
  testDismissDialogue(): void {
    this.dialogue?.close();
  }
  testCoach(action: 'next' | 'dismiss'): void {
    if (action === 'dismiss') this.coach.dismiss();
    else this.coach.advance();
  }
  testOpen(which: 'rulebook' | 'terminal'): void {
    if (which === 'rulebook') this.openRulebook();
    else this.openTerminal({ ledgerNo: this.shift.current?.docs[0]?.values.ledgerNo });
  }
  testCloseOverlay(): void {
    this.overlay?.close();
  }
  testToggleCompare(): void {
    this.toggleCrossRef();
  }
  testSelect(ref: XRef): void {
    this.inspectClick(ref);
  }
  testFoldAll(): void {
    this.tidy();
  }
  testQuestion(): string {
    this.question();
    return this.speech.text;
  }
}

function standingWords(delta: number): string {
  if (delta >= 8) return 'The Deputy Registrar nodded as you left.';
  if (delta >= 3) return 'A steady day.';
  if (delta >= 0) return 'Nobody said anything.';
  if (delta >= -5) return 'The Deputy Registrar watched you leave.';
  return 'Your desk will be reviewed.';
}

export { playDialogue, hex };
