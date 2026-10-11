/**
 * The desk: the Papers, Please layer. Booth window above, desk below. Petitioners, papers, stamps,
 * cross-reference Findings, the Ledger terminal, the rulebook, the telephone, the clock and the quota.
 */
import Phaser from 'phaser';
import { BaseScene } from './BaseScene';
import { services } from '../app/services';
import { newSession } from '../app/flow';
import { defaultFamily } from '../sim/state';
import type { Game } from '../sim/game';
import type { Shift } from '../sim/shift/shift';
import type { Case, Doc, Stamp } from '../sim/cases/types';
import type { XRef } from '../sim/cases/crossref';
import { DocumentView } from '../ui/DocumentView';
import { RulebookPanel } from '../ui/RulebookPanel';
import { TerminalPanel } from '../ui/TerminalPanel';
import { DialogueBox, playDialogue } from '../ui/DialogueBox';
import { makePortrait } from '../ui/portrait';
import { toast } from '../ui/widgets';
import { PAL } from '../ui/palette';
import { TUNING } from '../sim/tuning';
import { MONTHS, WEEKDAYS, weekdayIndex, formatClock, formatOfficial } from '../sim/calendar/calendar';
import { docType } from '../sim/cases/analyze';
import { DeskTools, type DeskHost } from '../ui/DeskTools';

type DeskState = 'intro' | 'idle' | 'arriving' | 'serving' | 'leaving' | 'closing' | 'report';

const STAMP_ORDER: Stamp[] = ['APPROVE', 'AMEND', 'REJECT', 'REFER', 'SEAL', 'HERON'];
const STAMP_FRAME: Record<Stamp, number> = { APPROVE: 0, AMEND: 1, REJECT: 2, REFER: 3, SEAL: 4, HERON: 5 };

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
  private askBtn: ReturnType<BaseScene['button']> | null = null;
  private crossRefOn = false;
  private selection: XRef[] = [];
  private assertBtn!: ReturnType<BaseScene['button']>;
  private clearBtn!: ReturnType<BaseScene['button']>;
  private compareBtn!: ReturnType<BaseScene['button']>;
  private findingsText!: Phaser.GameObjects.Text;
  private heldStamp: Stamp | null = null;
  private stampCursor: Phaser.GameObjects.Image | null = null;
  private rackStamps = new Map<Stamp, Phaser.GameObjects.Image>();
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
  private tools!: DeskTools;

  constructor() {
    super('Desk');
  }

  create(): void {
    this.setupScene();
    this.deskState = 'intro';
    this.docViews.clear();
    this.selection = [];
    this.crossRefOn = false;
    this.heldStamp = null;
    this.overlay = null;
    this.dialogue = null;
    this.bellRung = false;
    this.phoneRinging = false;
    if (!services.session) newSession(defaultFamily(), 'DEVSEED1');
    this.sim = services.session as Game;
    this.sim.beginDay(); // idempotent: applies the day's unlocks, mail and scheduled capsules once
    this.shift = this.sim.shift && this.sim.shift.plan.day === this.sim.day && !this.sim.shift.ended ? this.sim.shift : this.sim.startShift();

    this.add.image(0, 0, 'desk.booth').setOrigin(0, 0);
    this.add.image(0, 144, 'desk.surface').setOrigin(0, 0);
    this.buildBooth();
    this.buildDesk();
    this.buildStamps();
    this.buildInput();
    this.tools = new DeskTools(this);
    this.tools.build();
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
      if (this.crossRefOn) this.toggleSelect({ kind: 'calendar' });
    });
    this.calendarMarker = this.add.graphics();
    // Clock
    this.clockG = this.add.graphics();
    this.timeText = this.txt(392, 68, '', { face: 'label', size: 5, color: PAL.ink, align: 'center' }).setOrigin(0.5, 0);
    // Quota tally on the notice board
    this.tallyText = this.txt(512, 21, '', { face: 'hand', size: 7, color: PAL.ink, wrap: 30 });
    // Speech
    this.speechBg = this.add.graphics();
    this.speech = this.txt(220, 18, '', { face: 'ui', size: 7, color: PAL.ink, wrap: 104, lineSpacing: 1 });
    this.speech.setDepth(50);
    this.speechBg.setDepth(49);
    // The bell on the counter: call the next petitioner.
    const bell = this.add.graphics();
    bell.fillStyle(PAL.brass, 1).fillEllipse(306, 133, 18, 8).fillRect(304, 126, 4, 4);
    bell.fillStyle(PAL.woodDark, 1).fillRect(296, 136, 20, 3);
    const bellZone = this.add.zone(290, 122, 34, 20).setOrigin(0, 0).setInteractive({ useHandCursor: true });
    bellZone.on('pointerup', () => this.callNext());
    this.bellLabel = this.txt(262, 128, 'NEXT', { face: 'label', size: 5, color: PAL.paperLight });
    // Tube basket (M4) and Oske's door are decorative for now.
  }

  private calendarMarker!: Phaser.GameObjects.Graphics;
  private bellLabel!: Phaser.GameObjects.Text;

  private buildDesk(): void {
    // Rulebook
    if (this.sim.hasTool('rulebook')) {
      const binder = this.add.image(12, 156, 'desk.binder_closed').setOrigin(0, 0).setInteractive({ useHandCursor: true });
      binder.on('pointerup', () => this.openRulebook());
      this.txt(47, 244, 'RULES (B)', { face: 'label', size: 5, color: PAL.paperLight, align: 'center' }).setOrigin(0.5, 0);
    }
    // Compare (cross-reference)
    this.compareBtn = this.button(10, 256, 'COMPARE (TAB)', () => this.toggleCrossRef(), { w: 74, h: 14, size: 6, face: 'label', bg: PAL.woodDark, bgHover: PAL.wood, border: PAL.brass, textColor: PAL.paperLight });
    this.compareBtn.container.setVisible(this.sim.hasTool('crossref'));
    this.assertBtn = this.button(220, 340, 'ASSERT (ENTER)', () => this.assert(), { w: 90, h: 16, size: 7, face: 'label', bg: PAL.lamp, bgHover: PAL.highlight, border: PAL.ink, textColor: PAL.ink });
    this.clearBtn = this.button(316, 340, 'CLEAR', () => this.clearSelection(), { w: 50, h: 16, size: 7, face: 'label', bg: PAL.paper, bgHover: PAL.paperLight, border: PAL.ink });
    for (const b of [this.assertBtn, this.clearBtn]) b.container.setDepth(2000).setVisible(false);
    // Phone
    this.phone = this.add.image(14, 296, 'desk.phone').setOrigin(0, 0).setInteractive({ useHandCursor: true });
    this.phone.on('pointerup', () => this.answerPhone());
    this.phone.setVisible(this.sim.hasTool('phone') || !!this.shift.plan.script?.calls.length);
    // Terminal
    if (this.sim.hasTool('terminal')) {
      const term = this.add.image(500, 150, 'desk.terminal').setOrigin(0, 0).setInteractive({ useHandCursor: true });
      term.on('pointerup', () => this.openTerminal());
      this.txt(566, 170, 'CIVIC\nLEDGER\n\n(T)', { face: 'terminal', size: 8, color: PAL.terminalGreen, align: 'center' }).setOrigin(0.5, 0);
    }
    // Findings pad
    const g = this.add.graphics();
    g.fillStyle(PAL.paperLight, 1).fillRect(488, 254, 146, 58);
    g.lineStyle(1, PAL.paperDark, 1).strokeRect(488.5, 254.5, 145, 57);
    this.txt(492, 256, 'FINDINGS', { face: 'label', size: 5, color: PAL.stampRed });
    this.findingsText = this.txt(492, 264, '', { face: 'hand', size: 5.5, color: PAL.inkBlue, wrap: 138, lineSpacing: 0 });
    // Debug truth
    if (__DEV_TOOLS__) {
      this.truthText = this.txt(160, 148, '', { face: 'terminal', size: 7, color: 0xff6060 }).setDepth(9000);
      this.truthText.setBackgroundColor('#000000aa');
    }
  }

  private buildStamps(): void {
    const rack = this.add.image(450, 318, 'desk.stamp_rack').setOrigin(0, 0);
    void rack;
    const available: Stamp[] = ['APPROVE', 'AMEND', 'REJECT', 'REFER'];
    if (this.sim.hasTool('seal')) available.push('SEAL');
    if (this.sim.hasTool('heron') || this.sim.state.act5.heronStamp) available.push('HERON');
    available.forEach((s, i) => {
      const img = this.add.image(458 + i * 29, 320, 'desk.stamps', STAMP_FRAME[s]).setOrigin(0, 0).setInteractive({ useHandCursor: true });
      img.on('pointerup', (p: Phaser.Input.Pointer) => {
        p.event.stopPropagation();
        this.pickStamp(s);
      });
      this.rackStamps.set(s, img);
      const label = this.txt(458 + i * 29 + 14, 352, String(STAMP_ORDER.indexOf(s) + 1), { face: 'label', size: 5, color: PAL.paperShadow, align: 'center' });
      label.setOrigin(0.5, 0);
    });
    this.txt(450, 308, 'STAMPS', { face: 'label', size: 5, color: PAL.paperShadow });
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
      if (!this.dialogue && !this.overlay) this.callNext();
    });
    kb.on(`keydown-${K.confirm}`, () => {
      if (this.overlay || this.dialogue) return;
      if (this.heldStamp) {
        // Keyboard play: a held stamp goes on the request form.
        const c = this.shift.current;
        const form = c?.docs.find((d) => d.type.startsWith('form_')) ?? c?.docs[0];
        const v = form ? this.docViews.get(form.id) : undefined;
        if (v) this.stampOn(v, v.dw / 2, v.dh * 0.6);
        return;
      }
      if (this.crossRefOn) this.assert();
    });
    kb.on(`keydown-${K.rulebook}`, () => !this.overlay && !this.dialogue && this.openRulebook());
    kb.on(`keydown-${K.terminal}`, () => !this.overlay && !this.dialogue && this.openTerminal());
    kb.on(`keydown-${K.pause}`, () => {
      if (this.heldStamp) this.dropStamp();
      else if (this.overlay) this.overlay.close();
      else if (this.crossRefOn) this.toggleCrossRef();
    });
    const stampKeys: [string, Stamp][] = [[K.stampApprove, 'APPROVE'], [K.stampAmend, 'AMEND'], [K.stampReject, 'REJECT'], [K.stampRefer, 'REFER'], [K.stampSeal, 'SEAL'], ['SIX', 'HERON']];
    for (const [k, s] of stampKeys) kb.on(`keydown-${k}`, () => !this.overlay && !this.dialogue && this.rackStamps.has(s) && this.pickStamp(s));
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (this.stampCursor) this.stampCursor.setPosition(p.worldX, p.worldY);
      if (this.crossRefOn) this.hoverFields(p.worldX, p.worldY);
    });
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (p.rightButtonDown() && this.heldStamp) this.dropStamp();
    });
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
    else if (this.shift.processed === 0) this.say('(Ring the bell or press SPACE to call the next in the queue. Stamps: 1–5, then click the form or press ENTER.)', true);
  }

  private callNext(): void {
    if (this.deskState !== 'idle' || this.dialogue || this.overlay) return;
    if (this.shift.over) return this.endOfDay();
    const c = this.shift.next();
    if (!c) return this.endOfDay();
    this.deskState = 'arriving';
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
      this.say([c.petitioner.greet, c.petitioner.purpose].filter(Boolean).join(' '));
      this.askBtn?.container.destroy();
      if (c.petitioner.ask.length) {
        this.askBtn = this.button(222, 104, 'ASK', () => this.ask(c), { w: 30, h: 12, size: 6, face: 'label', bg: PAL.paper, bgHover: PAL.paperLight, border: PAL.ink });
      }
    }
    services.audio.sfx('sfx.paper_slide', { volume: 0.8 });
    // Request form on the left; supporting papers fanned on the right, smallest on top.
    const req = c.docs.find((d) => d.type.startsWith('form_')) ?? c.docs[0];
    const rest = c.docs.filter((d) => d !== req).sort((a, b) => this.area(b) - this.area(a));
    if (req) this.placeDoc(req, 150, 148, true);
    rest.forEach((d, i) => this.placeDoc(d, 318 + i * 10, 150 + i * 46, true));
    if (c.tutorial.length) this.showTutorial(c.tutorial);
    this.refreshFindings();
    this.refreshTruth();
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

  private makeDraggable(v: DocumentView): void {
    v.setInteractive(new Phaser.Geom.Rectangle(0, 0, v.dw, v.dh), Phaser.Geom.Rectangle.Contains);
    this.input.setDraggable(v);
    v.on('pointerdown', () => {
      this.dragMoved = false;
      v.setDepth(++this.topDepth);
    });
    v.on('dragstart', () => {
      services.audio.sfx('sfx.paper', { volume: 0.5, rate: 0.9 + Math.random() * 0.2 });
      v.setLifted(true);
    });
    v.on('drag', (_p: Phaser.Input.Pointer, dx: number, dy: number) => {
      if (Math.abs(dx - v.x) + Math.abs(dy - v.y) > 1) this.dragMoved = true;
      v.setPosition(Phaser.Math.Clamp(dx, -v.dw + 30, 610), Phaser.Math.Clamp(dy, 0, 340));
    });
    v.on('dragend', () => {
      v.setLifted(false);
      services.audio.sfx('sfx.paper_slide', { volume: 0.25 });
    });
    v.on('pointerup', (p: Phaser.Input.Pointer) => {
      if (this.dragMoved) return;
      const lx = p.worldX - v.x,
        ly = p.worldY - v.y;
      if (this.heldStamp) return this.stampOn(v, lx, ly);
      if (this.tools.mode === 'magnifier') {
        const f = v.fieldAt(lx, ly);
        if (f && v.doc.overwritten?.[f]) {
          const res = this.shift.crossRef([{ kind: 'field', docId: v.doc.id, field: f }]);
          if (res.result === 'finding') {
            services.audio.sfx('sfx.pin', { volume: 0.8 });
            toast(this, `Finding: ${res.text}`, 'good', 160);
            this.refreshFindings();
          }
        }
        return;
      }
      if (this.tools.mode && this.tools.click(v)) return;
      if (this.crossRefOn) {
        const f = v.fieldAt(lx, ly);
        if (f) this.toggleSelect({ kind: 'field', docId: v.doc.id, field: f });
      }
    });
  }

  // ------------------------------------------------------------------ cross-reference

  private toggleCrossRef(): void {
    this.crossRefOn = !this.crossRefOn;
    if (this.heldStamp) this.dropStamp();
    this.compareBtn.setSelected(this.crossRefOn);
    for (const v of this.docViews.values()) v.setCrossRef(this.crossRefOn, services.settings.colorblindPatterns);
    if (!this.crossRefOn) this.clearSelection();
    this.refreshSelection();
  }

  private toggleSelect(ref: XRef): void {
    const key = JSON.stringify(ref);
    const i = this.selection.findIndex((r) => JSON.stringify(r) === key);
    if (i >= 0) this.selection.splice(i, 1);
    else if (this.selection.length < 4) this.selection.push(ref);
    services.audio.sfx('sfx.pin', { volume: 0.4, rate: 1.3 });
    this.refreshSelection();
  }

  private clearSelection(): void {
    this.selection = [];
    this.refreshSelection();
  }

  private refreshSelection(): void {
    const patterns = services.settings.colorblindPatterns;
    for (const v of this.docViews.values()) {
      v.setSelected(this.selection.filter((r) => r.kind === 'field' && r.docId === v.doc.id).map((r) => (r as { field: string }).field), patterns);
    }
    this.calendarMarker.clear();
    if (this.crossRefOn) {
      const sel = this.selection.some((r) => r.kind === 'calendar');
      this.calendarMarker.lineStyle(1, sel ? PAL.cbA : PAL.highlight, sel ? 1 : 0.5).strokeRect(433.5, 13.5, 53, 65);
    }
    const show = this.crossRefOn && this.selection.length > 0;
    this.assertBtn.container.setVisible(show);
    this.clearBtn.container.setVisible(show);
  }

  private hoverFields(x: number, y: number): void {
    const patterns = services.settings.colorblindPatterns;
    let top: DocumentView | null = null;
    for (const v of this.docViews.values()) {
      if (x >= v.x && y >= v.y && x < v.x + v.dw && y < v.y + v.dh && (!top || v.depth > top.depth)) top = v;
    }
    for (const v of this.docViews.values()) v.hover(v === top ? v.fieldAt(x - v.x, y - v.y) : null, patterns);
  }

  private assert(): void {
    if (!this.selection.length || this.deskState !== 'serving') return;
    const res = this.shift.crossRef(this.selection);
    if (res.result === 'finding') {
      services.audio.sfx('sfx.pin', { volume: 0.8 });
      toast(this, `Finding: ${res.text}`, 'good', 160);
    } else if (res.result === 'wrong') {
      services.audio.sfx('sfx.wrong', { volume: 0.6 });
      toast(this, res.text, 'bad', 160);
    } else toast(this, res.text, 'info', 160);
    this.clearSelection();
    this.refreshFindings();
    this.updateClock();
  }

  private refreshFindings(): void {
    const c = this.shift.current;
    const list = c ? (this.shift.findings.get(c.id) ?? []) : [];
    this.findingsText.setText(list.slice(-4).map((f) => `• ${f.text.length > 70 ? f.text.slice(0, 68) + '…' : f.text}`).join('\n') || (c ? '—' : ''));
  }

  // ------------------------------------------------------------------ stamps

  private pickStamp(s: Stamp): void {
    if (this.deskState !== 'serving') return;
    if (this.crossRefOn) this.toggleCrossRef();
    this.dropStamp();
    this.heldStamp = s;
    const p = this.input.activePointer;
    this.stampCursor = this.add.image(p.worldX, p.worldY, 'desk.stamps', STAMP_FRAME[s]).setOrigin(0.5, 0.9).setDepth(8000);
    this.rackStamps.get(s)?.setAlpha(0.3);
    services.audio.sfx('sfx.paper', { volume: 0.3, rate: 1.5 });
  }

  private dropStamp(): void {
    if (this.heldStamp) this.rackStamps.get(this.heldStamp)?.setAlpha(1);
    this.heldStamp = null;
    this.stampCursor?.destroy();
    this.stampCursor = null;
  }

  private stampOn(v: DocumentView, lx: number, ly: number): void {
    const s = this.heldStamp;
    const c = this.shift.current;
    if (!s || !c) return;
    if (!v.doc.type.startsWith('form_') && c.form !== 'STORY' && c.form !== 'RR-1') {
      toast(this, 'Stamp the request form.', 'info', 160);
      return;
    }
    const mark = { stamp: s, x: Phaser.Math.Clamp(lx, 30, v.dw - 30), y: Phaser.Math.Clamp(ly, 12, v.dh - 12), rot: (Math.random() - 0.5) * 0.12 };
    v.doc.stamps.push(mark);
    v.drawStamp(mark);
    services.audio.sfx('sfx.stamp', { volume: 0.9, rate: 0.95 + Math.random() * 0.1 });
    this.shake(70, 0.003);
    this.dropStamp();
    const res = this.shift.stamp(s);
    if (!res) return;
    if (!res.verdict.correct) {
      const reason = c.issues[0]?.text ?? 'The papers were in order.';
      this.citation(`CITATION — ${reason} Correct verdict: ${res.verdict.expected.join(' / ')}.${this.shift.warnings > TUNING.shift.freeWarningsPerDay ? ' Pay docked.' : ' (Warning)'}`);
    }
    this.deskState = 'leaving';
    this.time.delayedCall(650, () => this.dismiss(c, res.response));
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
    this.ledgerSlipOffset = 0;
    services.audio.sfx('sfx.paper_slide', { volume: 0.6 });
    this.askBtn?.container.destroy();
    this.askBtn = null;
    this.tutorialCard?.destroy();
    this.tutorialCard = null;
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
        if (this.shift.over) this.endOfDay();
        else this.checkPhone();
      });
    });
  }

  // ------------------------------------------------------------------ panels

  private openRulebook(): void {
    if (this.overlay || !this.sim.hasTool('rulebook')) return;
    const selecting = this.crossRefOn;
    const panel = new RulebookPanel(this, this.sim.rules(), this.sim.day, {
      selecting,
      selected: this.selection.filter((r) => r.kind === 'rule').map((r) => (r as { ruleId: string }).ruleId),
      onSelect: (id) => this.toggleSelect({ kind: 'rule', ruleId: id }),
      onClose: () => (this.overlay = null),
    });
    this.overlay = panel;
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
      },
      onClose: () => {
        this.overlay = null;
        this.updateClock();
      },
    });
    this.overlay = panel;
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
    if (!this.shift || this.deskState === 'report' || this.deskState === 'intro' || this.deskState === 'closing') return;
    const paused = !!this.dialogue || this.overlay instanceof TerminalPanel === false && !!this.overlay ? false : false;
    void paused;
    const timer = services.settings.timer;
    if (timer !== 'off' && !this.dialogue) {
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
    if (this.deskState === 'idle' && !this.dialogue && !this.overlay) {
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

  private updateClock(): void {
    const g = this.clockG;
    g.clear();
    const m = this.shift.clock;
    const cx = 392,
      cy = 42;
    const ha = ((m / 60) % 12) / 12 * Math.PI * 2 - Math.PI / 2;
    const ma = ((m % 60) / 60) * Math.PI * 2 - Math.PI / 2;
    g.lineStyle(2, PAL.ink, 1).lineBetween(cx, cy, cx + Math.cos(ha) * 9, cy + Math.sin(ha) * 9);
    g.lineStyle(1, PAL.ink, 1).lineBetween(cx, cy, cx + Math.cos(ma) * 15, cy + Math.sin(ma) * 15);
    g.fillStyle(PAL.stampRed, 1).fillCircle(cx, cy, 1.5);
    this.timeText.setText(formatClock(m));
  }

  private refreshTally(): void {
    const q = this.shift.plan.quota;
    const n = this.shift.processed;
    this.tallyText.setText(`Quota ${q}\nDone ${n}`);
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
    this.truthText.setText(`[${c.id}] expect ${c.expected.join('/')} (${c.intent.error ?? 'clean'})\n${c.issues.map((i) => `- ${i.kind}: ${i.text}`).join('\n')}`);
  }

  // ------------------------------------------------------------------ end of day

  private endOfDay(): void {
    if (this.deskState === 'report' || this.deskState === 'closing') return;
    this.deskState = 'closing';
    this.dropStamp();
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
      `Findings cited: ${this.shift.verdicts.reduce((s, v) => s + (v.correct ? v.cited : 0), 0)}`,
      '',
      `Wages: ${report.pay} cr`,
      report.penalties ? `Docked: −${report.penalties} cr` : '',
      `Purse: ${this.sim.state.meters.money} cr`,
      '',
      ...report.notes,
      standingWords(report.standingDelta),
    ].filter((l, i, a) => !(l === '' && a[i - 1] === ''));
    c.add(this.txt(262, 76, 'END OF DAY', { face: 'label', size: 7, color: PAL.stampRed }));
    c.add(this.txt(262, 90, lines.join('\n'), { face: 'type', size: 7, color: PAL.ink, wrap: 140, lineSpacing: 2 }));
    const btn = this.button(280, 238, 'Go home', () => this.leave(), { w: 80, h: 18, size: 9, bg: PAL.paper, bgHover: PAL.paperLight, border: PAL.ink });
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
      if (x >= v.x && y >= v.y && x < v.x + v.dw && y < v.y + v.dh && (!top || v.depth > top.depth)) top = v;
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
  testStamp(s: Stamp): void {
    const c = this.shift.current;
    if (!c) return;
    const form = c.docs.find((d) => d.type.startsWith('form_'));
    const v = form ? this.docViews.get(form.id) : undefined;
    if (!v) return;
    this.pickStamp(s);
    this.stampOn(v, v.dw / 2, v.dh / 2);
  }
  testCompare(refs: XRef[]): string {
    this.selection = refs;
    const res = this.shift.crossRef(refs);
    this.selection = [];
    this.refreshFindings();
    return res.result;
  }
  testState(): string {
    return this.deskState;
  }
  testDismissDialogue(): void {
    this.dialogue?.close();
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
    this.toggleSelect(ref);
  }
}

function standingWords(delta: number): string {
  if (delta >= 8) return 'The Deputy Registrar nodded as you left.';
  if (delta >= 3) return 'A steady day.';
  if (delta >= 0) return 'Nobody said anything.';
  if (delta >= -5) return 'The Deputy Registrar watched you leave.';
  return 'Your desk will be reviewed.';
}

export { playDialogue };
