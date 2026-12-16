/**
 * The desk (docs/DESK_REDESIGN.md): the booth window above, the desk below. Two stamps (SO RECORDED,
 * CONTESTED), one red thread (click an entry, then another: match, mismatch, can't compare), Oske's tray,
 * the Ledger terminal, the rulebook, the lamp. To contest, pick up CONTESTED and say which end of one of
 * your threads is wrong: the slip fills itself from the other end (or circle the entry with the pen).
 * Papers can be folded by their corner and tidied away. Stamps are heavy.
 */
import { officeToday, thoughtFor, type MarginThought } from '../sim/story/innerLife';
import { showMargin } from '../ui/innerLife';
import Phaser from 'phaser';
import { openHelp } from '../ui/help';
import { deskHelp } from '../sim/story/help';
import { BaseScene, fitLabel, fitWrapped, type UIButton } from './BaseScene';
import { services } from '../app/services';
import { shownKey } from '../settings/settings';
import { newSession } from '../app/flow';
import { defaultFamily } from '../sim/state';
import type { Game } from '../sim/game';
import type { Shift, ActResult } from '../sim/shift/shift';
import type { Case, Doc, Stamp, StampMark } from '../sim/cases/types';
import type { XRef } from '../sim/cases/crossref';
import { refKey, refFromKey, type Thread } from '../sim/cases/thread';
import type { ContestOption, CorrectionSlip } from '../sim/cases/slip';
import { ACTION_LABEL, type Action } from '../sim/cases/verdict';
import { solveCase, threadRoute } from '../sim/cases/solve';
import { timelyGreeting } from '../sim/shift/greeting';
import { DocumentView, FOLD_H, FOLD_W, cosmeticRng } from '../ui/DocumentView';
import { HandbookPanel, type Chapter } from '../ui/HandbookPanel';
import { TerminalPanel } from '../ui/TerminalPanel';
import { DialogueBox, playDialogue } from '../ui/DialogueBox';
import { makePortrait } from '../ui/portrait';
import { makeWalker, type WalkerSpec } from '../ui/walker';
import { PORTRAIT_W } from '../ui/portraitLayout';
import { toast } from '../ui/widgets';
import { keyHint, keyed } from '../ui/keys';
import { t } from '../i18n/i18n';
import { isTouchDevice } from '../app/viewport';
import { PAL } from '../ui/palette';
import { TUNING } from '../sim/tuning';
import { MONTHS, WEEKDAYS, weekdayIndex, formatClock, formatOfficial } from '../sim/calendar/calendar';
import { docType, requestDoc } from '../sim/cases/analyze';
import { handbookShows } from '../sim/cases/handbook';
import { Rng } from '../sim/rng/rng';
import { Mutter, voiceForPerson, voiceForSpeaker, type Voice } from '../audio/voice';
import { isPermitForm, PERMIT_DOC, PERMIT_FORMS, PERMIT_FROM_DAY, requestSpeech } from '../sim/cases/permits';

/** The permits' short names on the wall notice. */
const PERMIT_SHORT = { RP: 'RESID.', WP: 'WORK', VP: 'VISIT', PP: 'PROV.', DR: 'DEEDS', DL: 'DOGS' } as const;
import { DeskTools, type DeskHost } from '../ui/DeskTools';
import { DeskMechanics } from '../ui/DeskMechanics';
import { Coach } from '../ui/Coach';
import { pickValues, pickSources, labelOfRef, relevantSources, relevantValues } from '../ui/slipChoices';
import {
  drawGhostPin,
  drawPart,
  drawPin,
  drawString,
  drawStringPts,
  Rope,
  strokePts,
  ThreadTags,
  type StringStyle,
  type ThreadMark,
} from '../ui/string';
import { SlipCard } from '../ui/SlipCard';
import { WallStrip, WallView, overWall, type WallItem } from '../ui/WallBoard';
import { ALARM, IncidentPlayer, LEVER, type IncidentHost } from '../ui/incidents';

type DeskState = 'intro' | 'idle' | 'arriving' | 'serving' | 'leaving' | 'closing' | 'report';

/** Stamp sprites (desk.stamps frames) for the clerk's stamps. */
const STAMP_FRAME: Record<'RECORD' | 'CONTEST' | 'HERON', number> = { RECORD: 3, CONTEST: 2, HERON: 5 };
const RACK_X = 466;
const RACK_Y = 311;
/** The stamps' names on the rack's lip, nudged apart so the widest still leave a gap at text size A++. */
const NAME_NUDGE = { RECORD: -3, CONTEST: 1, HERON: 3 } as const;
/** How high the carried stamp hovers over the desk. */
const STAMP_HOVER = 10;
/** A thread's pin takes this long to go in; the thread this long to be drawn out to it. */
const PIN_DROP_MS = 110;
const THREAD_DRAW_MS = 170;

/** Papers stack from depth 100 up to this (renumbered when they reach it); the stamp rack sits just above. */
const PAPER_MAX_DEPTH = 1100;
/** Above every paper, below the margin scrap (1300), panels (3000), dialogue (5000) and held stamps. */
const RACK_DEPTH = 1200;
const TRAY = new Phaser.Geom.Rectangle(90, 250, 56, 44);
const PREVIEW_IDLE = 'Point at an answer to read the slip it makes.';
const SLIP = { x: 486, y: 252, w: 150, h: 54 };
/** The COMPARE box (the spool of red thread and its pins), under the desk tools. */
const SPOOL = { x: 10, y: 318, w: 74 };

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
  private endShiftBtn: UIButton | null = null;
  /** SPACE pressed while the last petitioner was leaving. */
  private nextQueued = false;
  private questionBtn: UIButton | null = null;
  // the thread (always in hand) and the pen (out only to circle one entry)
  private pen = false;
  private modeButtons = new Map<string, UIButton>();
  private shownMode: string | null = null;
  private threadStart: XRef | null = null;
  /** The red thread taken up (COMPARE): entries take pins only then. */
  private comparing = false;
  /** The day's own way of working (Round 9). */
  private mech: DeskMechanics | null = null;
  /** Is the pointer over the canvas (the hand that holds the loose thread is drawn only then)? */
  private pointerIn = false;
  private compareNudges = 0;
  private spool: {
    c: Phaser.GameObjects.Container;
    spool: Phaser.GameObjects.Graphics;
    label: Phaser.GameObjects.Text;
  } | null = null;
  /** The card that asks which entry a contest is about. */
  private contestCard: Phaser.GameObjects.Container | null = null;
  private threadG!: Phaser.GameObjects.Graphics;
  private circleG!: Phaser.GameObjects.Graphics;
  private hintG!: Phaser.GameObjects.Graphics;
  private padLayer!: Phaser.GameObjects.Container;
  private padGroup!: Phaser.GameObjects.Graphics;
  private picker: Phaser.GameObjects.Container | null = null;
  // stamps
  private held: 'RECORD' | 'CONTEST' | 'HERON' | null = null;
  private stampCursor: Phaser.GameObjects.Container | null = null;
  private stampImg: Phaser.GameObjects.Image | null = null;
  private stampShadow: Phaser.GameObjects.Ellipse | null = null;
  private windingUp = false;
  private pressing = false;
  /** Where a stamp was taken from the rack, while the button is still down (drag it to a paper to stamp). */
  private rackGrab: { x: number; y: number } | null = null;
  /** The request tag on the counter. */
  private ticket: Phaser.GameObjects.Container | null = null;
  private rackStamps = new Map<string, Phaser.GameObjects.Image>();
  /** When each thread's pins went in (`${threadId}:a` / `:b`), and the loose end's. */
  private pinAt = new Map<string, number>();
  private looseAt = 0;
  /** A pin pulled out (a loose end let go), shown for a moment as it comes away. */
  private pulledPin: { x: number; y: number; at: number } | null = null;
  /** When a mismatch landed, per thread (it flashes along its length). */
  private flashThread = new Map<string, number>();
  /** The reading tag under the pointer: an entry's label and value, large, and what a click will do. */
  private readTag: Phaser.GameObjects.Container | null = null;
  private readKey = '';
  /** The line being typed into the speech bubble. */
  private speechTyping: Phaser.Time.TimerEvent | null = null;
  private speechFull = '';
  /** The key lettered on each stamp's plate, which moves with it. */
  private rackKeys = new Map<string, Phaser.GameObjects.Text>();
  /** The carried stamp's motion (a spring after the hand) and its lean. */
  private stampVel = { x: 0, y: 0 };
  private stampTilt = { a: 0, v: 0 };
  private windTremble: Phaser.Tweens.Tween | null = null;
  /** Where the impression will land. */
  private aimG: Phaser.GameObjects.Graphics | null = null;
  // misc
  private overlay: { close(): void } | null = null;
  private dialogue: DialogueBox | null = null;
  private phone!: Phaser.GameObjects.Image;
  private phoneRinging = false;
  private ringTimer = 0;
  private realAccum = 0;
  private bellRung = false;
  /** The Handbook page laid on the desk while it is a loose end of the thread. */
  private leaf: Phaser.GameObjects.Container | null = null;
  private tutorialCard: Phaser.GameObjects.Container | null = null;
  private truthText: Phaser.GameObjects.Text | null = null;
  private dragMoved = false;
  private ledgerSlipOffset = 0;
  private envelope: Phaser.GameObjects.Container | null = null;
  private focused: DocumentView | null = null;
  private hintsShown = new Set<string>();
  private bounceCount = 0;
  private partialCount = 0;
  private mismatchAt = 0;
  private bellG!: Phaser.GameObjects.Graphics;
  private tallyG!: Phaser.GameObjects.Graphics;
  private windowMask!: Phaser.Display.Masks.GeometryMask;
  private bellLabel!: Phaser.GameObjects.Text;
  private trayG!: Phaser.GameObjects.Graphics;
  private padPrev: boolean[] = [];
  tools!: DeskTools;
  coach!: Coach;

  constructor() {
    super('Desk');
  }

  create(): void {
    this.setupScene();
    this.deskState = 'intro';
    this.docViews.clear();
    this.officeShown = false;
    this.marginNote = null;
    this.pen = false;
    this.penSprite = null;
    this.slipCard = null;
    this.magnet = null;
    this.threadPress = null;
    this.tiedPins = [];
    this.threadStart = null;
    this.ticket = null;
    this.comparing = false;
    this.compareNudges = 0;
    this.spool = null;
    this.contestCard = null;
    this.held = null;
    this.windingUp = false;
    this.pressing = false;
    this.nextQueued = false;
    // The tween manager outlives a restart; never begin a day inside yesterday's hit-stop.
    this.tweens.timeScale = 1;
    this.overlay = null;
    this.dialogue = null;
    this.bellRung = false;
    this.leaf = null;
    this.phoneRinging = false;
    this.envelope = null;
    this.picker = null;
    this.focused = null;
    this.rackStamps.clear();
    this.mech = null;
    this.modeButtons.clear();
    this.shownMode = null;
    this.hintsShown.clear();
    this.bounceCount = 0;
    this.partialCount = 0;
    if (!services.session) newSession(defaultFamily(), 'DEVSEED1');
    this.sim = services.session as Game;
    this.sim.beginDay(); // idempotent: applies the day's unlocks, mail and scheduled capsules once
    this.shift =
      this.sim.shift && this.sim.shift.plan.day === this.sim.day && !this.sim.shift.ended
        ? this.sim.shift
        : this.sim.startShift();

    this.add.image(0, 0, 'desk.booth').setOrigin(0, 0);
    this.add.image(0, 144, 'desk.surface').setOrigin(0, 0);
    this.coach = new Coach(this, false);
    this.buildBooth();
    // Round 17: the office wall, where the clerk pins what he wants in sight.
    this.wall = new WallStrip(this, () => this.openWallView());
    this.buildDesk();
    this.buildStamps();
    this.buildInput();
    this.tools = new DeskTools(this);
    this.tools.build();
    // The day's own way of working (Round 9): the power cut, Oske at his door, Mr Fell's watch and hatch.
    this.mech = new DeskMechanics(this, this.shift);
    this.mech.build();
    this.hintG = this.add.graphics().setDepth(1240);
    this.circleG = this.add.graphics().setDepth(1250);
    this.tags = new ThreadTags(this, 1265);
    // Threads, circles and hints lie on the desk: above the papers and rack, under panels (3000).
    this.threadG = this.add.graphics().setDepth(1260);
    // Whatever came up the tube overnight is waiting in the basket.
    this.tools.tick(this.shift.clock);
    // Papers left on the desk for today.
    let notices = 0;
    this.shift.plan.deskDocs.forEach((d, i) => {
      if (!this.shift.references.get('')?.some((r) => r.id === d.id)) this.shift.receive(d, true);
      // On the wall already (Round 17): it stays up there, not on the desk.
      if (this.onWall(d.id)) return;
      // A notice slip: folded on the mat above the circular, its heading showing, waiting to be read and pinned.
      if (d.type === 'notice') {
        this.placeDoc({ ...d, reference: true, persistent: true }, 404, 300 - 16 * notices++, false).fold(
          true,
          false,
        );
        return;
      }
      // The day's circular comes folded, on the mat at the right, out of the way of the day's papers (Round 14).
      if (d.type === 'circular')
        this.placeDoc({ ...d, reference: true, persistent: true }, 404, 316, false).fold(true, false);
      // A letter for Oske (Round 16): on the mat right of the permit, where nothing else lands, waiting to go up to him.
      // (Not when it has already gone up or been opened: the day's plan is cached, and a replayed day keeps it.)
      else if (d.type === 'tray_letter') {
        if (this.sim.trayLetterWaiting(d.id))
          this.placeDoc({ ...d, reference: true, persistent: true }, 366, 296, false);
      } else this.placeDoc({ ...d, reference: true, persistent: true }, 156 + i * 150, 150 + i * 12, false);
    });

    this.refreshWall();
    services.audio.stop('music', 1500);
    services.audio.ambience('ambience.office', { fadeMs: 1200 });
    this.fadeIn(600);
    this.updateClock();
    this.refreshPad();

    const intro = this.shift.plan.script?.shiftIntro;
    if (intro && this.shift.processed === 0 && !this.sim.state.flags[`seen:${intro}`]) {
      this.sim.setFlag(`seen:${intro}`);
      this.time.delayedCall(700, () => this.runDialogue(intro, undefined, () => this.toIdle()));
    } else this.toIdle();
  }

  // ------------------------------------------------------------------ building

  private buildBooth(): void {
    const d = this.shift.plan.date;
    this.txt(460, 16, MONTHS[d.m - 1]!.toUpperCase(), {
      face: 'label',
      size: 5,
      color: PAL.paperLight,
      align: 'center',
    }).setOrigin(0.5, 0);
    this.txt(460, 30, String(d.d), {
      face: 'stone',
      size: 20,
      color: PAL.ink,
      align: 'center',
      bold: true,
      fixedFace: true,
    }).setOrigin(0.5, 0);
    this.txt(460, 60, `${WEEKDAYS[weekdayIndex(d)]}\n${formatOfficial(d)}`, {
      face: 'type',
      size: 5,
      color: PAL.inkSoft,
      align: 'center',
    }).setOrigin(0.5, 0);
    const cal = this.add.zone(434, 14, 52, 64).setOrigin(0, 0).setInteractive({ useHandCursor: true });
    cal.on('pointerdown', () => (this.pressedEnd = { kind: 'calendar' }));
    cal.on('pointerup', () => this.endPointUp({ kind: 'calendar' }));
    this.coach.anchor('calendar', 434, 14, 52, 64);
    // Clock
    this.clockG = this.add.graphics();
    this.timeText = this.txt(391, 69, '', {
      face: 'label',
      size: 5,
      color: PAL.ink,
      align: 'center',
    }).setOrigin(0.5, 0);
    // With the shift timer off (Settings) the clock barely moves, so the clerk ends the day himself.
    this.endShiftBtn = this.button(412, 82, 'END SHIFT', () => this.endShiftByHand(), {
      w: 48,
      h: 11,
      size: 5,
      face: 'label',
      bg: PAL.paper,
      bgHover: PAL.paperLight,
      border: PAL.ink,
    });
    this.endShiftBtn.container.setVisible(false);
    this.coach.anchor('clock', 370, 18, 46, 60);
    // Quota tally, and the forms-in-use notice, on the board.
    this.tallyText = this.txt(512, 21, '', { face: 'hand', size: 7, color: PAL.ink });
    this.tallyG = this.add.graphics();
    // The notice: a key to the permits in force (their colours), and a story form's revision on its day.
    // (No permits on a day with no everyday business: the Reunion Registry.)
    const permits = this.shift.plan.script?.flags?.epilogue
      ? []
      : PERMIT_FORMS.filter((f) => this.sim.day >= PERMIT_FROM_DAY[f]);
    const ng = this.add.graphics();
    // The notice card itself, pinned at its head (the pin used to sit on the first line of the key).
    const revs = this.formsNotice();
    const revLines = revs ? revs.split('\n').length : 0;
    const cardH = Math.max(14, 7 + permits.length * 7 + revLines * 6);
    ng.fillStyle(0x000000, 0.22).fillRect(548, 20, 42, cardH);
    ng.fillStyle(PAL.paperLight, 1).fillRect(546, 18, 42, cardH);
    ng.lineStyle(1, PAL.paperShadow, 1).strokeRect(546.5, 18.5, 41, cardH - 1);
    ng.fillStyle(PAL.stampBlue, 1).fillCircle(567, 18, 1.8);
    permits.forEach((f, i) => {
      const tint = parseInt(services.content.docTypeById.get(PERMIT_DOC[f])?.tint?.slice(1) ?? 'b8a888', 16);
      ng.fillStyle(tint, 1).fillRect(549, 23 + i * 7, 5, 5);
      ng.lineStyle(1, PAL.ink, 0.5).strokeRect(549.5, 23.5 + i * 7, 4, 4);
      fitLabel(
        this.txt(556, 22.5 + i * 7, PERMIT_SHORT[f], { face: 'label', size: 5, color: PAL.ink }),
        30,
        7,
      );
    });
    if (revs)
      fitLabel(
        this.txt(549, 23 + permits.length * 7, revs, {
          face: 'type',
          size: 5,
          color: PAL.ink,
          lineSpacing: 0,
        }),
        37,
        revLines * 6 + 1,
      );
    if (!permits.length && !revs)
      this.txt(567, 22, '—', { face: 'label', size: 5, color: PAL.inkFaded, align: 'center' }).setOrigin(
        0.5,
        0,
      );
    // (Round 17: the day's notices are papers now, pinned by the clerk on the office wall: WallBoard.)
    const nz = this.add.zone(546, 18, 42, cardH).setOrigin(0, 0).setInteractive({ useHandCursor: true });
    nz.on('pointerup', () =>
      toast(
        this,
        `Permits in force: ${permits.map((f) => services.content.docTypeById.get(PERMIT_DOC[f])?.title).join(', ')}.${revs ? ` Forms today: ${revs.replace(/\n/g, ' · ')}.` : ''}`,
        'info',
        150,
      ),
    );
    this.coach.anchor('quota', 504, 14, 86, 50);
    // Speech
    this.speechBg = this.add.graphics();
    this.speech = this.txt(220, 18, '', { face: 'ui', size: 7, color: PAL.ink, wrap: 104, lineSpacing: 1 });
    // Room either side: its first letter was cut by a pixel, and asides are set in italic (B-144).
    this.speech.setPadding(1, 0, 3, 1).setDepth(50);
    this.speechBg.setDepth(49);
    this.coach.anchor('window', 20, 10, 320, 110);
    // People are seen through the glass only: they rise from behind the counter and sink behind it again
    // (they used to slide down over the counter and onto the desk).
    this.windowMask = this.make.graphics({}).fillRect(10, 4, 324, 119).createGeometryMask();
    // The face at the window: an end of a thread, or a thing to circle (a stranger's photograph).
    const face = this.add.zone(136, 40, 72, 80).setOrigin(0, 0).setInteractive();
    face.on('pointerdown', () => this.shift.current?.petitioner && (this.pressedEnd = { kind: 'face' }));
    face.on(
      'pointerover',
      () =>
        this.shift.current?.petitioner &&
        this.deskState === 'serving' &&
        !this.held &&
        this.input.setDefaultCursor('crosshair'),
    );
    face.on(
      'pointerout',
      () => !this.held && this.input.setDefaultCursor(this.pen ? 'crosshair' : 'default'),
    );
    face.on(
      'pointerup',
      () =>
        this.shift.current?.petitioner && this.deskState === 'serving' && this.endPointUp({ kind: 'face' }),
    );
    // The bell on the counter: call the next petitioner.
    const bell = this.add.graphics();
    bell.fillStyle(PAL.brass, 1).fillEllipse(306, 133, 18, 8).fillRect(304, 126, 4, 4);
    bell.fillStyle(PAL.woodDark, 1).fillRect(296, 136, 20, 3);
    this.bellG = bell;
    const bellZone = this.add.zone(290, 122, 34, 20).setOrigin(0, 0).setInteractive({ useHandCursor: true });
    bellZone.on('pointerup', () => this.callNext());
    this.bellLabel = this.txt(262, 128, 'NEXT', { face: 'label', size: 5, color: PAL.paperLight });
    // Round 18 (D-094): Help at the desk, any time: today's notices, and whether one is about the person at the window.
    const help = this.button(320, 124, '?', () => openHelp(this, this.sim, deskHelp(this.sim, this.shift), t('help.desk')), { w: 16, h: 14, size: 7, face: 'label', bg: PAL.sootDark, bgHover: PAL.soot, border: PAL.brass, textColor: PAL.paperLight });
    this.coach.anchor('help', 318, 122, 20, 18);
    void help;
    this.buildCounterFixtures();
    this.coach.anchor('bell', 258, 120, 66, 24);
  }

  /** The pinned notice of form revisions in use today (a second route for revision faults). */
  private formsNotice(): string {
    const rev = this.sim.analysisContext().params.revision;
    // Only the forms that come to the window today (most days, none: everyday business is permits).
    const today = new Set(this.shift.plan.cases.map((c) => c.form as string));
    return Object.entries(rev)
      .filter(([f]) => f !== 'P-4' && f !== 'RR-1' && today.has(f))
      .map(([f, r]) => `${f} r${r}`)
      .join('\n');
  }

  private buildDesk(): void {
    if (this.sim.hasTool('rulebook')) {
      const binder = this.add
        .image(12, 156, 'desk.binder_closed')
        .setOrigin(0, 0)
        .setInteractive({ useHandCursor: true });
      binder.on('pointerup', () => this.openRulebook());
      this.txt(47, 243, `HANDBOOK${keyHint(services.settings.keys.rulebook)}`, {
        face: 'label',
        size: 5,
        color: PAL.paperLight,
        align: 'center',
      }).setOrigin(0.5, 0);
      this.coach.anchor('rulebook', 10, 154, 76, 100);
    }
    const K = services.settings.keys;
    const tool = (id: string, y: number, label: string, fn: () => void, show = true) => {
      const b = this.button(10, y, label, fn, {
        w: 74,
        h: 13,
        size: 5.5,
        face: 'label',
        bg: PAL.woodDark,
        bgHover: PAL.wood,
        border: PAL.brass,
        textColor: PAL.paperLight,
      });
      b.container.setVisible(show);
      this.modeButtons.set(id, b);
      this.coach.anchor(id, 8, y - 2, 78, 17);
    };
    // The pen comes out when a contest needs it; the red thread has its own spool (COMPARE).
    tool('lamp', 252, `LAMP${keyHint(K.lamp)}`, () => this.tools.cycleLamp(), true);
    tool('notebook', 266, `NOTEBOOK${keyHint(K.notebook)}`, () => this.tools.openNotebook(), true);
    // (Round 17: DRAWER and TIDY share a row; the instruments have the next.)
    const half = (id: string, x: number, y: number, label: string, fn: () => void, show = true) => {
      const b = this.button(x, y, label, fn, {
        w: 36,
        h: 13,
        size: 5,
        face: 'label',
        bg: PAL.woodDark,
        bgHover: PAL.wood,
        border: PAL.brass,
        textColor: PAL.paperLight,
      });
      b.container.setVisible(show);
      this.modeButtons.set(id, b);
      this.coach.anchor(id, x - 2, y - 2, 40, 17);
    };
    half('drawer', 10, 280, 'DRAWER', () => this.tools.openDrawer());
    half('tidy', 48, 280, `TIDY${keyHint(K.tidy)}`, () => this.tidy());
    half(
      'loupe',
      10,
      294,
      `LOUPE${keyHint(K.loupe)}`,
      () => this.tools.toggle('loupe'),
      this.sim.hasTool('loupe'),
    );
    half(
      'reagent',
      48,
      294,
      `REAGENT${keyHint(K.reagent)}`,
      () => this.tools.toggle('reagent'),
      this.sim.hasTool('reagent'),
    );
    this.buildSpool();
    this.coach.anchor('thread', 148, 146, 336, 212);
    this.coach.anchor('pen', 148, 146, 336, 212);
    // Oske's tray, by the door end of the desk.
    const tray = this.add.graphics();
    tray.fillStyle(0x000000, 0.25).fillRect(TRAY.x + 2, TRAY.y + 3, TRAY.width, TRAY.height);
    tray.lineStyle(1, PAL.steel, 1);
    for (let x = TRAY.x; x <= TRAY.right; x += 6) tray.lineBetween(x, TRAY.y + 8, x + 2, TRAY.bottom);
    tray
      .lineStyle(1.5, PAL.steelDark, 1)
      .strokeRect(TRAY.x + 0.5, TRAY.y + 8.5, TRAY.width - 1, TRAY.height - 9);
    this.txt(TRAY.centerX, TRAY.y, "OSKE'S TRAY", {
      face: 'label',
      size: 5,
      color: PAL.paperLight,
      align: 'center',
    }).setOrigin(0.5, 0);
    this.trayG = tray;
    this.coach.anchor('tray', TRAY.x - 2, TRAY.y - 2, TRAY.width + 4, TRAY.height + 4);
    // Phone
    this.phone = this.add
      .image(96, 300, 'desk.phone')
      .setOrigin(0, 0)
      .setScale(0.8)
      .setInteractive({ useHandCursor: true });
    this.phone.on('pointerup', () => this.answerPhone());
    this.phone.setVisible(this.sim.hasTool('phone') || !!this.shift.plan.script?.calls.length);
    this.coach.anchor('phone', 94, 298, 50, 44);
    // Terminal
    if (this.sim.hasTool('terminal')) {
      const term = this.add
        .image(500, 150, 'desk.terminal')
        .setOrigin(0, 0)
        .setInteractive({ useHandCursor: true });
      term.on('pointerup', () => this.openTerminal());
      this.txt(566, 170, `CIVIC\nLEDGER${keyHint(K.terminal) ? `\n\n(${K.terminal})` : ''}`, {
        face: 'terminal',
        size: 8,
        color: PAL.terminalGreen,
        align: 'center',
      }).setOrigin(0.5, 0);
      this.coach.anchor('terminal', 498, 148, 138, 104);
    }
    // The pad: threads pulled, or the correction slip when one is clipped.
    // The slip pad, like the stamp rack, stays above the papers: a paper must never hide the slip.
    this.padGroup = this.add.graphics().setDepth(RACK_DEPTH);
    this.padLayer = this.add.container(0, 0).setDepth(RACK_DEPTH);
    this.coach.anchor('slip', SLIP.x - 2, SLIP.y - 2, SLIP.w + 4, SLIP.h + 4);
    this.coach.anchor('findings', SLIP.x - 2, SLIP.y - 2, SLIP.w + 4, SLIP.h + 4);
    this.coach.anchor('papers', 148, 146, 336, 212);
    // The answer, for testing (F3 in dev builds; "Show the answers" in developer mode, docs/DEVMODE.md).
    this.truthText = this.txt(150, 148, '', { face: 'terminal', size: 7, color: 0xff7060, wrap: 330 })
      .setDepth(9000)
      .setVisible(false);
    this.truthText.setBackgroundColor('#000000cc').setPadding(3, 2, 3, 2);
  }

  private buildStamps(): void {
    // The rack stands above the papers (they slide under it), so a stamp is always within reach.
    this.add.image(458, 318, 'desk.stamp_rack').setOrigin(0, 0).setDepth(RACK_DEPTH);
    const available: ('RECORD' | 'CONTEST' | 'HERON')[] = ['RECORD', 'CONTEST'];
    if (this.sim.hasTool('heron') || this.sim.state.act5.heronStamp) available.push('HERON');
    const K = services.settings.keys;
    const keyFor = { RECORD: K.stampRecord, CONTEST: K.stampContest, HERON: K.stampHeron };
    const names = { RECORD: 'SO RECORDED', CONTEST: 'CONTESTED', HERON: 'HERON' };
    available.forEach((s, i) => {
      const x = RACK_X + i * 36;
      const img = this.add
        .image(x, RACK_Y, 'desk.stamps', STAMP_FRAME[s])
        .setOrigin(0, 0)
        .setDepth(RACK_DEPTH)
        .setInteractive({ useHandCursor: true, pixelPerfect: false });
      if (s === 'HERON') img.setTint(0xb8e0d0);
      // The key, lettered on the stamp's ivory plate; its name, on the rack's lip below.
      // No keyboard on a touch screen: the plate is left blank.
      const key = this.txt(x + 17, RACK_Y + 30.5, keyHint(keyFor[s]) ? shownKey(keyFor[s]) : '', {
        face: 'label',
        size: 5,
        color: PAL.ink,
        align: 'center',
      })
        .setOrigin(0.5)
        .setDepth(RACK_DEPTH + 1);
      fitLabel(key, 16, 6);
      // No keyboard on a touch screen: the plate stays blank.
      key.setVisible(!keyHint(keyFor[s]) === false);
      this.rackKeys.set(s, key);
      const name = this.txt(x + 17 + NAME_NUDGE[s], 354, names[s], {
        face: 'label',
        size: 5,
        color: PAL.paperLight,
        align: 'center',
      })
        .setOrigin(0.5)
        .setDepth(RACK_DEPTH + 1);
      // "SO RECORDED" may use the width its shorter neighbour leaves free (it squashed at text scale 1.3);
      // the names stand a little apart (NAME_NUDGE), or at 1.3 they ran together on a phone.
      fitLabel(name, s === 'RECORD' ? 40 : 34, 6);
      img.on('pointerdown', (p: Phaser.Input.Pointer) => {
        p.event.stopPropagation();
        if (this.held === s) this.dropStamp();
        else {
          this.pickStamp(s);
          if (this.held === s) this.rackGrab = { x: p.worldX, y: p.worldY };
        }
      });
      img.on('pointerover', () => {
        if (this.held === s) return;
        this.tweens.add({ targets: [img, key], y: `-=${3 - (RACK_Y - img.y)}`, duration: 80 });
        services.audio.sfx('sfx.stamp_rattle', { volume: 0.25, rate: 0.9 + Math.random() * 0.3, ui: true });
      });
      img.on('pointerout', () =>
        this.tweens.add({
          targets: [img, key],
          y: (t: Phaser.GameObjects.GameObject) => (t === img ? RACK_Y : RACK_Y + 30.5),
          duration: 80,
        }),
      );
      this.rackStamps.set(s, img);
    });
    this.coach.anchor('stamps', 456, 306, 30 + available.length * 36, 54);
  }

  private buildInput(): void {
    const kb = this.input.keyboard;
    if (!kb) return;
    const K = services.settings.keys;
    const free = () => !this.overlay && !this.dialogue && !this.picker && !this.contestCard;
    // TAB takes up the red thread (COMPARE), or puts it down.
    kb.on(`keydown-${K.thread}`, (e: KeyboardEvent) => {
      e.preventDefault();
      if (free()) this.setCompare(!this.comparing);
    });
    // The pen, straight away: circle the wrong entry (the contest card offers the same).
    kb.on(`keydown-${K.pen}`, () => this.sim.hasTool('crossref') && free() && this.setPen(!this.pen));
    kb.on(`keydown-${K.next}`, () => {
      // A lesson card waiting for "Next"/"Got it" takes SPACE first; otherwise it would swallow it silently.
      if (this.coach.blocking) this.coach.advance();
      // Pressed while the last petitioner is still going: the next one is called as soon as he has gone.
      else if (free() && this.deskState === 'leaving') this.nextQueued = true;
      else if (free()) this.callNext();
    });
    kb.on(`keydown-${K.confirm}`, () => {
      if (!free() || !this.held) return;
      // Keyboard play: the held stamp comes down in the middle of the request form.
      const v = this.requestView();
      if (!v) return;
      // It is meant for the request: bring the request to the top (and open it) so a paper lying over
      // its middle can't take the ink instead.
      if (v.folded) this.toggleFold(v);
      this.raise(v);
      const m = v.getWorldTransformMatrix();
      this.windUp();
      this.time.delayedCall(160, () =>
        this.slam(m.getX(v.dw * 0.55, v.dh * 0.62), m.getY(v.dw * 0.55, v.dh * 0.62)),
      );
    });
    kb.on(`keydown-${K.tray}`, () => free() && this.deskState === 'serving' && this.toTray());
    // Round 17: the shutter and the alarm (they matter only while something is happening at the window).
    kb.on(`keydown-${K.shutter}`, () => this.incident?.key(K.shutter));
    kb.on(`keydown-${K.alarm}`, () => this.incident?.key(K.alarm));
    kb.on(`keydown-${K.question}`, () => free() && this.question());
    kb.on(`keydown-${K.tidy}`, () => free() && this.tidy());
    kb.on(`keydown-${K.focusNext}`, () => free() && this.moveFocus_(1));
    kb.on(`keydown-${K.focusPrev}`, () => free() && this.moveFocus_(-1));
    kb.on(`keydown-${K.corner}`, () => {
      if (this.focused && free()) this.toggleFold(this.focused);
    });
    kb.on(`keydown-${K.rulebook}`, () => free() && this.openRulebook());
    kb.on(`keydown-${K.terminal}`, () => free() && this.openTerminal());
    const escape = () => {
      if (this.picker) this.closePicker();
      else if (this.contestCard) this.closeContestCard();
      else if (this.held) this.dropStamp();
      else if (this.overlay) this.overlay.close();
      else if (this.threadStart) this.letGo();
      else if (this.comparing) this.setCompare(false);
      else if (this.pen) this.setPen(false);
      else if (this.tools.mode) this.tools.off();
      else if (!this.dialogue && !this.pressing) this.openPause();
    };
    kb.on(`keydown-${K.pause}`, escape);
    // No ESC on a phone: the same thing from a button in the corner of the booth.
    if (isTouchDevice())
      this.button(614, 22, '☰', escape, {
        w: 22,
        h: 16,
        size: 9,
        bg: PAL.sootDark,
        bgHover: PAL.soot,
        border: PAL.paperDark,
        textColor: PAL.paperLight,
      }).container.setDepth(9500);
    kb.on(`keydown-${K.stampRecord}`, () => free() && this.pickStamp('RECORD'));
    kb.on(`keydown-${K.stampContest}`, () => free() && this.pickStamp('CONTEST'));
    kb.on(`keydown-${K.stampHeron}`, () => free() && this.rackStamps.has('HERON') && this.pickStamp('HERON'));
    // A held stamp: press anywhere to raise it, let go to bring it down.
    this.input.on('pointerdown', (p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      this.finishSpeech();
      // A new press is a new gesture: a paper dragged earlier must not swallow this one's pointerup (a thread
      // started on the face or the calendar used to be lost after any paper had been moved).
      if (!over.some((o) => [...this.docViews.values()].includes(o as DocumentView))) this.dragMoved = false;
      if (p.rightButtonDown()) {
        if (this.held) this.dropStamp();
        else if (this.threadStart) this.letGo();
        else if (this.comparing) this.setCompare(false);
        else if (this.pen) this.setPen(false);
        return;
      }
      // Round 17: with the thread in hand, a click on a tied thread's pin pulls it out (the thread goes).
      if (
        this.comparing &&
        !this.held &&
        !this.pen &&
        !this.threadStart &&
        this.pullPinAt(p.worldX, p.worldY)
      )
        return;
      const onRack = over.some((o) => [...this.rackStamps.values()].includes(o as Phaser.GameObjects.Image));
      // Anywhere on the desk, or on a paper wherever it lies (one dragged up over the counter can be stamped too).
      if (this.held && !this.pressing && !onRack && (p.worldY > 140 || this.topDocAt(p.worldX, p.worldY)))
        this.windUp();
    });
    this.input.on('pointerup', (p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      const grab = this.rackGrab;
      this.rackGrab = null;
      // A second finger came down (a pinch to look closer, src/app/touchZoom.ts): this touch never happened.
      // A stamp held up comes back down unpressed; a thread end held stays held.
      if (p.wasCanceled) {
        if (this.windingUp) this.lowerStamp();
        this.pressedEnd = null;
        return;
      }
      if (this.held && this.windingUp) this.slam(p.worldX, p.worldY);
      // Taken from the rack and carried to a paper with the button still down: let go, and it comes down there.
      else if (
        this.held &&
        grab &&
        Phaser.Math.Distance.Between(grab.x, grab.y, p.worldX, p.worldY) > 40 &&
        this.topDocAt(p.worldX, p.worldY)
      ) {
        this.windUp();
        this.time.delayedCall(70, () => this.slam(p.worldX, p.worldY));
      }
      // A loose thread end let go over the bare desk (nothing there to tie it to) is dropped.
      else if (this.threadStart && !over.length && !this.held && !p.rightButtonReleased()) this.letGo();
      this.pressedEnd = null;
      this.threadPress = null;
    });
    this.pointerIn = false;
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      this.pointerIn = true;
      this.hoverFields(p.worldX, p.worldY);
    });
    this.input.on('pointerdown', () => (this.pointerIn = true));
    this.input.on(Phaser.Input.Events.GAME_OUT, () => (this.pointerIn = false));
    this.input.on(Phaser.Input.Events.GAME_OVER, () => (this.pointerIn = true));
    this.input.mouse?.disableContextMenu();
  }

  protected override wantsTabForFocus(): boolean {
    return false;
  }

  // ------------------------------------------------------------------ flow

  private marginNote: Phaser.GameObjects.Container | null = null;
  private officeShown = false;
  /** `${caseId}:${field}` whose TRUE value was deliberately chosen (so a null reads "— none", not a blank). */
  private valueChosenFor: string | null = null;

  private toIdle(): void {
    this.deskState = 'idle';
    // What the staff are talking about today, before the first in the queue.
    if (this.shift.processed === 0 && !this.officeShown) {
      this.officeShown = true;
      const office = officeToday(this.sim);
      if (office.length) this.margin({ id: 'office', text: office.join(' '), linger: null });
    }
    this.speech.setText('');
    this.speechBg.clear();
    this.refreshTally();
    if (this.shift.over) this.endOfDay();
    else if (this.shift.processed === 0)
      this.say('(Ring the bell or press SPACE to call the next in the queue.)', true);
    this.coach.offer('desk.basics');
    this.coach.offer('desk.powers');
  }

  private callNext(): void {
    if (this.deskState !== 'idle' || this.dialogue || this.overlay) return;
    if (this.shift.over) return this.endOfDay();
    const c = this.shift.next();
    if (!c) return this.endOfDay();
    this.deskState = 'arriving';
    this.coach.event('bell');
    services.audio.sfx('sfx.footsteps', { volume: 0.5 });
    this.mismatchAt = 0;
    if (c.petitioner) this.walkIn(c, () => this.arrive(c));
    else this.arrive(c);
  }

  /** Where the face at the window stands (the centre of the 64-wide portrait box) and its top. */
  private static readonly FACE = { x: 172, y: 42 };

  /** The person's side-on look: their spec, with a drawn character's colours taken from the drawing. */
  private walkerSpec(c: Case): WalkerSpec | null {
    const p = c.petitioner;
    if (!p) return null;
    const spec = { ...(p.portrait as WalkerSpec) };
    const key = p.portraitKey;
    if (key && this.textures.exists(key)) {
      const at = (x: number, y: number) => this.textures.getPixel(x, y, key);
      const hair = at(32, 16),
        coat = at(32, 74),
        skin = at(22, 38);
      if (hair && hair.alpha > 0) spec.hairTint = hair.color;
      if (coat && coat.alpha > 0) spec.clothesTint = coat.color;
      if (skin && skin.alpha > 0) spec.skinTone = skin.color;
      spec.sampled = true;
    }
    return spec;
  }

  /**
   * The bell: the next in the queue steps out on the right, walks across the glass side-on, stops at the
   * grille and turns to face the clerk. (Reduced motion: they are simply there.)
   */
  private walkIn(c: Case, done: () => void): void {
    const p = c.petitioner;
    if (!p) return done();
    const { x: CX, y: Y } = DeskScene.FACE;
    const front = this.add.container(CX, Y).setDepth(5);
    front.add(makePortrait(this, -PORTRAIT_W / 2, 0, p.portrait as never, p.portraitKey));
    front.setMask(this.windowMask);
    this.portrait = front;
    if (services.settings.reducedMotion) {
      front.setAlpha(0);
      this.tweens.add({ targets: front, alpha: 1, duration: 250, onComplete: done });
      return;
    }
    front.setVisible(false).setScale(0, 1);
    const from = 372;
    const w = makeWalker(this, this.walkerSpec(c), from, Y);
    w.container.setDepth(5).setMask(this.windowMask);
    const walk = { t: 0 };
    this.tweens.add({
      targets: walk,
      t: 1,
      duration: 950,
      ease: 'Sine.easeOut',
      onUpdate: () => {
        w.container.x = from + (CX - from) * walk.t;
        w.pose(walk.t * Math.PI * 5);
      },
      onComplete: () => {
        w.pose(0);
        // The turn: side-on narrows to nothing, the face opens out from the middle.
        this.tweens.add({
          targets: w.container,
          scaleX: 0,
          duration: 80,
          ease: 'Sine.easeIn',
          onComplete: () => {
            w.container.destroy();
            if (!front.active) return done();
            front.setVisible(true);
            this.tweens.add({
              targets: front,
              scaleX: 1,
              duration: 140,
              ease: 'Back.easeOut',
              onComplete: done,
            });
          },
        });
      },
    });
  }

  /** Done: they turn away from the glass and walk off to the left. */
  private walkOut(front: Phaser.GameObjects.Container, c: Case): void {
    if (services.settings.reducedMotion || !c.petitioner) {
      this.tweens.add({ targets: front, alpha: 0, duration: 300, onComplete: () => front.destroy() });
      return;
    }
    this.tweens.add({
      targets: front,
      scaleX: 0,
      duration: 90,
      ease: 'Sine.easeIn',
      onComplete: () => {
        const x0 = front.x;
        front.destroy();
        const w = makeWalker(this, this.walkerSpec(c), x0, DeskScene.FACE.y);
        w.container.setDepth(5).setMask(this.windowMask).setScale(0, 1);
        this.tweens.add({ targets: w.container, scaleX: 1, duration: 90, ease: 'Sine.easeOut' });
        const walk = { t: 0 };
        this.tweens.add({
          targets: walk,
          t: 1,
          delay: 90,
          duration: 1000,
          ease: 'Sine.easeIn',
          onUpdate: () => {
            w.container.x = x0 + (-50 - x0) * walk.t;
            w.pose(walk.t * Math.PI * 5);
          },
          onComplete: () => w.container.destroy(),
        });
      },
    });
  }

  /** Once on a touch screen, when the first papers are down: two fingers look closer (src/app/touchZoom.ts). */
  private pinchHint(): void {
    if (!isTouchDevice()) return;
    try {
      if (localStorage.getItem('ledger.pinchHint')) return;
      localStorage.setItem('ledger.pinchHint', '1');
    } catch {
      return;
    }
    this.time.delayedCall(1600, () => toast(this, t('touch.pinchHint'), 'info', 196));
  }

  private arrive(c: Case): void {
    this.deskState = 'serving';
    // Round 18 (flow): from the second person on, the day's memos (read by now) go back folded on the mat, so the
    // window's papers land on a clear desk. Unfold one by its corner to read it again.
    if (this.shift.processed >= 1) {
      let k = 0;
      for (const v of this.docViews.values()) {
        if (!v.doc.persistent || v.folded || ['tray_letter', 'notice', 'circular'].includes(v.doc.type)) continue;
        v.fold(true);
        this.tweens.add({ targets: v, x: 404, y: 268 - 16 * k++, rotation: 0, duration: 260, ease: 'Sine.easeOut' });
      }
    }
    if (c.petitioner) {
      // Round 16: no tag on the counter. They say who they are and what they want; then, plainly, the request
      // itself (a moment later, in its own bubble, so a long story doesn't bury it). ASK has them say it again.
      const first = [
        timelyGreeting(c.petitioner.greet, this.shift.clock),
        c.petitioner.purpose,
        c.petitioner.bribe ? c.petitioner.bribeLine : '',
      ]
        .filter(Boolean)
        .join(' ');
      const plain = this.requestSaid(c);
      this.say(first);
      this.asked = 0;
      if (plain) {
        const token = this.speechToken;
        this.time.delayedCall(
          16 * first.length + 1700,
          () =>
            token === this.speechToken &&
            this.shift.current === c &&
            this.deskState === 'serving' &&
            this.say(plain),
        );
      }
      this.askBtn?.container.destroy();
      this.askBtn = this.button(222, 104, 'ASK', () => this.ask(c), {
        w: 30,
        h: 12,
        size: 6,
        face: 'label',
        bg: PAL.paper,
        bgHover: PAL.paperLight,
        border: PAL.ink,
      });
      this.coach.anchor('ticket', 220, 102, 34, 16);
      if (c.petitioner.bribe) this.showEnvelope(c.petitioner.bribe);
    }
    // (A paper a notice demands stays in the bearer's pocket until ASKed for: Round 18.)
    const shown = c.docs.filter((d) => !d.held);
    const req = shown.find((d) => d.type.startsWith('form_')) ?? shown[0];
    const rest = shown.filter((d) => d !== req).sort((a, b) => this.area(b) - this.area(a));
    // A permit and its booklet (Round 7): the permit low on the left, the booklet high on the right, neither
    // hiding a word of the other. The permit first, then (a beat later) the booklet.
    if (req && isPermitForm(c.form) && rest.length <= 1) {
      this.placeDoc(req, 150, 226, true);
      if (rest[0]) this.placeDoc(rest[0], 330, 148, true, 360);
      rest.length = 0;
    } else if (req) this.placeDoc(req, 150, 148, true);
    // The other papers fan down the right of the request, spread over the whole height of the desk (they
    // used to stack 40 px apart, the second hiding most of the first — a certificate's date of birth under
    // the booklet on the very first case).
    const heights = rest.map((d) => this.size(d).h);
    rest.forEach((d, i) => {
      const k = rest.length > 1 ? i / (rest.length - 1) : 0;
      const y = 150 + k * Math.max(0, 206 - (heights[i] ?? 0));
      this.placeDoc(d, 318 + (i % 2) * 14, Math.max(150 + i * 30, Math.round(y)), true, 300 + i * 220);
    });
    if (c.tutorial.length) this.showTutorial(c.tutorial);
    this.pinchHint();
    this.refreshPad();
    this.refreshQuestion();
    this.refreshTruth();
    // Now and then something on the papers sets him thinking (sparing; see innerLife.thoughtFor).
    const thought = thoughtFor(this.sim, c);
    if (thought) this.time.delayedCall(1800, () => this.margin(thought));
    // Day 1: Oske teaches one thing per petitioner.
    const lessons: Record<string, string> = {
      'd1.c1': 'desk.first-case',
      'd1.c2': 'desk.contest',
      'd1.c3': 'desk.calendar',
      'd1.c4': 'desk.tray',
    };
    this.time.delayedCall(500, () => this.coach.offer(lessons[c.id] ?? 'desk.thread'));
    // Round 18: the first day a notice asks for a paper, the tray or a look-up, Oske says how notices work.
    if (this.sim.rules().some((r) => r.demand || r.tray || r.lookup)) this.time.delayedCall(700, () => this.coach.offer('desk.notices'));
  }

  /** What the request comes to, as they say it (Round 16: the tag on the counter is gone). */
  private requestSaid(c: Case): string {
    const req = requestDoc(c);
    return req ? this.sim.text(requestSpeech(c.form, req.values)) : '';
  }

  /** His pencil on a scrap tucked into the corner of the window glass. One at a time. */
  private margin(t: MarginThought): void {
    this.marginNote?.destroy();
    // Above the request tag on the counter (y 124), however long the thought runs.
    this.marginNote = showMargin(this, t, 16, 18, 102);
  }

  private area(d: Doc): number {
    const s = this.size(d);
    return s.w * s.h;
  }

  private size(d: Doc): { w: number; h: number } {
    const t = docType(services.content, d);
    const img = t ? (this.textures.get(t.stock).getSourceImage() as HTMLImageElement) : null;
    return img ? { w: img.width, h: img.height } : { w: 0, h: 0 };
  }

  /** How many times ASK has been pressed for this person (Round 16). */
  private asked = 0;
  /** Bumped by each new line at the window, so a delayed line knows it has been overtaken. */
  private speechToken = 0;

  /**
   * ASK (Round 16): first, they say again what they want; then, if there is more to it, why the papers are as
   * they are (the old ASK); after that, the request again.
   */
  private ask(c: Case): void {
    // Round 18 (D-093): a notice demands a paper of this bearer: the first ASK asks for it. Handed over, it is laid on
    // the desk; none to show, they say so.
    const waiting = this.shift.demandWaiting();
    if (waiting) {
      const got = this.shift.askForPaper();
      this.speechToken++;
      this.say(`Your ${waiting.title}, please.`, true);
      const token = this.speechToken;
      this.time.delayedCall(1100, () => {
        if (token !== this.speechToken || this.shift.current !== c) return;
        if (got?.line) this.say(got.line);
        if (got?.doc) {
          services.audio.sfx('sfx.paper', { volume: 0.5 });
          this.placeDoc(got.doc, 160, 136, true);
        }
        this.updateClock();
      });
      return;
    }
    this.asked++;
    this.speechToken++;
    const why = c.petitioner?.ask[0];
    if (this.asked === 2 && why) {
      c.petitioner!.ask.shift();
      this.say(why);
      this.shift.tick(2);
      return;
    }
    this.say([c.petitioner?.purpose, this.requestSaid(c)].filter(Boolean).join(' '));
  }

  /**
   * The person at the window speaks: the bubble is sized for the whole line, which types out with their
   * voice muttering under it (src/audio/voice.ts). A click anywhere finishes it. Asides are the clerk's.
   */
  /** The tone of the last thing said at the window (Round 13), for tests. */
  private speechTone: string | null = null;

  private say(text: string, aside = false, tone?: string): void {
    // Whatever is said now overtakes a line still waiting to be said (the request, Round 16).
    this.speechToken++;
    this.speechTone = tone ?? null;
    this.speechTyping?.remove();
    this.speechTyping = null;
    this.speechFull = text;
    this.speech.setText(text);
    this.speech.setFontStyle(aside ? 'italic' : 'normal');
    this.speechBg.clear();
    if (!text) return;
    // The bubble is sized for the whole line before it starts to type out; a long line is re-wrapped a little
    // smaller to stay inside it (B-142: at text size A++ a long speech ran out of the bubble onto the counter).
    const w = 112;
    // It ends above the ASK and QUESTION buttons (y 104), which a taller bubble covered.
    const k = fitWrapped(this.speech, text, { x: 220, y: 18, w: 104, h: 80 });
    const h = Math.min(88, this.speech.height * k + 8);
    this.speechBg
      .fillStyle(aside ? PAL.sootDark : PAL.paperLight, aside ? 0.7 : 0.95)
      .fillRect(216, 14, w, h);
    this.speechBg.lineStyle(1, PAL.ink, aside ? 0 : 1).strokeRect(216.5, 14.5, w - 1, h - 1);
    if (!aside) this.speechBg.fillStyle(PAL.paperLight, 0.95).fillTriangle(216, 30, 216, 38, 208, 34);
    // How they take it shows in the ink: an angry word darker and red, a sad one greyer (Round 13).
    this.speech.setColor(
      aside ? '#e6dcc4' : tone === 'angry' ? '#6e1f1a' : tone === 'sad' ? '#3b4656' : '#2a2e3a',
    );
    if (tone === 'angry' && !services.settings.reducedMotion)
      this.tweens.add({ targets: this.speech, x: this.speech.x + 1, duration: 40, yoyo: true, repeat: 3 });
    if (!aside && !services.settings.reducedMotion) {
      const mutter = new Mutter(this.petitionerVoice(), { now: () => this.time.now });
      let n = 0;
      this.speech.setText('');
      this.speechTyping = this.time.addEvent({
        delay: 16,
        repeat: text.length - 1,
        callback: () => {
          n++;
          this.speech.setText(text.slice(0, n));
          mutter.char(text[n - 1] ?? '');
          if (n >= text.length) this.speechTyping = null;
        },
      });
    }
  }

  /** Finish the line being spoken at once. */
  private finishSpeech(): void {
    if (!this.speechTyping) return;
    this.speechTyping.remove();
    this.speechTyping = null;
    this.speech.setText(this.speechFull);
  }

  /** The voice of whoever is at the window: their sex and age choose it, their id its pitch. */
  private petitionerVoice(): Voice | null {
    const p = this.shift.current?.petitioner;
    if (!p) return null;
    const cit = this.sim.population.byId.get(p.citizenId);
    if (!cit) return voiceForSpeaker('petitioner');
    return voiceForPerson(cit.id, cit.sex, this.shift.plan.date.y - cit.birth.y);
  }

  // ------------------------------------------------------------------ papers

  private placeDoc(d: Doc, x: number, y: number, fromCounter: boolean, delay = 0): DocumentView {
    const fatigue = Math.max(0, (this.sim.state.meters.fatigue - TUNING.fatigue.blurThreshold) / 40);
    const v = new DocumentView(
      this,
      fromCounter ? 172 : x,
      fromCounter ? 118 : y,
      d,
      docType(services.content, d),
      { fatigueBlur: fatigue },
    );
    this.raise(v);
    // Papers never land quite square.
    const rot = (cosmeticRng(d.id + 'rot')() - 0.5) * 0.07;
    ({ x, y } = this.onScreen(v.dw, v.dh, x, y, rot));
    this.docViews.set(d.id, v);
    this.makeDraggable(v);
    if (fromCounter) {
      // Pushed under the grille, one paper at a time: each slides off the counter onto the desk.
      v.setScale(0.4).setAlpha(delay ? 0 : 0.2);
      const booklet = d.type === 'id_booklet';
      this.tweens.add({
        targets: v,
        x,
        y,
        scale: 1,
        alpha: 1,
        rotation: rot,
        delay,
        duration: 420,
        ease: 'Cubic.easeOut',
        onStart: () =>
          services.audio.sfx(booklet ? 'sfx.booklet_drop' : 'sfx.doc_arrive', {
            volume: 0.7,
            rate: 0.94 + Math.random() * 0.12,
          }),
        onComplete: () => !services.settings.reducedMotion && v.active && v.jolt(),
      });
    } else v.setPosition(x, y).setRotation(rot);
    return v;
  }

  /**
   * Where a w×h paper at (x, y), turned by `rot` about its top-left corner, must sit to be wholly on
   * screen — rotated corners and shadow included — so its bottom lines (date, signature) can be read and
   * stamped (B-017). Used on arrival, by TIDY, and when a paper is unfolded.
   */
  private onScreen(w: number, h: number, x: number, y: number, rot = 0): { x: number; y: number } {
    const cos = Math.cos(rot),
      sin = Math.sin(rot);
    const xs = [0, w * cos, -h * sin, w * cos - h * sin];
    const ys = [0, w * sin, h * cos, w * sin + h * cos];
    const M = 3,
      SHADOW = 2;
    return {
      x: Math.max(M - Math.min(...xs), Math.min(x, this.W - M - SHADOW - Math.max(...xs))),
      y: Math.max(M - Math.min(...ys), Math.min(y, this.H - M - SHADOW - Math.max(...ys))),
    };
  }

  private requestView(): DocumentView | undefined {
    const c = this.shift.current;
    const form = c
      ? (requestDoc(c) ?? c.docs.find((d) => d.type.startsWith('form_')) ?? c.docs[0])
      : undefined;
    return form ? this.docViews.get(form.id) : undefined;
  }

  /** A world point in a paper's own (rotated) coordinates. */
  private local(v: DocumentView, x: number, y: number): { x: number; y: number } {
    const m = v.getWorldTransformMatrix();
    const out = new Phaser.Math.Vector2();
    m.applyInverse(x, y, out);
    return { x: out.x, y: out.y };
  }

  private makeDraggable(v: DocumentView): void {
    // Containers offset their hit area by half their size (displayOrigin); undo it so the grab area is
    // exactly the paper as drawn, rotated or folded (tests/e2e/deskfeel.spec.ts audits this).
    v.setInteractive(
      new Phaser.Geom.Rectangle(0, 0, v.dw, v.dh),
      (area: Phaser.Geom.Rectangle, x: number, y: number, go: Phaser.GameObjects.GameObject) => {
        const c = go as Phaser.GameObjects.Container;
        return Phaser.Geom.Rectangle.Contains(area, x - c.displayOriginX, y - c.displayOriginY);
      },
    );
    this.input.setDraggable(v);
    // The corner is its own small hit area: it folds, it never drags.
    v.corner.setInteractive({ useHandCursor: true });
    v.corner.on('pointerover', () => v.hoverTab(true));
    v.corner.on('pointerout', () => v.hoverTab(false));
    v.corner.on('pointerdown', (p: Phaser.Input.Pointer) => p.event.stopPropagation());
    v.corner.on('pointerup', () => {
      if (!this.held && !this.pen) this.toggleFold(v);
    });
    v.on('pointerover', () => !this.held && v.setHover(true));
    v.on('pointerout', () => v.setHover(false));
    v.on('pointerdown', (p: Phaser.Input.Pointer) => {
      this.dragMoved = false;
      this.threadPress = null;
      if (p.rightButtonDown() || this.held) return;
      this.raise(v);
      // Round 17: with the thread in hand, pressing an entry pins it at once; drag to another entry and let go
      // there to tie it (or let go here and click the other, as before). Elsewhere on the paper, it drags.
      if (this.comparing && !this.pen && !v.folded && this.deskState === 'serving' && !this.hasOverlay()) {
        const l = this.local(v, p.worldX, p.worldY);
        const f = v.fieldAt(l.x, l.y);
        if (!f || v.isFoldTab(l.x, l.y)) return;
        const ref: XRef = { kind: 'field', docId: v.doc.id, field: f };
        const fresh = !this.threadStart;
        this.threadPress = { ref, x: p.worldX, y: p.worldY, pinned: fresh };
        if (fresh) this.endPointUp(ref);
      }
    });
    v.on('dragstart', () => {
      if (this.threadPress) return;
      if (this.held || this.pressing || this.pen) return;
      services.audio.sfx('sfx.paper', { volume: 0.5, rate: 0.9 + Math.random() * 0.2 });
      v.setLifted(true);
      this.mech?.dragging(v.doc, true);
    });
    v.on('drag', (p: Phaser.Input.Pointer, dx: number, dy: number) => {
      // An entry pressed with the thread in hand: the drag is the thread's, not the paper's.
      if (this.threadPress || this.held || this.pressing || this.pen) return;
      if (Math.abs(dx - v.x) + Math.abs(dy - v.y) > 1) this.dragMoved = true;
      // Moves from exactly where it was taken hold of (Phaser keeps the grab offset).
      v.setPosition(Phaser.Math.Clamp(dx, -v.vw + 30, 610), Phaser.Math.Clamp(dy, 0, 340));
      this.trayG.setAlpha(
        (this.isRequest(v) || v.doc.type === 'tray_letter') && TRAY.contains(p.worldX, p.worldY) ? 0.6 : 1,
      );
    });
    v.on('dragend', (p: Phaser.Input.Pointer) => {
      v.setLifted(false);
      this.trayG.setAlpha(1);
      this.mech?.dragging(v.doc, false);
      if (!this.dragMoved) return;
      // Into his coat (the pocket day): the paper leaves the desk.
      if (this.mech?.dropped(v.doc, p.worldX, p.worldY)) {
        this.docViews.delete(v.doc.id);
        v.destroy();
        return;
      }
      // A letter for Oske dropped in his tray (Round 16): delivered, unread.
      if (v.doc.type === 'tray_letter' && TRAY.contains(p.worldX, p.worldY)) return this.deliverLetter(v);
      // Round 17: a notice, the circular, a memo let go on the office wall: pinned there.
      if (this.pinnable(v.doc) && overWall(p.worldX, p.worldY)) return this.pinToWall(v);
      services.audio.sfx('sfx.paper_slide', { volume: 0.25 });
      // The request dropped in Oske's tray: not mine to decide.
      if (this.isRequest(v) && TRAY.contains(p.worldX, p.worldY) && this.deskState === 'serving')
        this.toTray();
    });
    // A click (no drag) on an entry: one end of a thread, or the other end; with the pen, a circle.
    v.on('pointerup', (p: Phaser.Input.Pointer) => {
      const press = this.threadPress;
      this.threadPress = null;
      if (this.dragMoved || this.held || this.pressing || p.rightButtonReleased() || v.folded) return;
      // A letter for Oske, picked up and looked at (Round 16).
      if (
        v.doc.type === 'tray_letter' &&
        !this.pen &&
        !this.comparing &&
        !this.hasOverlay() &&
        this.tools.mode !== 'reagent'
      )
        return this.examineLetter(v);
      // The reagent in the hand (Round 17): a drop on the entry clicked.
      if (this.tools.mode === 'reagent') {
        const lr = this.local(v, p.worldX, p.worldY);
        const fr = v.fieldAt(lr.x, lr.y);
        if (fr) this.dropReagent(v, fr);
        return;
      }
      const l = this.local(v, p.worldX, p.worldY);
      const f = v.fieldAt(l.x, l.y);
      const dragged = !!press && Math.hypot(p.worldX - press.x, p.worldY - press.y) > 6;
      // A thread dragged from an entry and let go on no entry: the end is let go.
      if (!f) {
        if (dragged) this.letGo();
        return;
      }
      const ref: XRef = { kind: 'field', docId: v.doc.id, field: f };
      // Let go on the entry just pinned (a click, not a drag): the end stays loose in the hand, waiting.
      if (press?.pinned && refKey(press.ref) === refKey(ref)) return;
      this.endPointUp(ref);
    });
  }

  private isRequest(v: DocumentView): boolean {
    const c = this.shift.current;
    return (
      !!c && (requestDoc(c) ?? c.docs.find((d) => d.type.startsWith('form_')) ?? c.docs[0])?.id === v.doc.id
    );
  }

  private toggleFold(v: DocumentView): void {
    if (this.held) return;
    v.fold(!v.folded);
    this.raise(v);
    services.audio.sfx('sfx.paper', { volume: 0.55, rate: v.folded ? 1.25 : 0.95 });
    if (v.folded) {
      v.setPosition(Phaser.Math.Clamp(v.x, 0, 640 - FOLD_W), Phaser.Math.Clamp(v.y, 146, 360 - FOLD_H));
      this.coach.event('fold');
    } else {
      // Opened from the folded stack on the right, a paper used to spread under the slip pad and the stamp
      // rack; it opens leftward, clear of them, where it can.
      const p = this.onScreen(v.dw, v.dh, Math.max(4, Math.min(v.x, 484 - v.dw)), v.y, v.rotation);
      v.setPosition(p.x, p.y);
    }
  }

  /** Fold every paper except the request and stack them neatly to its right. */
  tidy(): void {
    if (this.overlay || this.dialogue || this.held) return;
    const req = this.requestView();
    let i = 0;
    const views = [...this.docViews.values()].filter((v) => v !== req).sort((a, b) => a.depth - b.depth);
    for (const v of views) {
      if (!v.folded) v.fold(true);
      const col = Math.floor(i / 6),
        row = i % 6;
      this.tweens.add({
        targets: v,
        x: 410 - col * (FOLD_W + 6),
        y: 150 + row * (FOLD_H + 3),
        rotation: 0,
        duration: 220 + i * 25,
        ease: 'Cubic.easeOut',
      });
      this.raise(v);
      i++;
    }
    if (req) {
      if (req.folded) req.fold(false);
      const p = this.onScreen(req.dw, req.dh, 150, 148);
      this.tweens.add({ targets: req, x: p.x, y: p.y, rotation: 0, duration: 220, ease: 'Cubic.easeOut' });
      this.raise(req);
    }
    services.audio.sfx('sfx.paper_slide', { volume: 0.6, rate: 1.1 });
    this.coach.event('tidy');
  }

  /** Keyboard / gamepad: move focus among the papers (topmost first). */
  private moveFocus_(dir: number): void {
    const list = [...this.docViews.values()].filter((v) => v.active).sort((a, b) => b.depth - a.depth);
    if (!list.length) return;
    const i = this.focused ? list.indexOf(this.focused) : -1;
    this.focused?.setFocus(false);
    const next = list[(i + dir + list.length) % list.length] ?? null;
    this.focused = next;
    next?.setFocus(true);
  }

  // ------------------------------------------------------------------ the thread and the pen

  /** The pen: out only to circle one entry (from the contest card, or [P]); it goes back by itself. */
  setPen(on: boolean): void {
    if (on && this.held) this.dropStamp();
    if (on && this.tools.mode) this.tools.off();
    if (on) this.setCompare(false, true);
    if (on) this.letGo();
    if (on !== this.pen)
      services.audio.sfx(on ? 'sfx.pen_take' : 'sfx.pen_put', {
        volume: 0.45,
        rate: 0.95 + Math.random() * 0.1,
      });
    this.pen = on;
    this.input.setDefaultCursor(on && !isTouchDevice() ? 'none' : on ? 'crosshair' : 'default');
    this.showTargets();
    if (on) {
      this.coach.event('pen-on');
      // Said the first two times a day; after that the pencil in the hand says it.
      if (this.penTips++ < 2)
        toast(
          this,
          keyed(
            isTouchDevice()
              ? 'The pen: tap the entry that is wrong.'
              : 'The pen: click the entry that is wrong. [key:pen], right-click or ESC puts it down.',
          ),
          'info',
          160,
        );
    } else this.contestAfterPen = false;
    this.drawPen();
  }

  private penTips = 0;

  /** While a thread end is loose (or the pen is out), every entry that can take it shows faintly. */
  private showTargets(): void {
    const on = !!this.threadStart || this.pen || this.comparing;
    for (const v of this.docViews.values()) v.setCrossRef(on, services.settings.colorblindPatterns);
    this.drawGentleHints();
    this.refreshLeaf();
  }

  /** A Handbook page with its thread loose: the page lies on the desk by the book until it is tied. */
  private refreshLeaf(): void {
    this.leaf?.destroy();
    this.leaf = null;
    const start = this.threadStart;
    const r = start?.kind === 'rule' ? services.content.ruleById.get(start.ruleId) : undefined;
    if (!r) return;
    const c = this.add.container(47, 200).setDepth(RACK_DEPTH);
    const w = 78;
    const title = this.txt(-w / 2 + 4, -20, r.title.toUpperCase(), {
      face: 'label',
      size: 4.5,
      color: PAL.stampRed,
      wrap: w - 8,
    });
    const short = this.txt(-w / 2 + 4, title.y + title.height + 1, r.short ?? 'Now the entry it governs.', {
      face: 'ui',
      size: 5,
      color: PAL.ink,
      wrap: w - 8,
    });
    // From the card's top (y -24) to below the fact, with room for the pencilled note.
    const h = Math.max(44, short.y + short.height + 24 + 14);
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.3).fillRect(-w / 2 + 2, -24 + 3, w, h);
    g.fillStyle(0xf0e8d2, 1).fillRect(-w / 2, -24, w, h);
    g.lineStyle(1, PAL.paperShadow, 1).strokeRect(-w / 2 + 0.5, -23.5, w - 1, h - 1);
    for (let y = -6; y < h - 30; y += 4) g.fillStyle(PAL.paperShadow, 0.5).fillCircle(-w / 2 + 2, y, 0.8);
    const note = this.txt(0, -24 + h - 9, 'now click the entry', {
      face: 'hand',
      size: 6,
      color: PAL.inkBlue,
      align: 'center',
    }).setOrigin(0.5);
    c.add([g, title, short, note]);
    c.setAngle(-3).setScale(0.6).setAlpha(0);
    this.tweens.add({ targets: c, scale: 1, alpha: 1, duration: 160, ease: 'Back.easeOut' });
    this.leaf = c;
  }

  threading(): boolean {
    return !!this.threadStart;
  }

  /** The request as the person at the window says it (Round 16: there is no tag on the counter any more). */
  testTicket(): string | null {
    const c = this.shift.current;
    return c ? this.requestSaid(c) || null : null;
  }

  testCompare(on?: boolean): boolean {
    if (on !== undefined) this.setCompare(on, true);
    return this.comparing;
  }

  /**
   * COMPARE: the spool of red thread and its pins, in its box by the Handbook. Taken up, every entry on
   * the desk can take a pin: click one, then another, and the thread says whether they agree. Put down,
   * a click on a paper only picks the paper up (Papers, Please's inspector, in thread).
   */
  private buildSpool(): void {
    const c = this.add.container(SPOOL.x, SPOOL.y).setDepth(RACK_DEPTH);
    const g = this.add.graphics();
    // the box
    g.fillStyle(0x000000, 0.3).fillRect(2, 14, SPOOL.w, 22);
    g.fillStyle(PAL.woodDark, 1).fillRect(0, 12, SPOOL.w, 22);
    g.fillStyle(PAL.wood, 1).fillRect(1, 13, SPOOL.w - 2, 3);
    g.lineStyle(1, PAL.brass, 1).strokeRect(0.5, 12.5, SPOOL.w - 1, 21);
    // the pin cushion, red velvet, with brass pins
    g.fillStyle(0x6a1a18, 1).fillEllipse(54, 15, 30, 10);
    g.fillStyle(0x8a2a24, 1).fillEllipse(54, 14, 26, 7);
    for (const [px, py] of [
      [46, 12],
      [51, 10],
      [57, 11],
      [62, 13],
      [54, 15],
    ] as const) {
      g.lineStyle(1, PAL.steel, 1).lineBetween(px, py, px + 1, py + 4);
      g.fillStyle(PAL.brass, 1).fillCircle(px, py, 1.4);
    }
    c.add(g);
    // the spool: lifts out of the box when taken up
    const spool = this.add.graphics();
    spool.fillStyle(0x000000, 0.25).fillEllipse(18, 15, 22, 6);
    spool.fillStyle(PAL.woodLight, 1).fillRect(8, -2, 20, 3).fillRect(8, 11, 20, 3);
    spool.fillStyle(0x9a2420, 1).fillRect(10, 1, 16, 10);
    spool.fillStyle(0xc8463a, 1);
    for (let y = 2; y < 11; y += 2) spool.fillRect(10, y, 16, 1);
    spool.fillStyle(PAL.ink, 0.4).fillRect(10, 1, 2, 10);
    c.add(spool);
    const label = this.txt(SPOOL.w / 2, 27, `COMPARE${keyHint(services.settings.keys.thread)}`, {
      face: 'label',
      size: 5,
      color: PAL.paperLight,
      align: 'center',
    }).setOrigin(0.5, 0.5);
    fitLabel(label, SPOOL.w - 4, 7);
    c.add(label);
    c.setSize(SPOOL.w, 36);
    c.setInteractive(
      new Phaser.Geom.Rectangle(0, -4, SPOOL.w, 40),
      (area: Phaser.Geom.Rectangle, x: number, y: number) =>
        Phaser.Geom.Rectangle.Contains(area, x - c.displayOriginX, y - c.displayOriginY),
    );
    c.input!.cursor = 'pointer';
    c.on('pointerdown', (_p: Phaser.Input.Pointer, _x: number, _y: number, e: Phaser.Types.Input.EventData) =>
      e.stopPropagation(),
    );
    c.on('pointerup', () => this.setCompare(!this.comparing));
    c.on('pointerover', () => !this.comparing && this.tweens.add({ targets: spool, y: -2, duration: 80 }));
    c.on('pointerout', () => !this.comparing && this.tweens.add({ targets: spool, y: 0, duration: 80 }));
    this.spool = { c, spool, label };
    this.coach.anchor('compare', SPOOL.x - 2, SPOOL.y - 4, SPOOL.w + 4, 42);
  }

  /** Take up the red thread (compare), or put it down. */
  setCompare(on: boolean, quiet = false): void {
    if (on === this.comparing) return;
    if (on && (!this.sim.hasTool('crossref') || this.deskState !== 'serving')) {
      if (!quiet)
        toast(
          this,
          this.deskState === 'serving' ? 'Not yet.' : 'Nothing on the desk to compare.',
          'info',
          120,
        );
      return;
    }
    if (on) {
      if (this.held) this.dropStamp();
      if (this.pen) this.setPen(false);
      this.tools.off();
    } else this.letGo();
    this.comparing = on;
    const s = this.spool;
    if (s) {
      this.tweens.killTweensOf(s.spool);
      this.tweens.add({
        targets: s.spool,
        y: on ? -5 : 0,
        duration: on ? 140 : 110,
        ease: on ? 'Back.easeOut' : 'Quad.easeIn',
      });
      s.label.setColor(on ? '#f0d070' : `#${PAL.paperLight.toString(16).padStart(6, '0')}`);
    }
    if (!quiet)
      services.audio.sfx(on ? 'sfx.spool_take' : 'sfx.spool_put', {
        volume: 0.7,
        rate: 0.95 + Math.random() * 0.1,
      });
    this.input.setDefaultCursor(on ? 'crosshair' : 'default');
    this.showTargets();
    const p = this.input.activePointer;
    this.hoverFields(p.worldX, p.worldY);
    this.refreshPad();
    if (on) this.coach.event('compare-on');
  }

  /** A click on an entry with the thread put down: the spool says where it is, once or twice a day. */
  private nudgeCompare(): void {
    const s = this.spool;
    if (!s || this.held) return;
    this.tweens.add({
      targets: s.c,
      x: { from: SPOOL.x - 2, to: SPOOL.x },
      duration: 50,
      yoyo: true,
      repeat: 2,
    });
    if (this.compareNudges++ < 2)
      toast(
        this,
        keyed('To compare two entries, take up the red thread first: the Compare box, or [key:thread].'),
        'info',
        150,
      );
  }

  /** A thread end off the paper (a rulebook clause, a known hand from the notebook). */
  threadEnd(ref: XRef): void {
    this.setCompare(true, true);
    this.endPointUp(ref);
    if (this.threadStart) toast(this, 'Now the entry to tie it to.', 'info', 150);
  }

  /** A tied thread's pin under (x, y): pulled out, and its thread taken off the desk. */
  private pullPinAt(x: number, y: number): boolean {
    for (const t of [...this.tiedPins].reverse()) {
      const end = [t.a, t.b].find((e) => Math.hypot(e.x - x, e.y - y) <= 4.5);
      if (!end) continue;
      this.shift.dropThread(t.id);
      this.pulledPin = { ...end, at: this.time.now };
      services.audio.sfx('sfx.thread_slack', { volume: 0.5, rate: 1.05 });
      this.refreshPad();
      return true;
    }
    return false;
  }

  /** Let go of a loose thread end (its pin comes out). Tying it is not letting go. */
  private letGo(tied = false): void {
    if (!this.threadStart) return;
    if (!tied) {
      const at = this.pinOf(this.threadStart);
      if (at) this.pulledPin = { ...at, at: this.time.now };
      services.audio.sfx('sfx.thread_slack', { volume: 0.5, rate: 0.95 + Math.random() * 0.1 });
    }
    this.threadStart = null;
    this.looseRope = null;
    for (const v of this.docViews.values()) v.setSelected([], services.settings.colorblindPatterns);
    this.showTargets();
  }

  /** A click on something a thread can be tied to: the first end, the second end, or (with the pen) a circle. */
  private endPointUp(ref: XRef): void {
    if (this.deskState !== 'serving' || !this.sim.hasTool('crossref')) return;
    if (this.pen) {
      this.circle(ref);
      return;
    }
    if (!this.comparing) {
      this.pressedEnd = null;
      this.nudgeCompare();
      return;
    }
    // Dragged from the face or the calendar and let go here: that is a thread too.
    const dragged = this.pressedEnd;
    this.pressedEnd = null;
    if (!this.threadStart && dragged && refKey(dragged) !== refKey(ref)) return this.pull(dragged, ref);
    if (!this.threadStart) {
      this.threadStart = ref;
      this.looseAt = this.time.now;
      if (ref.kind === 'field')
        this.docViews.get(ref.docId)?.setSelected([ref.field], services.settings.colorblindPatterns);
      services.audio.sfx('sfx.pin_tap', { volume: 0.8, rate: 0.95 + Math.random() * 0.12 });
      this.showTargets();
      this.coach.event('thread-on');
      return;
    }
    // The same entry again: let go.
    if (refKey(this.threadStart) === refKey(ref)) return this.letGo();
    this.pull(this.threadStart, ref);
  }

  private pull(a: XRef, b: XRef): void {
    const fromLoose = !!this.threadStart && refKey(this.threadStart) === refKey(a);
    const firstPin = fromLoose ? this.looseAt : this.time.now;
    // The loose end's rope becomes the thread (Round 18): tying is continuous, from where the hand was.
    const rope = fromLoose ? this.looseRope : null;
    const p = this.input.activePointer;
    this.letGo(true);
    const t = this.shift.thread(a, b);
    if (!t) return;
    this.ropes.delete(t.id);
    this.drawFrom.delete(t.id);
    if (rope) {
      this.ropes.set(t.id, rope);
      this.drawFrom.set(t.id, { x: p.worldX, y: p.worldY });
    }
    // The second pin goes in at once; the thread is drawn out to it and pulled taut, and only then does
    // it say what it found.
    const now = this.time.now;
    this.pinAt.set(`${t.id}:a`, firstPin);
    this.pinAt.set(`${t.id}:b`, now);
    this.tiedAt.set(t.id, now + THREAD_DRAW_MS);
    services.audio.sfx('sfx.pin_tap', { volume: 0.85, rate: 0.9 + Math.random() * 0.12 });
    this.time.delayedCall(PIN_DROP_MS, () =>
      services.audio.sfx('sfx.thread_taut', { volume: 0.55, rate: 0.92 + Math.random() * 0.16 }),
    );
    this.time.delayedCall(PIN_DROP_MS + THREAD_DRAW_MS, () => this.threadVerdict(t, a, b));
    this.coach.event('thread-done');
    this.refreshPad();
    this.refreshQuestion();
    this.updateClock();
    if (this.shift.pendingBeat) {
      const beat = this.shift.pendingBeat;
      this.shift.pendingBeat = null;
      this.time.delayedCall(800, () => this.playBeat(beat));
    }
  }

  /** What the thread found, once it is taut: MISMATCH lands hard; MATCH is quiet. */
  private threadVerdict(t: Thread, a: XRef, b: XRef): void {
    if (!this.shift.currentThreads().includes(t)) return;
    // A Handbook page says what it found in words ("'Ostrelford' is on no map of Anselbury").
    if (a.kind === 'rule' || b.kind === 'rule')
      toast(
        this,
        t.text,
        t.result === 'mismatch' && !t.explained ? 'bad' : t.result === 'match' ? 'good' : 'info',
        150,
      );
    const at = this.anchorOf(b) ?? { x: 320, y: 200 };
    const from = this.anchorOf(a) ?? at;
    const mid = {
      x: Phaser.Math.Clamp((from.x + at.x) / 2, 50, 590),
      y: Phaser.Math.Clamp((from.y + at.y) / 2 - 8, 16, 348),
    };
    if (t.result === 'mismatch' && !t.explained) {
      services.audio.sfx('sfx.thread_mismatch', { volume: 0.9, rate: 0.97 + Math.random() * 0.06 });
      this.floatLabel(mid.x, mid.y, 'MISMATCH', PAL.bad, true);
      if (!services.settings.reducedMotion) {
        this.cameras.main.shake(90, 0.0022);
        this.flashThread.set(t.id, this.time.now);
      }
      if (!this.mismatchAt) this.mismatchAt = this.time.now;
      // A short buzz in the hand, where the device has one (Round 17).
      if (isTouchDevice() && !services.settings.reducedMotion) navigator.vibrate?.(28);
      this.coach.event('mismatch');
      for (const r of [a, b]) if (r.kind === 'field') this.docViews.get(r.docId)?.pulse(r.field, PAL.bad);
    } else if (t.result === 'mismatch') {
      // A difference that is explained (an L-12's correction itself; the redraw of 380): not a fault.
      services.audio.sfx('sfx.thread_match', { volume: 0.4, rate: 0.85 });
      this.floatLabel(
        mid.x,
        mid.y,
        t.text.startsWith('That difference') ? 'THE CORRECTION ASKED FOR' : 'EXPLAINED',
        PAL.inkSoft,
      );
    } else if (t.result === 'match') {
      services.audio.sfx('sfx.thread_match', { volume: 0.5, rate: 0.97 + Math.random() * 0.06 });
      this.floatLabel(mid.x, mid.y, 'MATCH', PAL.good);
      this.coach.event('match');
      for (const r of [a, b]) if (r.kind === 'field') this.docViews.get(r.docId)?.pulse(r.field, PAL.good);
    } else {
      services.audio.sfx('sfx.thread_slack', { volume: 0.45, rate: 0.8 });
      this.floatLabel(mid.x, mid.y, "CAN'T COMPARE", PAL.inkSoft);
      // Say why, when there is a reason worth saying (a Handbook page answers for places, not names).
      if (t.text && a.kind !== 'rule' && b.kind !== 'rule') toast(this, t.text, 'info', 150);
      // A thread that compares nothing doesn't stay on the desk: its pins come out.
      this.time.delayedCall(900, () => {
        if (!this.shift.currentThreads().includes(t)) return;
        this.shift.dropThread(t.id);
        services.audio.sfx('sfx.thread_slack', { volume: 0.3, rate: 1.1 });
        this.refreshPad();
      });
    }
  }

  /**
   * The pen: circle the entry that's wrong (Round 17, D-085). The circle is pencilled on the paper itself; the
   * correction slip opens as a small card beside it with the proofs and true values that bear on that entry.
   * A thread of the clerk's own from the entry fills it at once. The CONTESTED stamp then wakes (it is not put in
   * the hand, unless CONTESTED was picked up first and the pen taken from its card).
   */
  private circle(ref: XRef): void {
    if (ref.kind !== 'field' && ref.kind !== 'face') return;
    const prev = this.shift.currentSlip();
    const field = refKey(ref);
    // A thread of his own from this entry fills the rest (the newest that disagrees).
    const fromThread = this.shift.contestOptions().find((o) => o.slip.field === field);
    const slip: CorrectionSlip = fromThread
      ? fromThread.slip
      : {
          field,
          value: prev?.field === field ? prev.value : null,
          source: prev?.field === field ? prev.source : null,
        };
    this.shift.setSlip(slip);
    if (fromThread) this.valueChosenFor = `${this.shift.current?.id}:${field}`;
    services.audio.sfx('sfx.pencil', { volume: 0.5, rate: 0.95 + Math.random() * 0.1 });
    if (ref.kind === 'field') {
      const d = this.shift.deskDocs().find((x) => x.id === ref.docId);
      if (d?.entities?.length) this.sim.noteDoc(d);
    }
    const thenStamp = this.contestAfterPen;
    this.refreshPad();
    this.coach.event('circled');
    this.setPen(false);
    if (slip.source && thenStamp) {
      this.pickStamp('CONTEST');
      return;
    }
    // Let the circle be drawn before the card comes up beside it.
    this.time.delayedCall(
      services.settings.reducedMotion ? 0 : 240,
      () => this.shift.currentSlip()?.field === field && this.openSlipCard(thenStamp),
    );
  }

  /** The correction slip's card, beside the circled entry: proofs and true values that bear on it. */
  private slipCard: SlipCard | null = null;

  private openSlipCard(thenStamp = false): void {
    const slip = this.shift.currentSlip();
    if (!slip) return;
    this.closePicker();
    const ref = refFromKey(slip.field);
    const at = this.anchorOf(ref) ?? { x: 320, y: 220 };
    const chosenValue = (s: CorrectionSlip) =>
      s.value !== null || this.valueChosenFor === `${this.shift.current?.id}:${s.field}`
        ? s.value
        : undefined;
    const values = relevantValues(this.sim, this.shift, slip.field);
    const finish = () => {
      const s = this.shift.currentSlip();
      if (!s?.source || (values !== null && chosenValue(s) === undefined)) return;
      this.time.delayedCall(services.settings.reducedMotion ? 0 : 650, () => {
        if (this.slipCard !== card) return;
        this.closePicker();
        if (thenStamp) this.pickStamp('CONTEST');
        else this.glintStamp('CONTEST');
      });
    };
    const card: SlipCard = new SlipCard(this, {
      at,
      entry: this.shortRef(slip.field, true),
      sources: relevantSources(this.sim, this.shift, slip.field),
      values,
      source: slip.source,
      value: chosenValue(slip),
      onSource: (v) => {
        const s = this.shift.currentSlip();
        if (!s) return;
        this.shift.setSlip({ ...s, source: v });
        this.coach.event('slip-source');
        this.refreshPad();
        card.update(v, chosenValue(this.shift.currentSlip()!));
        finish();
      },
      onValue: (v) => {
        const s = this.shift.currentSlip();
        if (!s) return;
        this.valueChosenFor = `${this.shift.current?.id}:${s.field}`;
        this.shift.setSlip({ ...s, value: v });
        this.coach.event('slip-value');
        this.refreshPad();
        card.update(s.source, v);
        finish();
      },
      onMore: (which) => {
        this.closePicker();
        this.openPicker(which);
      },
      onClose: () => {
        if (this.picker === card.container) this.picker = null;
        if (this.slipCard === card) this.slipCard = null;
      },
    });
    this.slipCard = card;
    this.picker = card.container;
    finish();
  }

  /** The stamp to reach for next shines on the rack (Round 17: it is no longer put in the hand unasked). */
  private glintStamp(s: 'RECORD' | 'CONTEST' | 'HERON'): void {
    const img = this.rackStamps.get(s);
    if (!img || this.held) return;
    services.audio.sfx('sfx.stamp_rattle', { volume: 0.35, rate: 1.2, ui: true });
    if (services.settings.reducedMotion) return;
    this.tweens.add({
      targets: img,
      y: RACK_Y - 5,
      duration: 120,
      yoyo: true,
      repeat: 2,
      ease: 'Quad.easeOut',
      onComplete: () => img.setY(RACK_Y),
    });
    const glint = this.add.graphics().setDepth(RACK_DEPTH + 2);
    const cx = img.x + 17,
      cy = img.y + 8;
    const st = { k: 0 };
    this.tweens.add({
      targets: st,
      k: 1,
      duration: 700,
      onUpdate: () => {
        glint.clear();
        const r = 4 + st.k * 10;
        glint
          .lineStyle(1.5, 0xfff0c0, 1 - st.k)
          .lineBetween(cx - r, cy, cx + r, cy)
          .lineBetween(cx, cy - r, cx, cy + r);
        glint.fillStyle(0xfff6d8, 0.9 * (1 - st.k)).fillCircle(cx, cy, 2.5);
      },
      onComplete: () => glint.destroy(),
    });
  }

  /** When each thread was tied (for its twang). */
  private tiedAt = new Map<string, number>();

  /** An end off the paper (the face, the calendar) pressed: let go over an entry and the thread is tied (a drag). */
  private pressedEnd: XRef | null = null;

  /** The pen was taken from the contest card: when the slip is whole, the red stamp follows. */
  private contestAfterPen = false;

  private unclip(): void {
    this.shift.setSlip(null);
    this.refreshPad();
  }

  // ------------------------------------------------------------------ the contest card

  /**
   * Picked up CONTESTED with no slip on the form: which entry is wrong? The answers on offer are the ends
   * of the clerk's own threads that disagree; the other end of the one he chooses is the true value and,
   * through the thread, the proof. Or he takes the pen and circles something no thread can show.
   */
  private openContestCard(): void {
    const c = this.shift.current;
    if (!c || this.contestCard) return;
    this.letGo();
    const options = this.shift.contestOptions().slice(0, 8);
    const card = this.add.container(0, 0).setDepth(7800);
    const shade = this.add.rectangle(0, 0, 640, 360, 0x000000, 0.3).setOrigin(0, 0).setInteractive();
    shade.on('pointerup', () => this.closeContestCard());
    card.add(shade);
    const W = 300,
      x0 = 168;
    const rows: ContestOption[] = [];
    const body = this.add.container(0, 0);
    let y = 18;
    const intro = options.length
      ? 'These threads of yours disagree. Click the end that is wrong: the other end is what is true, and your thread is the proof.'
      : 'None of your threads disagrees yet. Click an entry, then the entry it ought to agree with. If no thread can show the fault, circle the wrong entry with the pen.';
    const introT = this.txt(x0 + 10, y, intro, { face: 'hand', size: 6.5, color: PAL.inkSoft, wrap: W - 20 });
    body.add(introT);
    y += introT.height + 5;
    const preview = this.txt(x0 + 10, 0, '', { face: 'hand', size: 6.5, color: PAL.inkBlue, wrap: W - 20 });
    let lastThread = '';
    options.forEach((o, i) => {
      if (o.threadId !== lastThread) {
        lastThread = o.threadId;
        const g = this.add.graphics();
        g.lineStyle(1, PAL.stampRed, 0.35).lineBetween(x0 + 10, y, x0 + W - 10, y);
        body.add(g);
        y += 3;
      }
      const shown = o.slip.field === 'face' ? '' : this.valueAt(o.slip.field);
      const where = this.shortRef(o.slip.field, true);
      const num = this.txt(x0 + 12, y, `${i + 1}`, { face: 'label', size: 5.5, color: PAL.stampRed });
      body.add(num);
      const t = this.txt(x0 + 24, y, `${shown ? `“${shown}”  —  ` : ''}${where}`, {
        face: 'ui',
        size: 6.5,
        color: PAL.ink,
        wrap: W - 36,
      });
      t.setInteractive({ useHandCursor: true });
      t.on('pointerover', () => {
        t.setColor('#9a3b32');
        this.previewOption(o, preview);
      });
      t.on('pointerout', () => {
        t.setColor('#2a2e3a');
        this.previewOption(null, preview);
      });
      num.setInteractive({ useHandCursor: true }).on('pointerup', () => this.chooseOption(o));
      t.on('pointerup', () => this.chooseOption(o));
      body.add(t);
      rows.push(o);
      y += t.height + 2;
    });
    if (options.length) {
      y += 3;
      preview.setY(y).setText(PREVIEW_IDLE).setColor('#8a8270');
      body.add(preview);
      y += 20;
    }
    const K = services.settings.keys;
    const penBtn = this.button(x0 + 10, y, `Circle it myself${keyHint(K.pen)}`, () => this.penFromCard(), {
      w: 150,
      h: 15,
      size: 6,
      face: 'ui',
      bg: PAL.paperLight,
      bgHover: PAL.paper,
      border: PAL.stampRed,
    });
    const notYet = this.button(x0 + W - 80, y, 'Not yet', () => this.closeContestCard(), {
      w: 70,
      h: 15,
      size: 6,
      face: 'ui',
      bg: PAL.paperLight,
      bgHover: PAL.paper,
      border: PAL.ink,
    });
    body.add([penBtn.container, notYet.container]);
    y += 21;
    const h = y;
    const top = Math.max(6, 302 - h);
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.3).fillRect(x0 + 3, top + 3, W, h);
    g.fillStyle(0xf2d8d0, 1).fillRect(x0, top, W, h);
    g.lineStyle(1, 0xa8302a, 1).strokeRect(x0 + 0.5, top + 0.5, W - 1, h - 1);
    // A band of the red stamp's ink across the top.
    g.fillStyle(0xa8302a, 0.92).fillRect(x0, top, W, 13);
    card.add(g);
    card.add(
      this.txt(x0 + 10, top + 3, 'CONTESTED — WHICH ENTRY IS WRONG?', {
        face: 'label',
        size: 5.5,
        color: PAL.paperLight,
      }),
    );
    body.setY(top);
    card.add(body);
    // Number keys choose; the pen key takes the pen.
    const keys = (e: KeyboardEvent) => {
      const n = Number(e.key);
      if (n >= 1 && n <= rows.length) this.chooseOption(rows[n - 1]!);
      else if (e.key.toUpperCase() === K.pen) this.penFromCard();
    };
    // From the next key on: the key that opened the card ([2]) must not also answer it.
    this.time.delayedCall(0, () => card.active && this.input.keyboard?.on('keydown', keys));
    card.once('destroy', () => this.input.keyboard?.off('keydown', keys));
    card.setAlpha(0);
    this.tweens.add({ targets: card, alpha: 1, duration: 140 });
    this.contestCard = card;
    // The lesson's card stands beside this one, not over it.
    this.coach.anchor('contest', x0, top, W, h);
    services.audio.sfx('sfx.paper', { volume: 0.4, rate: 1.4 });
    this.coach.event('contest-card');
  }

  private closeContestCard(): void {
    if (!this.contestCard) return;
    this.contestCard.destroy();
    this.contestCard = null;
    for (const v of this.docViews.values()) v.setSelected([], services.settings.colorblindPatterns);
  }

  /** What one entry on the desk reads (for the contest card). */
  private valueAt(ref: string): string {
    const r = refFromKey(ref);
    if (r.kind !== 'field' || r.field.startsWith('_')) return '';
    return this.shift.deskDocs().find((x) => x.id === r.docId)?.values[r.field] ?? '';
  }

  /** Hovering an answer on the card: the entry lights up on the desk, and the slip it would make is read out. */
  private previewOption(o: ContestOption | null, line: Phaser.GameObjects.Text): void {
    for (const v of this.docViews.values()) v.setSelected([], services.settings.colorblindPatterns);
    if (!o) return void line.setText(PREVIEW_IDLE).setColor('#8a8270');
    const r = refFromKey(o.slip.field);
    if (r.kind === 'field')
      this.docViews.get(r.docId)?.setSelected([r.field], services.settings.colorblindPatterns);
    const other = this.shortRef(o.other, true);
    line
      .setColor('#3a4a7a')
      .setText(
        o.slip.value
          ? `The slip will say: true is “${o.slip.value}”, as ${other} has it.`
          : `The slip will say: wrong, as ${other} shows.`,
      );
  }

  private chooseOption(o: ContestOption): void {
    this.closeContestCard();
    this.shift.setSlip(o.slip);
    this.valueChosenFor = `${this.shift.current?.id}:${o.slip.field}`;
    services.audio.sfx('sfx.paper', { volume: 0.5, rate: 1.6 });
    this.refreshPad();
    this.coach.event('circled');
    this.pickStamp('CONTEST');
  }

  private penFromCard(): void {
    this.closeContestCard();
    this.setPen(true);
    this.contestAfterPen = true;
  }

  /** Where something sits on screen (for thread ends and circles). */
  /**
   * Examining a letter for Oske (Round 16): it looks like any paper that goes up to him, a shade off the Hall's own.
   * Turned over, the flap is only tucked; a moment later, the choice to open it is there.
   */
  private examineLetter(v: DocumentView): void {
    const letter = services.content.trayLetters.find((l) => `tray-${l.id}` === v.doc.id);
    if (letter) this.offerTrayLetter(letter, v);
  }

  private offerTrayLetter(
    letter: { id: string; title: string; body: string; learn: string[] },
    env: { destroy(): void },
  ): void {
    const box = this.add.container(0, 0).setDepth(3000);
    const shade = this.add.rectangle(0, 0, 640, 360, 0x000000, 0.45).setOrigin(0, 0).setInteractive();
    const g = this.add.graphics();
    box.add([shade, g]);
    const close = () => {
      box.destroy();
      this.setOverlay(null);
    };
    const card = (title: string, body: string, buttons: [string, () => void][]) => {
      box.list.slice(2).forEach((o) => o.destroy());
      const W = 320;
      const t = this.txt(0, 0, body, { face: 'type', size: 7, color: PAL.ink, wrap: W - 32, lineSpacing: 2 });
      const H = 40 + t.height + 34;
      const x0 = 320 - W / 2,
        y0 = Math.round(180 - H / 2);
      g.clear();
      g.fillStyle(0x000000, 0.3).fillRect(x0 + 3, y0 + 3, W, H);
      g.fillStyle(0xeee4cc, 1).fillRect(x0, y0, W, H);
      g.lineStyle(1, PAL.ink, 1).strokeRect(x0 + 0.5, y0 + 0.5, W - 1, H - 1);
      box.add(
        this.txt(x0 + 16, y0 + 12, title.toUpperCase(), { face: 'label', size: 6, color: PAL.stampRed }),
      );
      t.setPosition(x0 + 16, y0 + 28);
      box.add(t);
      buttons.forEach(([label, fn], i) =>
        box.add(
          this.button(x0 + 16 + i * 150, y0 + H - 24, label, fn, {
            w: 136,
            h: 16,
            size: 7,
            face: 'label',
            bg: PAL.paper,
            bgHover: PAL.paperLight,
            border: i === 1 ? PAL.stampRed : PAL.ink,
          }).container,
        ),
      );
    };
    this.setOverlay({ close });
    card(t('letter.title'), t('letter.look'), [[t('letter.putDown'), close]]);
    // A moment's look, and the other choice is there.
    this.time.delayedCall(900, () => {
      if (!box.active) return;
      card(t('letter.title'), t('letter.alone'), [
        [t('letter.putDown'), close],
        [
          t('letter.open'),
          () => {
            this.sim.trayLetter(letter.id, 'opened');
            services.audio.sfx('sfx.paper', { volume: 0.6, rate: 0.9 });
            env.destroy();
            this.docViews.delete(`tray-${letter.id}`);
            card(this.sim.text(letter.title), this.sim.text(letter.body), [[t('letter.tuckBack'), close]]);
          },
        ],
      ]);
    });
  }

  // ------------------------------------------------------------------ Round 17: the office wall (D-087)

  private wall!: WallStrip;

  private onWall(id: string): boolean {
    return !!this.sim.state.flags[`wall:${id}`];
  }

  /** The day's own papers (notices, the circular, memos) can go up on the wall; a petitioner's cannot. */
  private pinnable(d: Doc): boolean {
    return d.type !== 'tray_letter' && this.shift.plan.deskDocs.some((x) => x.id === d.id);
  }

  private wallItems(): WallItem[] {
    return this.shift.plan.deskDocs
      .filter((d) => this.onWall(d.id))
      .sort(
        (a, b) => Number(this.sim.state.flags[`wall:${a.id}`]) - Number(this.sim.state.flags[`wall:${b.id}`]),
      )
      .map((d) => {
        const ruleId = d.type === 'notice' ? d.id.replace(/^notice-/, '') : undefined;
        const r = ruleId ? services.content.ruleById.get(ruleId) : undefined;
        return {
          id: d.id,
          title: this.sim.text(d.title ?? docType(services.content, d)?.title ?? 'Paper'),
          body: this.sim.text(d.body ?? ''),
          notice: d.type === 'notice',
          ...(d.verb ? { verb: d.verb } : {}),
          ...(r && (r.check || r.bar || r.demand || r.tray || r.lookup) ? { ruleId: r.id } : {}),
        };
      });
  }

  private refreshWall(): void {
    this.wall?.set(this.wallItems());
  }

  /** A paper let go on the wall: it goes up, pinned. It stays there for as long as it is the day's (a notice, while it stands). */
  private pinToWall(v: DocumentView): void {
    this.sim.setFlag(`wall:${v.doc.id}`, this.time.now);
    this.docViews.delete(v.doc.id);
    this.tweens.add({
      targets: v,
      x: 430,
      y: 96,
      scale: 0.2,
      alpha: 0,
      duration: 260,
      ease: 'Quad.easeIn',
      onComplete: () => v.destroy(),
    });
    services.audio.sfx('sfx.note_pin', { volume: 0.6 });
    this.time.delayedCall(240, () => this.refreshWall());
    if (this.wallTips++ < 1)
      toast(this, 'Pinned on the wall. Click the wall to read what is up there.', 'info', 150);
  }

  private wallTips = 0;

  private openWallView(): void {
    if (this.overlay || this.held) return;
    const view = new WallView(this, this.wallItems(), {
      canCrossRef: this.sim.hasTool('crossref') && this.deskState === 'serving',
      onCrossRef: (id) => {
        if (this.threadStart?.kind === 'rule') this.letGo();
        this.threadEnd({ kind: 'rule', ruleId: id });
      },
      onTakeDown: (id) => {
        delete this.sim.state.flags[`wall:${id}`];
        const d = this.shift.plan.deskDocs.find((x) => x.id === id);
        if (d && !this.docViews.has(id))
          this.placeDoc({ ...d, reference: true, persistent: true }, 404, 280, false);
        services.audio.sfx('sfx.paper', { volume: 0.5 });
        this.refreshWall();
      },
      onClose: () => (this.overlay = null),
    });
    this.overlay = view;
  }

  /** Test hooks: what is on the wall; pin a paper by id. */
  testWall(): string[] {
    return this.wallItems().map((i) => i.id);
  }

  testPinToWall(id: string): boolean {
    const v = this.docViews.get(id);
    if (!v || !this.pinnable(v.doc)) return false;
    this.pinToWall(v);
    return true;
  }

  // ------------------------------------------------------------------ Round 17: trouble at the window (D-089)

  private incident: IncidentPlayer | null = null;
  private glassInk: Phaser.GameObjects.Graphics | null = null;
  private glassCrack: Phaser.GameObjects.Graphics | null = null;

  /** Left of the grille on the counter: the shutter's lever and the alarm's red push (they do nothing on a quiet day). */
  private buildCounterFixtures(): void {
    const g = this.add.graphics().setDepth(60);
    // the lever: a brass quadrant and a black handle
    g.fillStyle(PAL.brass, 1).fillRect(LEVER.x - 5, LEVER.y + 3, 10, 3);
    g.lineStyle(2, 0x1a1a1e, 1).lineBetween(LEVER.x, LEVER.y + 4, LEVER.x - 3, LEVER.y - 5);
    g.fillStyle(0x1a1a1e, 1).fillCircle(LEVER.x - 3, LEVER.y - 6, 2);
    // the alarm: a red mushroom push on a brass collar
    g.fillStyle(PAL.brass, 1).fillEllipse(ALARM.x, ALARM.y + 3, 10, 4);
    g.fillStyle(0xa01e18, 1).fillEllipse(ALARM.x, ALARM.y, 8, 5);
    g.fillStyle(0xe05040, 1).fillEllipse(ALARM.x - 1, ALARM.y - 1, 3, 1.6);
    const K = services.settings.keys;
    const zone = (x: number, y: number, which: 'shutter' | 'alarm', tip: string) => {
      const z = this.add
        .zone(x - 8, y - 9, 16, 16)
        .setOrigin(0, 0)
        .setInteractive({ useHandCursor: true })
        .setDepth(61);
      z.on('pointerup', () => {
        if (this.incident?.key(which === 'shutter' ? K.shutter : K.alarm)) return;
        toast(this, tip, 'info', 110);
      });
    };
    zone(LEVER.x, LEVER.y, 'shutter', "The shutter's lever. For trouble at the window.");
    zone(ALARM.x, ALARM.y, 'alarm', "The bell to the porter's lodge. For trouble at the window.");
  }

  private incidentHost(c: Case): IncidentHost {
    return {
      scene: this,
      portraitNow: () => this.portrait,
      releasePortrait: () => {
        const p = this.portrait;
        this.portrait = null;
        return p;
      },
      walkerOf: () => this.walkerSpec(c),
      windowMask: this.windowMask,
      face: DeskScene.FACE,
      say: (text, aside, tone) => this.say(text, aside, tone),
      papersSnatched: () => {
        // Grabbed back through the grille.
        for (const d of c.docs) {
          const v = this.docViews.get(d.id);
          if (!v) continue;
          this.docViews.delete(d.id);
          this.tweens.add({
            targets: v,
            x: 172,
            y: 100,
            scale: 0.3,
            alpha: 0,
            duration: 240,
            ease: 'Quad.easeIn',
            onComplete: () => v.destroy(),
          });
        }
      },
      resolve: (response) => {
        const words = this.sim.resolveIncident(
          this.incidentKind,
          response,
          c.id,
          c.subjectId ? this.sim.population.byId.get(c.subjectId)?.sex : undefined,
        );
        this.updateClock();
        return words;
      },
      markGlass: (kind, x, y) => this.markGlass(kind, x, y),
      wipeGlass: () => {
        const g = this.glassInk;
        this.glassInk = null;
        if (g) this.tweens.add({ targets: g, alpha: 0, duration: 500, onComplete: () => g.destroy() });
        services.audio.sfx('sfx.paper_slide', { volume: 0.5, rate: 0.8 });
      },
      oskeNote: (text) => this.margin({ id: `incident:${c.id}`, text, linger: null }),
    };
  }

  private incidentKind: import('../sim/story/incidents').IncidentKind = 'fist';

  private playIncident(c: Case, res: ActResult): void {
    const inc = res.incident;
    if (!inc) return this.dismiss(c, res.response, res.responseTone);
    this.incidentKind = inc.kind;
    this.incident = new IncidentPlayer(this.incidentHost(c), inc, () => {
      this.incident = null;
      this.dismiss(c, '', undefined);
    });
    this.incident.play();
  }

  /** Ink on the glass, or a crack in it: there for the rest of the day (ink until wiped). */
  private markGlass(kind: 'ink' | 'crack', x: number, y: number): void {
    const rnd = cosmeticRng(`${this.sim.day}:${kind}:${x}:${y}`);
    if (kind === 'ink') {
      const g = this.glassInk ?? this.add.graphics().setDepth(45).setMask(this.windowMask);
      this.glassInk = g;
      g.fillStyle(0x1a2a5a, 0.75).fillCircle(x, y, 9);
      for (let i = 0; i < 14; i++) {
        const a = rnd() * Math.PI * 2,
          r = 6 + rnd() * 16;
        g.fillStyle(0x1a2a5a, 0.55 + rnd() * 0.3).fillCircle(
          x + Math.cos(a) * r,
          y + Math.sin(a) * r * 0.8,
          1 + rnd() * 3.5,
        );
      }
      // runs down the glass
      for (let i = 0; i < 5; i++) {
        const rx = x - 10 + rnd() * 20;
        g.fillStyle(0x1a2a5a, 0.5).fillRect(rx, y, 1.5, 10 + rnd() * 30);
      }
    } else {
      const g = this.glassCrack ?? this.add.graphics().setDepth(45).setMask(this.windowMask);
      this.glassCrack = g;
      g.lineStyle(1, 0xf0f4f8, 0.75);
      for (let i = 0; i < 6; i++) {
        let px = x,
          py = y;
        const a0 = (i / 6) * Math.PI * 2 + rnd() * 0.6;
        for (let k = 0; k < 4; k++) {
          const a = a0 + (rnd() - 0.5) * 0.7,
            len = 5 + rnd() * 9;
          const nx = px + Math.cos(a) * len,
            ny = py + Math.sin(a) * len;
          g.lineBetween(px, py, nx, ny);
          px = nx;
          py = ny;
        }
      }
      g.lineStyle(1, 0x9aa4ae, 0.6).strokeCircle(x, y, 2);
    }
  }

  /** Test hook: the slip card's rows (`source:<value>`, `value:<value>`, `more:source`…), in screen coordinates. */
  testSlipCard(): Record<string, { x: number; y: number }> | null {
    return this.slipCard?.active ? Object.fromEntries(this.slipCard.rows) : null;
  }

  /** Test hook: the instrument in the hand. */
  testToolMode(): string | null {
    return this.tools.mode;
  }

  /** Test hooks: the incident now playing; answer its prompt (0, 1…). */
  testIncident(): string | null {
    return this.incident ? this.incidentKind : null;
  }

  testIncidentChoose(i: number): void {
    this.incident?.choose(i);
  }

  /** Round 17: an instrument taken up — the thread and the pen are put down, a stamp back in the rack. */
  putDownHands(): void {
    if (this.held) this.dropStamp();
    if (this.comparing) this.setCompare(false, true);
    if (this.pen) this.setPen(false);
  }

  /** A drop of Stores' reagent on an entry (Round 17, D-088). */
  private dropReagent(v: DocumentView, field: string): void {
    if (!this.caseOpen()) return;
    const res = this.shift.drop(v.doc.id, field);
    if (!res) {
      toast(this, 'The reagent is for an entry written in ink.', 'info', 120);
      return;
    }
    v.addStain(field, res);
    services.audio.sfx('sfx.dropper', { volume: 0.5, rate: res === 'bleeds' ? 0.85 : 1 });
    toast(
      this,
      res === 'bleeds' ? 'It bleeds brown. That entry was written in later.' : "Blue-black: the Hall's ink.",
      res === 'bleeds' ? 'bad' : 'info',
      140,
    );
    this.updateClock();
  }

  /** A letter for Oske dropped in his tray (Round 16): delivered, unread. */
  private deliverLetter(v: DocumentView): void {
    this.sim.trayLetter(v.doc.id.replace(/^tray-/, ''), 'delivered');
    this.docViews.delete(v.doc.id);
    this.tweens.add({
      targets: v,
      x: TRAY.x + 4,
      y: TRAY.y + 10,
      scale: 0.3,
      alpha: 0,
      duration: 260,
      onComplete: () => v.destroy(),
    });
    services.audio.sfx('sfx.paper_slide', { volume: 0.5 });
    toast(this, t('letter.delivered'), 'info', 160);
  }

  /** Where a pin goes for an end: the margin of an entry (fieldPinLocal), elsewhere its anchor. */
  private pinOf(r: XRef): { x: number; y: number } | null {
    if (r.kind !== 'field') return this.anchorOf(r);
    const v = this.docViews.get(r.docId);
    const c = v?.fieldPinLocal(r.field);
    if (!v || !c) return null;
    const m = v.getWorldTransformMatrix();
    return { x: m.getX(c.x, c.y), y: m.getY(c.x, c.y) };
  }

  private anchorOf(r: XRef): { x: number; y: number } | null {
    if (r.kind === 'calendar') return { x: 460, y: 46 };
    if (r.kind === 'face') return { x: 172, y: 78 };
    if (r.kind === 'rule') return { x: 47, y: 200 };
    if (r.kind === 'hand') return { x: 47, y: 305 };
    const v = this.docViews.get(r.docId);
    if (!v) return null;
    const c = v.fieldCenterLocal(r.field);
    if (!c) return null;
    const m = v.getWorldTransformMatrix();
    return { x: m.getX(c.x, c.y), y: m.getY(c.x, c.y) };
  }

  private drawThreads(): void {
    const g = this.threadG;
    g.clear();
    const color = services.settings.colorblindPatterns ? PAL.cbB : PAL.string;
    const reduced = services.settings.reducedMotion;
    const now = this.time.now;
    // The reading tag goes with its paper.
    if (
      this.readKey &&
      (!this.docViews.has(this.readKey.split('.')[0] as string) ||
        this.hasOverlay() ||
        this.held ||
        this.deskState !== 'serving')
    )
      this.showReadTag(null, null, 0, 0);
    // …and changes with the thread (pin it / tie it here / pull it out).
    else if (
      this.readTag &&
      !this.readKey.endsWith(
        `|${this.threadStart ? refKey(this.threadStart) : ''}|${this.pen}|${this.comparing}|${this.tools.mode}`,
      )
    ) {
      const p = this.input.activePointer;
      this.hoverFields(p.worldX, p.worldY);
    }
    const pins: { x: number; y: number; head: number; at: number }[] = [];
    this.tiedPins = [];
    // The ropes are stepped by real time (a long pause doesn't fling them).
    const dt = Math.min(50, Math.max(0, now - this.ropeAt));
    this.ropeAt = now;
    const live = new Set<string>();
    for (const t of this.shift.current ? this.shift.currentThreads() : []) {
      const a = this.pinOf(refFromKey(t.a)),
        b = this.pinOf(refFromKey(t.b));
      if (!a || !b) continue;
      const tied = this.tiedAt.get(t.id) ?? -1e6;
      const fault = t.result === 'mismatch' && !t.explained;
      // Until it is taut the thread is red string; then it takes the colour of what it found.
      const settled = now >= tied;
      const col = !settled || fault ? color : t.result === 'match' || t.explained ? 0x6a8a5a : PAL.inkFaded;
      // Drawn out from the first pin to the second, then a twang, then it hangs with its usual sag.
      const k = reduced ? 1 : Phaser.Math.Clamp(1 - (tied - now) / THREAD_DRAW_MS, 0, 1);
      const sag = Math.min(12, Math.hypot(a.x - b.x, a.y - b.y) * 0.07) * (settled ? 1 : 0.25);
      const curve = new Phaser.Curves.QuadraticBezier(
        new Phaser.Math.Vector2(a.x, a.y),
        new Phaser.Math.Vector2((a.x + b.x) / 2, (a.y + b.y) / 2 + sag),
        new Phaser.Math.Vector2(b.x, b.y),
      );
      // Round 18 (D-091): a rope, the far end drawn out to its pin (from the hand, when it was the loose end tied).
      let rope: Rope | null = null;
      if (!reduced) {
        const from = this.drawFrom.get(t.id) ?? a;
        const end = { x: from.x + (b.x - from.x) * k, y: from.y + (b.y - from.y) * k };
        rope = this.ropes.get(t.id) ?? new Rope(a.x, a.y, end.x, end.y);
        this.ropes.set(t.id, rope);
        rope.step(a, end, dt, settled ? 1.008 : 1.03);
        live.add(t.id);
      }
      // A mismatch flashes along its length when it lands, and keeps a slow pulse while it stays.
      const flash = now - (this.flashThread.get(t.id) ?? -1e6);
      const hot = flash < 420 ? 1 - flash / 420 : 0;
      const glow = (w: number, alpha: number) => {
        g.lineStyle(w, PAL.bad, alpha);
        if (rope) strokePts(g, rope.points());
        else drawPart(g, curve, k);
      };
      if (hot > 0) glow(6, 0.3 * hot);
      else if (fault && settled && !reduced) glow(4, 0.08 + 0.07 * Math.sin(now / 420));
      const width = !settled ? 1.4 : fault ? 2 : 1.4;
      const style = {
        color:
          hot > 0
            ? Phaser.Display.Color.GetColor(255, Math.round(90 + 120 * hot), Math.round(80 + 120 * hot))
            : col,
        width,
        alpha: settled && (t.result === 'match' || t.explained) && hot === 0 ? 0.7 : 0.95,
      };
      if (rope) drawStringPts(g, rope.points(), style);
      else drawString(g, curve, k, style);
      const head = !settled
        ? PAL.brass
        : fault
          ? PAL.stampRed
          : t.result === 'match' || t.explained
            ? PAL.good
            : PAL.steel;
      pins.push(
        { ...a, head, at: this.pinAt.get(`${t.id}:a`) ?? 0 },
        { ...b, head, at: this.pinAt.get(`${t.id}:b`) ?? 0 },
      );
      this.tiedPins.push({ id: t.id, a, b });
      // What it found hangs at its middle, on a little paper tag, for as long as the thread stays.
      if (settled && t.result !== 'cannot') {
        const mid = rope ? rope.middle() : curve.getPoint(0.5);
        this.tags.place(
          t.id,
          (fault ? 'mismatch' : t.explained ? 'explained' : t.result) as ThreadMark,
          mid.x,
          mid.y,
          now,
          reduced,
        );
      }
    }
    this.tags.sweep(now);
    for (const id of [...this.ropes.keys()])
      if (!live.has(id)) {
        this.ropes.delete(id);
        this.drawFrom.delete(id);
      }
    // The hand is the pointer itself (Round 18, D-091): the loose end and its pin are exactly there, and the string
    // trails behind it as a rope. Over an entry it can be tied to, a ghost pin waits at that entry's margin.
    const p = this.input.activePointer;
    const hand = { x: p.worldX, y: p.worldY };
    const loose = (
      from: { x: number; y: number },
      which: 'loose' | 'spool',
      slack: number,
      style: StringStyle,
    ) => {
      if (reduced) {
        const sag = Math.min(
          which === 'spool' ? 30 : 18,
          Math.hypot(from.x - hand.x, from.y - hand.y) * (which === 'spool' ? 0.15 : 0.12),
        );
        drawString(
          g,
          new Phaser.Curves.QuadraticBezier(
            new Phaser.Math.Vector2(from.x, from.y),
            new Phaser.Math.Vector2((from.x + hand.x) / 2, (from.y + hand.y) / 2 + sag),
            new Phaser.Math.Vector2(hand.x, hand.y),
          ),
          1,
          style,
        );
        return;
      }
      let r = which === 'loose' ? this.looseRope : this.spoolRope;
      if (!r) {
        r = new Rope(from.x, from.y, hand.x, hand.y);
        if (which === 'loose') this.looseRope = r;
        else this.spoolRope = r;
      }
      r.step(from, hand, dt, slack);
      drawStringPts(g, r.points(), style);
    };
    const m = this.magnet ? this.pinOf(this.magnet) : null;
    if (this.threadStart && this.pinOf(this.threadStart)) {
      const a = this.pinOf(this.threadStart)!;
      this.spoolRope = null;
      loose(a, 'loose', 1.035, { color, width: 1.4, alpha: m ? 0.95 : 0.85 });
      pins.push({ ...a, head: PAL.brass, at: this.looseAt });
      if (m) drawGhostPin(g, m.x, m.y, now);
      // the other pin, between the fingers: its point is the pointer
      drawPin(g, hand.x, hand.y, PAL.brass, m ? 0.95 : 0.85);
    } else if (this.comparing && !this.hasOverlay() && this.pointerIn) {
      // The thread taken up: it runs from the spool to the hand, a pin ready between the fingers.
      // (Not while the pointer is off the canvas: it ran to the corner of the screen.)
      this.looseRope = null;
      loose({ x: SPOOL.x + 18, y: SPOOL.y - 1 }, 'spool', 1.06, {
        color,
        width: 1,
        alpha: 0.5,
        shadow: false,
      });
      if (m) drawGhostPin(g, m.x, m.y, now);
      drawPin(g, hand.x, hand.y, PAL.brass, 0.8);
    } else {
      this.looseRope = null;
      this.spoolRope = null;
    }
    if (this.comparing) {
      // A red rule round the desk while the thread is up: entries take pins now.
      g.lineStyle(2, PAL.stampRed, 0.35 + Math.sin(now / 300) * 0.08).strokeRect(1, 141, 638, 218);
    }
    for (const pin of pins) {
      // Pressed in: it comes down from above the paper, a little large, bounces once, and seats itself.
      const age = now - pin.at;
      const d = reduced || age >= PIN_DROP_MS ? 0 : 1 - age / PIN_DROP_MS;
      const bounce =
        reduced || age < PIN_DROP_MS || age > PIN_DROP_MS + 120
          ? 0
          : Math.sin(((age - PIN_DROP_MS) / 120) * Math.PI) * 1.2;
      drawPin(g, pin.x, pin.y - 9 * d * d - bounce, pin.head, 1 + 0.9 * d * d);
    }
    if (this.pulledPin) {
      const age = now - this.pulledPin.at;
      if (age > 220 || reduced) this.pulledPin = null;
      else
        drawPin(
          g,
          this.pulledPin.x + age * 0.02,
          this.pulledPin.y - age * 0.05,
          PAL.brass,
          1 + age / 300,
          1 - age / 220,
        );
    }
    // The pen's circle (Round 17): pencilled on the papers themselves (it turns with them and lies under a paper on
    // top); only the face at the window, which is not a paper, is circled on the glass.
    const cg = this.circleG;
    cg.clear();
    const open = this.caseOpen();
    const slip = open ? this.shift.currentSlip() : null;
    const hover = this.pen && this.penHover?.kind === 'field' ? this.penHover : null;
    for (const v of this.docViews.values()) {
      v.setCircle(
        slip && slip.field.startsWith(`${v.doc.id}.`) ? slip.field.slice(v.doc.id.length + 1) : null,
      );
      v.previewCircle(hover?.docId === v.doc.id ? hover.field : null, now);
    }
    if (slip?.field === 'face') {
      const at = this.anchorOf({ kind: 'face' });
      if (at) {
        cg.lineStyle(1.5, 0xa8302a, 0.85).strokeEllipse(at.x, at.y, 80, 90);
        cg.lineStyle(1, 0xa8302a, 0.5).strokeEllipse(at.x + 1, at.y - 1, 83, 88);
      }
    }
    // The pen in the hand (not on a touch screen, where there is no pointer to follow).
    this.drawPen();
  }

  /** Gentle mode: when a thread is started, the papers worth comparing glow faintly. */
  private drawGentleHints(): void {
    const g = this.hintG;
    g.clear();
    if (services.settings.deduction !== 'gentle' || !this.threadStart) return;
    const c = this.shift.current;
    if (!c) return;
    const ids = new Set<string>();
    for (const i of c.issues)
      for (const r of [i.wrong, ...(i.sources ?? []), ...i.refs]) if (r) ids.add(r.split('.')[0] as string);
    for (const v of this.docViews.values()) {
      if (!ids.has(v.doc.id)) continue;
      const b = v.getBounds();
      g.lineStyle(3, PAL.highlight, 0.25).strokeRect(b.x - 2, b.y - 2, b.width + 4, b.height + 4);
    }
  }

  /** The entry under the pointer lights up: it can be clicked (a thread end, or the pen's circle). */
  /** The entry the pen is over (Round 14): a pencilled ellipse shows where the circle will go. */
  private penHover: XRef | null = null;
  /** Round 17: the entry a loose thread end (or the thread in hand) would be tied to, under the pointer. */
  private magnet: XRef | null = null;
  /** Round 18 (D-091): each tied thread's rope; the loose end's; the thread from the spool to the hand. */
  private ropes = new Map<string, Rope>();
  private looseRope: Rope | null = null;
  private spoolRope: Rope | null = null;
  private ropeAt = 0;
  /** Where a tied thread's far end was drawn out from (the hand, when it was the loose end tied). */
  private drawFrom = new Map<string, { x: number; y: number }>();
  /** The pins of tied threads this frame (a click on one pulls it out). */
  private tiedPins: { id: string; a: { x: number; y: number }; b: { x: number; y: number } }[] = [];
  /** The tags hung on tied threads. */
  private tags!: ThreadTags;
  /** The red pencil in the hand while the pen is out (the cursor). */
  private penSprite: Phaser.GameObjects.Graphics | null = null;
  /** An entry pressed with the thread in hand: let go over another entry, and the thread is tied (a drag). */
  private threadPress: { ref: XRef; x: number; y: number; pinned: boolean } | null = null;

  /** The red pencil follows the pointer, its point on it. */
  private drawPen(): void {
    const show = this.pen && this.pointerIn && !isTouchDevice() && !this.hasOverlay();
    if (!show) {
      this.penSprite?.setVisible(false);
      return;
    }
    if (!this.penSprite) {
      const g = this.add.graphics().setDepth(8900);
      // Drawn pointing down-left from its tip at (0, 0): graphite, cut wood, red lacquer, a brass band, the end.
      g.fillStyle(0x000000, 0.22).fillTriangle(3, 3, 10, -2, 7, 6).fillRect(8, -16, 4, 18);
      g.fillStyle(0x2a2a2e, 1).fillTriangle(0, 0, 3, -4, 4, -1);
      g.fillStyle(0xd8b888, 1).fillTriangle(1.5, -2.5, 7, -9, 9, -5);
      g.fillStyle(0xa8302a, 1).fillPoints(
        [
          new Phaser.Math.Vector2(6, -8),
          new Phaser.Math.Vector2(22, -24),
          new Phaser.Math.Vector2(25, -21),
          new Phaser.Math.Vector2(9, -5),
        ],
        true,
      );
      g.fillStyle(0xc85a4a, 1).fillPoints(
        [
          new Phaser.Math.Vector2(6.5, -7.5),
          new Phaser.Math.Vector2(22.5, -23.5),
          new Phaser.Math.Vector2(23.5, -22.5),
          new Phaser.Math.Vector2(7.5, -6.5),
        ],
        true,
      );
      g.fillStyle(PAL.brass, 1).fillPoints(
        [
          new Phaser.Math.Vector2(22, -24),
          new Phaser.Math.Vector2(24, -26),
          new Phaser.Math.Vector2(27, -23),
          new Phaser.Math.Vector2(25, -21),
        ],
        true,
      );
      g.fillStyle(0xd88a8a, 1).fillPoints(
        [
          new Phaser.Math.Vector2(24, -26),
          new Phaser.Math.Vector2(26, -28),
          new Phaser.Math.Vector2(29, -25),
          new Phaser.Math.Vector2(27, -23),
        ],
        true,
      );
      this.penSprite = g;
    }
    const p = this.input.activePointer;
    // Over an entry the pencil tips forward, ready to draw.
    this.penSprite
      .setVisible(true)
      .setPosition(Math.round(p.worldX), Math.round(p.worldY))
      .setRotation(this.penHover ? -0.12 : 0);
  }
  /** Circled by hand with no thread to fill the slip: the proof, then the true value, are asked in turn. */
  private pickerChain = false;

  private hoverFields(x: number, y: number): void {
    const patterns = services.settings.colorblindPatterns;
    this.penHover = null;
    this.magnet = null;
    // (While a thread is being dragged from an entry, the entries under it light too: Round 18.)
    const live =
      this.deskState === 'serving' &&
      !this.held &&
      !this.hasOverlay() &&
      this.sim.hasTool('crossref') &&
      (!this.input.activePointer.isDown || (!!this.threadPress && !!this.threadStart));
    const top = live ? this.topDocAt(x, y) : null;
    let over: string | null = null;
    for (const v of this.docViews.values()) {
      if (v !== top || v.folded) {
        v.hover(null, patterns);
        continue;
      }
      const l = this.local(v, x, y);
      over = v.isFoldTab(l.x, l.y) ? null : v.fieldAt(l.x, l.y);
      v.hover(over, patterns);
      if (this.pen && over) this.penHover = { kind: 'field', docId: v.doc.id, field: over };
      // The thread's magnet: an entry it can go to, not the one it is already pinned to.
      if (this.comparing && over && !this.pen) {
        const ref: XRef = { kind: 'field', docId: v.doc.id, field: over };
        if (!this.threadStart || refKey(this.threadStart) !== refKey(ref)) this.magnet = ref;
      }
    }
    if (!this.held)
      this.input.setDefaultCursor(
        this.pen && !isTouchDevice() ? 'none' : this.pen || this.comparing ? 'crosshair' : 'default',
      );
    this.showReadTag(top, over, x, y);
  }

  /**
   * The reading tag: the entry under the pointer, written large (label, value), and what a click on it
   * will do. Small print is hard to read at a glance; this is the clerk leaning in.
   */
  private showReadTag(v: DocumentView | null, field: string | null, x: number, y: number): void {
    const key = v && field ? `${v.doc.id}.${field}` : '';
    if (!key) {
      this.readTag?.destroy();
      this.readTag = null;
      this.readKey = '';
      return;
    }
    const state = `${key}|${this.threadStart ? refKey(this.threadStart) : ''}|${this.pen}|${this.comparing}|${this.tools.mode}`;
    if (state !== this.readKey) {
      this.readKey = state;
      this.readTag?.destroy();
      this.readTag = null;
      if (!key || !v || !field) return;
      const label = labelOfRef(this.sim, this.shift, key).replace(/^.*?: /, '');
      const special: Record<string, string> = {
        _seal: v.doc.sealed === false ? 'no seal' : 'the seal',
        _photo: 'the photograph',
        _cond: v.docType?.condition?.text ?? '',
        _form: 'the whole paper',
        _rev: `Rev. ${v.doc.revision ?? 1}`,
        _sig: 'the signature',
      };
      const value = field.startsWith('_') ? (special[field] ?? '') : (v.doc.values[field] ?? '');
      const start = this.threadStart;
      const action = keyed(
        this.tools.mode === 'reagent'
          ? 'click: a drop of reagent on it'
          : this.pen
            ? 'click: circle it as the wrong entry'
            : !this.comparing
              ? '[key:thread]: compare it with another'
              : !start
                ? 'click: pin the thread here'
                : refKey(start) === key
                  ? 'click: pull the pin out'
                  : 'click: tie the thread here — do they agree?',
      );
      const c = this.add.container(0, 0).setDepth(7800);
      const t1 = this.txt(5, 3, (v.docType?.title ? `${v.docType.title} · ${label}` : label).toUpperCase(), {
        face: 'label',
        size: 4.5,
        color: PAL.inkSoft,
      });
      const t2 = this.txt(5, 10, value || '—', {
        face: field === '_cond' ? 'ui' : 'type',
        size: field === '_cond' ? 7 : 9,
        color: PAL.ink,
        wrap: 200,
      });
      const t3 = this.txt(5, t2.y + t2.height + 1, action, {
        face: 'ui',
        size: 6,
        color: start ? PAL.stampRed : this.comparing ? PAL.inkBlue : PAL.inkFaded,
      });
      const w = Math.max(t1.width, t2.width, t3.width) + 10,
        h = t3.y + t3.height + 4;
      const g = this.add.graphics();
      g.fillStyle(0x000000, 0.3).fillRect(2, 2, w, h);
      g.fillStyle(0xf4ecd8, 0.97).fillRect(0, 0, w, h);
      g.lineStyle(1, PAL.paperDark, 1).strokeRect(0.5, 0.5, w - 1, h - 1);
      c.add([g, t1, t2, t3]);
      c.setSize(w, h).setAlpha(0);
      this.tweens.add({ targets: c, alpha: 1, duration: 90, delay: 120 });
      this.readTag = c;
    }
    const c = this.readTag;
    if (!c) return;
    // Above and to the right of the pointer, never off the screen, never over the entry itself.
    const w = c.width,
      h = c.height;
    const nx = x + 14 + w > 636 ? x - 14 - w : x + 14;
    const ny = y - h - 12 < 4 ? y + 16 : y - h - 12;
    c.setPosition(Math.round(nx), Math.round(Phaser.Math.Clamp(ny, 4, 356 - h)));
  }

  private floatLabel(x: number, y: number, text: string, color: number, big = false): void {
    const t = this.txt(x, y, text, { face: 'label', size: big ? 8 : 6, color, align: 'center', bold: big })
      .setOrigin(0.5)
      .setDepth(7700);
    t.setStroke('#f0e8d4', big ? 3 : 2);
    if (big) {
      t.setScale(1.6).setAlpha(0);
      this.tweens.add({ targets: t, scale: 1, alpha: 1, duration: 160, ease: 'Back.easeOut' });
      this.tweens.add({
        targets: t,
        alpha: 0,
        y: y - 10,
        delay: 1300,
        duration: 500,
        onComplete: () => t.destroy(),
      });
    } else
      this.tweens.add({
        targets: t,
        y: y - 10,
        alpha: 0,
        delay: 500,
        duration: 600,
        onComplete: () => t.destroy(),
      });
  }

  // ------------------------------------------------------------------ the pad: threads, or the slip

  /** Bring a paper to the top of the pile, keeping the pile below the stamp rack. */
  private raise(v: DocumentView): void {
    if (this.topDepth >= PAPER_MAX_DEPTH) {
      // Renumber the pile in its current order, from the bottom.
      this.topDepth = 100;
      for (const x of [...this.docViews.values()].sort((a, b) => a.depth - b.depth))
        x.setDepth(++this.topDepth);
    }
    v.setDepth(++this.topDepth);
  }

  /** A case is at the window and not yet decided (its slip and threads are live). */
  private caseOpen(): boolean {
    return !!this.shift.current && (this.deskState === 'serving' || this.deskState === 'arriving');
  }

  private refreshPad(): void {
    const L = this.padLayer;
    L.removeAll(true);
    const g = this.padGroup;
    g.clear();
    const open = this.caseOpen();
    const slip = open ? this.shift.currentSlip() : null;
    if (slip) {
      // The correction slip: a pink carbon-backed chit.
      g.fillStyle(0x000000, 0.25).fillRect(SLIP.x + 2, SLIP.y + 2, SLIP.w, SLIP.h);
      g.fillStyle(0xf2d8d0, 1).fillRect(SLIP.x, SLIP.y, SLIP.w, SLIP.h);
      g.lineStyle(1, 0xa8302a, 1).strokeRect(SLIP.x + 0.5, SLIP.y + 0.5, SLIP.w - 1, SLIP.h - 1);
      L.add(this.txt(SLIP.x + 4, SLIP.y + 2, 'CORRECTION SLIP', { face: 'label', size: 5, color: 0xa8302a }));
      const x = this.txt(SLIP.x + SLIP.w - 9, SLIP.y + 1, '✕', {
        size: 6,
        color: PAL.inkSoft,
      }).setInteractive({ useHandCursor: true });
      x.on('pointerup', () => this.unclip());
      L.add(x);
      const row = (y: number, label: string, value: string, fn: (() => void) | null) => {
        L.add(this.txt(SLIP.x + 4, y, label, { face: 'label', size: 4.5, color: PAL.inkFaded }));
        const t = this.txt(SLIP.x + 34, y - 1, value, {
          face: 'hand',
          size: 6,
          color: value.startsWith('[') ? PAL.inkFaded : PAL.inkBlue,
        });
        // One line, shrunk evenly if it must be (never squashed flat).
        if (t.width > SLIP.w - 40) t.setScale(Math.max(0.7, (SLIP.w - 40) / t.width));
        while (t.displayWidth > SLIP.w - 40 && t.text.length > 4) t.setText(`${t.text.slice(0, -2)}…`);
        if (fn) {
          t.setInteractive({ useHandCursor: true }).on('pointerup', fn);
          const u = this.add.graphics();
          u.lineStyle(1, PAL.inkFaded, 0.6).lineBetween(SLIP.x + 34, y + 10, SLIP.x + SLIP.w - 6, y + 10);
          L.add(u);
        }
        L.add(t);
      };
      row(SLIP.y + 11, 'ENTRY', this.shortRef(slip.field, true), null);
      const noneChosen = this.valueChosenFor === `${this.shift.current?.id}:${slip.field}`;
      row(SLIP.y + 25, 'TRUE', slip.value ?? (noneChosen ? '— none' : '[choose — or none]'), () =>
        this.openPicker('value'),
      );
      row(SLIP.y + 39, 'PROOF', slip.source ? this.proofLabel(slip) : '[choose the proof]', () =>
        this.openPicker('source'),
      );
      return;
    }
    g.fillStyle(PAL.paperLight, 1).fillRect(SLIP.x, SLIP.y, SLIP.w, SLIP.h - 6);
    g.lineStyle(1, PAL.paperDark, 1).strokeRect(SLIP.x + 0.5, SLIP.y + 0.5, SLIP.w - 1, SLIP.h - 7);
    L.add(this.txt(SLIP.x + 4, SLIP.y + 2, 'THREADS', { face: 'label', size: 5, color: PAL.stampRed }));
    const threads = open ? this.shift.currentThreads() : [];
    const mark = (t: Thread) =>
      t.result === 'match' ? '=' : t.result === 'mismatch' && !t.explained ? '≠' : '·';
    let ty = SLIP.y + 10;
    const shown = threads.slice(-3);
    if (!shown.length && open)
      L.add(
        this.txt(
          SLIP.x + 4,
          ty,
          this.sim.hasTool('crossref')
            ? keyed(
                this.comparing
                  ? 'Click an entry, then another: do they agree?'
                  : 'Take up the red thread (COMPARE, [key:thread]) to compare two entries.',
              )
            : '—',
          { face: 'hand', size: 5.5, color: PAL.inkFaded, wrap: SLIP.w - 8 },
        ),
      );
    for (const t of shown) {
      const line = this.txt(SLIP.x + 4, ty, `${mark(t)} ${this.shortRef(t.a)} / ${this.shortRef(t.b)}`, {
        face: 'hand',
        size: 5.5,
        color:
          t.result === 'mismatch' && !t.explained
            ? PAL.stampRed
            : t.result === 'match'
              ? PAL.stampGreen
              : PAL.inkFaded,
      });
      if (line.width > SLIP.w - 8) line.setScale((SLIP.w - 8) / line.width, 1);
      L.add(line);
      ty += 9;
    }
    if (open && !this.shift.currentSlip() && this.shift.contestOptions().length) {
      const K = services.settings.keys;
      L.add(
        this.txt(
          SLIP.x + 4,
          SLIP.y + SLIP.h - 15,
          `To contest: pick up CONTESTED${keyHint(K.stampContest)}.`,
          { face: 'label', size: 5, color: PAL.inkSoft },
        ),
      );
    }
    if (threads.length) {
      const clr = this.txt(SLIP.x + SLIP.w - 30, SLIP.y + 2, 'clear', {
        face: 'label',
        size: 4.5,
        color: PAL.inkFaded,
      }).setInteractive({ useHandCursor: true });
      clr.on('pointerup', () => {
        this.shift.clearThreads();
        this.refreshPad();
      });
      L.add(clr);
    }
  }

  /** The slip's proof, in a few words: "your thread to Booklet · Name", or the paper or clause cited. */
  private proofLabel(slip: CorrectionSlip): string {
    const src = slip.source ?? '';
    if (src.startsWith('thread:')) {
      const t = this.shift.currentThreads().find((x) => `thread:${x.id}` === src);
      if (!t) return 'a thread';
      const other = t.a === slip.field ? t.b : t.b === slip.field ? t.a : null;
      return other
        ? `your thread to ${this.shortRef(other)}`
        : `your thread: ${this.shortRef(t.a)} / ${this.shortRef(t.b)}`;
    }
    return labelOfRef(this.sim, this.shift, src);
  }

  /** A thread end, briefly: "Booklet · Name", "calendar", "the face" (long: the paper's whole title). */
  private shortRef(token: string, long = false): string {
    if (token === 'calendar') return long ? 'the wall calendar' : 'calendar';
    if (token === 'face') return long ? 'the person at the window' : 'the face';
    if (token.startsWith('rule:'))
      return `rule: ${this.sim.content.ruleById.get(token.slice(5))?.title ?? 'clause'}`;
    if (token.startsWith('hand:'))
      return this.sim.text(this.sim.content.hands.get(token.slice(5))?.name ?? 'a hand');
    const i = token.indexOf('.');
    const d = this.shift.deskDocs().find((x) => x.id === token.slice(0, i));
    const t = d ? docType(services.content, d) : undefined;
    const key = token.slice(i + 1);
    const field =
      key === '_rev'
        ? 'revision'
        : key === '_seal'
          ? 'seal'
          : key === '_photo'
            ? 'photo'
            : key === '_sig'
              ? 'signature'
              : key === '_form'
                ? 'paper'
                : key === '_cond'
                  ? 'Conditions'
                  : (t?.fields.find((f) => f.key === key)?.label ?? key);
    if (long)
      return `${d?.type === 'ledger_extract' ? 'the Ledger' : this.sim.text(d?.title ?? t?.title ?? 'paper')} · ${field}`;
    const title = (d?.type === 'ledger_extract' ? 'Ledger' : (t?.code ?? t?.title ?? d?.title ?? 'paper'))
      .replace(/^(Certificate|Civic Ledger) of /, '')
      .replace(/^Identity /, '');
    return `${title} · ${field}`;
  }

  /** Choose the slip's true value or its proof, from what has actually been seen. */
  private openPicker(which: 'value' | 'source'): void {
    const slip = this.shift.currentSlip();
    if (!slip) return;
    this.closePicker();
    const options =
      which === 'value' ? pickValues(this.sim, this.shift, slip.field) : pickSources(this.sim, this.shift);
    const c = this.add.container(0, 0).setDepth(7800);
    const shade = this.add.rectangle(0, 0, 640, 360, 0x000000, 0.25).setOrigin(0, 0).setInteractive();
    shade.on('pointerup', () => {
      this.pickerChain = false;
      this.closePicker();
    });
    // Every option is offered: a long list (threads, papers, notes and the whole rulebook can pass 40)
    // flows into further columns rather than being cut off — the right proof is often near the end.
    const PER_COL = 24;
    const cols = Math.max(1, Math.ceil(options.length / PER_COL));
    const colW = cols === 1 ? 250 : Math.floor(Math.min(250, (this.W - 12) / cols));
    const w = colW * cols;
    const rows = Math.min(options.length, PER_COL);
    const h = 22 + rows * 12;
    const x0 = cols === 1 ? 486 - w - 6 : Math.round((this.W - w) / 2),
      y0 = Math.max(6, 318 - h);
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.3).fillRect(x0 + 3, y0 + 3, w, h);
    g.fillStyle(0xf6eedc, 1).fillRect(x0, y0, w, h);
    g.lineStyle(1, PAL.ink, 1).strokeRect(x0 + 0.5, y0 + 0.5, w - 1, h - 1);
    c.add([
      shade,
      g,
      this.txt(
        x0 + 6,
        y0 + 4,
        which === 'value'
          ? `${this.pickerChain ? '2 of 2 · ' : ''}WHAT IS TRUE — values you have seen`
          : `${this.pickerChain ? '1 of 2 · ' : ''}HOW YOU KNOW — what proves it`,
        { face: 'label', size: 5, color: PAL.stampRed },
      ),
    ]);
    options.forEach((o, i) => {
      const col = Math.floor(i / PER_COL),
        row = i % PER_COL;
      const t = this.txt(x0 + 8 + col * colW, y0 + 16 + row * 12, o.label, {
        face: 'ui',
        size: 6,
        color: PAL.ink,
        wrap: colW - 14,
      });
      if (t.height > 11) t.setScale(1, 11 / t.height);
      t.setInteractive({ useHandCursor: true });
      t.on('pointerover', () => t.setColor('#9a3b32'));
      t.on('pointerout', () => t.setColor('#2a2e3a'));
      t.on('pointerup', () => {
        const s = this.shift.currentSlip();
        if (!s) return;
        const next: CorrectionSlip = which === 'value' ? { ...s, value: o.value } : { ...s, source: o.value };
        if (which === 'value') this.valueChosenFor = `${this.shift.current?.id}:${s.field}`;
        this.shift.setSlip(next);
        services.audio.sfx('sfx.paper', { volume: 0.35, rate: 1.6 });
        this.closePicker();
        this.refreshPad();
        this.coach.event(which === 'value' ? 'slip-value' : 'slip-source');
        if (this.pickerChain) {
          if (which === 'source') this.time.delayedCall(120, () => this.openPicker('value'));
          else {
            this.pickerChain = false;
            this.pickStamp('CONTEST');
          }
        }
      });
      c.add(t);
    });
    this.picker = c;
  }

  private closePicker(): void {
    const card = this.slipCard;
    this.slipCard = null;
    if (card?.active) card.close();
    this.picker?.destroy();
    this.picker = null;
  }

  // ------------------------------------------------------------------ questioning

  private refreshQuestion(): void {
    const c = this.shift.current;
    const show = this.deskState === 'serving' && !!c?.petitioner && this.shift.unasked().length > 0;
    if (show && !this.questionBtn) {
      const K = services.settings.keys;
      this.questionBtn = this.button(256, 104, `QUESTION${keyHint(K.question)}`, () => this.question(), {
        w: 58,
        h: 12,
        size: 5.5,
        face: 'label',
        bg: PAL.lamp,
        bgHover: PAL.highlight,
        border: PAL.stampRed,
      });
      this.questionBtn.container.setDepth(60);
      this.coach.anchor('question', 254, 102, 62, 16);
    } else if (!show && this.questionBtn) {
      this.questionBtn.container.destroy();
      this.questionBtn = null;
    }
  }

  private question(): void {
    if (this.deskState !== 'serving') return;
    const t = this.shift.unasked().pop();
    if (!t) return;
    const answer = this.shift.question(t.id);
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
    g.lineStyle(1, PAL.paperDark, 1)
      .strokeRect(0.5, 0.5, 29, 15)
      .lineBetween(0, 0, 15, 8)
      .lineBetween(30, 0, 15, 8);
    g.fillStyle(PAL.gold, 1).fillRect(20, 10, 7, 3);
    const t = this.txt(15, 18, `${n} cr`, {
      face: 'label',
      size: 4.5,
      color: PAL.paperLight,
      align: 'center',
    }).setOrigin(0.5, 0);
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

  // ------------------------------------------------------------------ stamps: heavy, anywhere

  private pickStamp(s: 'RECORD' | 'CONTEST' | 'HERON'): void {
    if (this.deskState !== 'serving' || this.pressing) return;
    // CONTESTED needs a slip: first, which entry is wrong?
    if (s === 'CONTEST' && !this.shift.currentSlip() && this.sim.hasTool('crossref')) {
      this.dropStamp();
      this.openContestCard();
      return;
    }
    if (this.pen) this.setPen(false);
    this.setCompare(false, true);
    this.letGo();
    this.tools.off();
    this.dropStamp(true);
    this.held = s;
    const rack = this.rackStamps.get(s);
    const p = this.input.activePointer;
    // It comes up out of the rack (the physics carries it to the hand from there).
    const c = this.add.container(rack ? rack.x + 17 : p.worldX, rack ? rack.y + 36 : p.worldY).setDepth(8000);
    this.stampShadow = this.add.ellipse(3, 2, 30, 10, 0x000000, 0.3);
    this.stampImg = this.add.image(0, -STAMP_HOVER, 'desk.stamps', STAMP_FRAME[s]).setOrigin(0.5, 0.97);
    if (s === 'HERON') this.stampImg.setTint(0xb8e0d0).setScale(1.12);
    c.add([this.stampShadow, this.stampImg]);
    this.stampCursor = c;
    this.stampVel = { x: 0, y: 0 };
    this.stampTilt = { a: 0, v: 0 };
    rack?.setVisible(false);
    this.rackKeys.get(s)?.setVisible(false);
    this.aimG = this.add.graphics().setDepth(7990);
    if (!services.settings.reducedMotion) {
      this.stampImg.setScale(0.86, 1.1);
      this.tweens.add({
        targets: this.stampImg,
        scaleX: s === 'HERON' ? 1.12 : 1,
        scaleY: s === 'HERON' ? 1.12 : 1,
        duration: 220,
        ease: 'Back.easeOut',
      });
    }
    services.audio.sfx('sfx.stamp_lift', {
      volume: 0.75,
      rate: s === 'HERON' ? 0.85 : 0.95 + Math.random() * 0.1,
    });
    if (s === 'HERON' && !this.sim.state.flags.heronSealHeld) {
      this.sim.setFlag('heronSealHeld');
      toast(this, 'It is heavier than it looks. The handle is cold.', 'info', 150);
    }
    this.coach.event('stamp-picked');
  }

  private dropStamp(instant = false): void {
    const s = this.held;
    const c = this.stampCursor;
    this.held = null;
    this.stampCursor = null;
    this.stampImg = null;
    this.stampShadow = null;
    this.windingUp = false;
    this.aimG?.destroy();
    this.aimG = null;
    if (!s || !c) return;
    const rack = this.rackStamps.get(s);
    const home = () => {
      rack?.setVisible(true).setY(RACK_Y - 4);
      this.rackKeys
        .get(s)
        ?.setVisible(true)
        .setY(RACK_Y + 30.5 - 4);
      if (rack)
        this.tweens.add({
          targets: [rack, this.rackKeys.get(s)].filter(Boolean),
          y: '+=4',
          duration: 90,
          ease: 'Bounce.easeOut',
        });
    };
    if (instant || !rack) {
      c.destroy();
      home();
      return;
    }
    // Back into its socket: carried over, set down with a knock of wood on wood.
    this.tweens.add({
      targets: c,
      x: rack.x + 17,
      y: rack.y + 36,
      duration: 200,
      ease: 'Quad.easeInOut',
      onComplete: () => {
        c.destroy();
        home();
        services.audio.sfx('sfx.stamp_set', { volume: 0.55, rate: 0.95 + Math.random() * 0.1 });
      },
    });
  }

  /** Press and hold: the stamp rises, the arm draws back, the shadow spreads and pales. */
  private windUp(): void {
    if (!this.stampImg || !this.stampShadow || this.windingUp) return;
    this.windingUp = true;
    const reduced = services.settings.reducedMotion;
    const img = this.stampImg;
    this.tweens.killTweensOf(img);
    this.tweens.add({
      targets: img,
      y: reduced ? -STAMP_HOVER - 3 : -STAMP_HOVER - 12,
      scaleX: 1.07,
      scaleY: 1.07,
      duration: 200,
      ease: 'Sine.easeOut',
    });
    this.tweens.add({
      targets: this.stampShadow,
      scaleX: 1.45,
      scaleY: 1.45,
      alpha: 0.15,
      x: 7,
      y: 5,
      duration: 200,
    });
    // Held up, the arm trembles a little with the weight of it.
    if (!reduced)
      this.windTremble = this.tweens.add({
        targets: img,
        x: { from: -0.4, to: 0.4 },
        duration: 45,
        yoyo: true,
        repeat: -1,
        delay: 200,
      });
  }

  /** Held up, then not brought down after all (a pinch began): it settles back to hovering. */
  private lowerStamp(): void {
    this.windingUp = false;
    this.windTremble?.stop();
    this.windTremble = null;
    const img = this.stampImg;
    if (img) {
      this.tweens.killTweensOf(img);
      const k = this.held === 'HERON' ? 1.12 : 1;
      this.tweens.add({
        targets: img,
        x: 0,
        y: -STAMP_HOVER,
        scaleX: k,
        scaleY: k,
        duration: 150,
        ease: 'Sine.easeOut',
      });
    }
    if (this.stampShadow)
      this.tweens.add({
        targets: this.stampShadow,
        scaleX: 1,
        scaleY: 1,
        alpha: 0.3,
        x: 3,
        y: 2,
        duration: 150,
      });
  }

  /** Let go: it comes down hard where the cursor is. */
  private slam(x: number, y: number): void {
    const s = this.held;
    const cur = this.stampCursor;
    if (!s || !cur || this.pressing) return;
    this.pressing = true;
    this.windingUp = false;
    this.windTremble?.stop();
    this.windTremble = null;
    this.aimG?.clear();
    const reduced = services.settings.reducedMotion;
    cur.setPosition(x, y);
    const target = this.topDocAt(x, y);
    const img = this.stampImg;
    if (img) {
      this.tweens.killTweensOf(img);
      img.setX(0).setRotation(0);
    }
    this.stampTilt = { a: 0, v: 0 };
    services.audio.sfx('sfx.stamp_swish', { volume: 0.45, rate: 0.9 + Math.random() * 0.2 });
    this.tweens.add({
      targets: img,
      y: 2,
      scaleY: 0.9,
      scaleX: 1.03,
      duration: reduced ? 1 : 65,
      ease: 'Expo.easeIn',
    });
    this.tweens.add({
      targets: this.stampShadow,
      scaleX: 0.55,
      scaleY: 0.55,
      alpha: 0.6,
      x: 1,
      y: 1,
      duration: reduced ? 1 : 65,
      ease: 'Expo.easeIn',
      onComplete: () => this.impact(s, x, y, target),
    });
  }

  /** The moment it lands: the thump, the rumble, and a frozen instant (hit-stop). */
  private impact(s: 'RECORD' | 'CONTEST' | 'HERON', x: number, y: number, target: DocumentView | null): void {
    const reduced = services.settings.reducedMotion;
    const rate = 0.93 + Math.random() * 0.12;
    const onPaper = !!target && !target.folded;
    services.audio.sfx(
      s === 'HERON' ? 'sfx.stamp_heron' : s === 'CONTEST' ? 'sfx.stamp_contest' : 'sfx.stamp_record',
      { volume: 1, rate },
    );
    if (!onPaper) services.audio.sfx('sfx.stamp_desk', { volume: 0.7, rate });
    this.rumble(s === 'HERON' ? 1 : s === 'CONTEST' ? 0.8 : 0.65);
    // The squash, at the instant of contact.
    this.stampImg?.setScale(1.13, 0.76).setY(3);
    this.stampShadow?.setScale(0.5).setAlpha(0.65);
    const stop = reduced ? 0 : TUNING.feel.hitStopMs + (s === 'RECORD' ? 0 : 20);
    // The scene clock (not window.setTimeout): it pauses with the scene and is cleared on shutdown, so a
    // pause pressed during the hit-stop can't leave the tweens frozen and the stamp stuck down.
    this.tweens.timeScale = 0;
    this.time.delayedCall(stop, () => {
      this.tweens.timeScale = 1;
      this.afterImpact(s, x, y, target);
    });
  }

  /** Shake, shockwave, dust, ink, the papers jumping, the recoil — and the verdict. */
  private afterImpact(
    s: 'RECORD' | 'CONTEST' | 'HERON',
    x: number,
    y: number,
    target: DocumentView | null,
  ): void {
    const reduced = services.settings.reducedMotion;
    const cam = this.cameras.main;
    const weight = s === 'HERON' ? 1.3 : s === 'CONTEST' ? 1.12 : 1;
    if (!reduced) {
      cam.setScroll(0, -TUNING.feel.cameraDip * weight);
      this.tweens.add({ targets: cam, scrollY: 0, duration: 160, ease: 'Back.easeOut' });
      cam.shake(TUNING.feel.shakeMs, TUNING.feel.shake * weight);
      this.shockwave(x, y, s);
    }
    for (const v of this.docViews.values()) {
      if (v === target) continue;
      const d = Phaser.Math.Distance.Between(x, y, v.x + v.vw / 2, v.y + v.vh / 2);
      if (d < 240) v.jostle((1 - d / 280) * weight);
    }
    if (!reduced) {
      for (const [k, r] of this.rackStamps)
        if (r.visible)
          this.tweens.add({
            targets: [r, this.rackKeys.get(k)].filter(Boolean),
            y: '-=2',
            duration: 50,
            yoyo: true,
          });
      this.tweens.add({ targets: this.bellG, y: -1.5, duration: 40, yoyo: true });
      this.tweens.add({ targets: this.phone, y: this.phone.y - 2, duration: 45, yoyo: true });
    }
    if (target && !target.folded) {
      target.dip();
      target.jolt();
      const l = this.local(target, x, y);
      const mark: StampMark = {
        stamp: s === 'RECORD' ? 'APPROVE' : s === 'CONTEST' ? 'REJECT' : 'HERON',
        action: s,
        x: l.x,
        y: l.y,
        rot: (Math.random() - 0.5) * 0.2,
        ink: 0.66 + Math.random() * 0.34,
        pressure: 0.9 + Math.random() * 0.28,
        seed: Math.floor(Math.random() * 1e9),
      };
      target.doc.stamps.push(mark);
      target.drawStamp(mark);
      this.inkSpatter(x, y, s);
      const c = this.shift.current;
      if (c && this.isRequest(target)) this.verdict(s, c);
      else if (c) toast(this, "That's not the permit. The ink's on it now.", 'info', 160);
    }
    // The recoil: the stamp springs back up off the paper, the rubber peeling away.
    const img = this.stampImg;
    if (img)
      this.tweens.add({
        targets: img,
        scaleY: 1,
        scaleX: 1,
        y: -STAMP_HOVER - 4,
        duration: 190,
        ease: 'Back.easeOut',
      });
    this.tweens.add({
      targets: this.stampShadow,
      scaleX: 1.1,
      scaleY: 1.1,
      alpha: 0.25,
      x: 4,
      y: 3,
      duration: 190,
    });
    if (target && !target.folded)
      this.time.delayedCall(70, () =>
        services.audio.sfx('sfx.stamp_peel', { volume: 0.4, rate: 0.9 + Math.random() * 0.25 }),
      );
    this.time.delayedCall(230, () => {
      this.pressing = false;
      this.dropStamp();
    });
  }

  /** A ring of air and a puff of paper dust from where it landed. */
  private shockwave(x: number, y: number, s: 'RECORD' | 'CONTEST' | 'HERON'): void {
    const color = s === 'CONTEST' ? 0xa8302a : s === 'HERON' ? PAL.verdigris : 0x1e2028;
    const ring = this.add.graphics().setDepth(7950);
    const st = { r: 8, a: 0.5 };
    this.tweens.add({
      targets: st,
      r: s === 'HERON' ? 52 : 40,
      a: 0,
      duration: 300,
      ease: 'Quad.easeOut',
      onUpdate: () => {
        ring.clear();
        ring.lineStyle(2, color, st.a).strokeEllipse(x, y, st.r * 2, st.r * 1.1);
        ring.lineStyle(1, 0xffffff, st.a * 0.5).strokeEllipse(x, y, st.r * 1.6, st.r * 0.85);
      },
      onComplete: () => ring.destroy(),
    });
    for (let i = 0; i < 12; i++) {
      const a = Math.random() * Math.PI * 2;
      const d = this.add
        .rectangle(x + Math.cos(a) * 18, y + Math.sin(a) * 6, 1, 1, PAL.paperLight, 0.85)
        .setDepth(7951);
      const r = 26 + Math.random() * 26;
      this.tweens.add({
        targets: d,
        x: x + Math.cos(a) * r,
        y: y + Math.sin(a) * r * 0.45 - 6 - Math.random() * 10,
        alpha: 0,
        duration: 380 + Math.random() * 260,
        ease: 'Cubic.easeOut',
        onComplete: () => d.destroy(),
      });
    }
  }

  private rumble(strength: number): void {
    try {
      for (const gp of navigator.getGamepads?.() ?? []) {
        const act = (
          gp as
            (Gamepad & { vibrationActuator?: { playEffect(t: string, o: object): Promise<unknown> } }) | null
        )?.vibrationActuator;
        void act?.playEffect('dual-rumble', {
          duration: 90,
          strongMagnitude: strength,
          weakMagnitude: strength * 0.5,
        });
      }
    } catch {
      /* no gamepad */
    }
  }

  private inkSpatter(x: number, y: number, s: 'RECORD' | 'CONTEST' | 'HERON'): void {
    if (services.settings.reducedMotion) return;
    const color = s === 'CONTEST' ? 0xa8302a : s === 'HERON' ? PAL.verdigris : 0x1e2028;
    for (let i = 0; i < 7; i++) {
      const d = this.add.circle(x, y, 1, color, 0.8).setDepth(7900);
      const a = Math.random() * Math.PI * 2,
        r = 14 + Math.random() * 20;
      this.tweens.add({
        targets: d,
        x: x + Math.cos(a) * r,
        y: y + Math.sin(a) * r * 0.6,
        alpha: 0,
        duration: 260 + Math.random() * 120,
        ease: 'Quad.easeOut',
        onComplete: () => d.destroy(),
      });
    }
  }

  /** The request has been stamped (or put in the tray): judge it. */
  private verdict(action: Action, c: Case): ActResult | null {
    const slip = action === 'CONTEST' ? this.shift.currentSlip() : null;
    const res = this.shift.act(action);
    if (!res) return null;
    this.coach.event('stamped');
    if (res.bounced) {
      this.bounceCount++;
      services.audio.sfx('sfx.wrong', { volume: 0.5 });
      toast(
        this,
        'Sent back: a contest needs a correction slip. Pick up CONTESTED again and say which entry is wrong.',
        'bad',
        150,
      );
      this.hint(this.bounceCount >= 2 ? 3 : 2);
      return res;
    }
    if (res.score?.result === 'partial') {
      this.partialCount++;
      this.oskeNote(res.score.note);
      if (this.partialCount >= 2) this.hint(3);
    } else if (res.score?.result === 'wrong-reason') this.oskeNote(res.score.note);
    if (res.passedTheBuck) toast(this, "In Oske's tray. It wasn't his.", 'info', 150);
    if (res.noted) toast(this, res.noted, 'bad', 150);
    if (!res.verdict.correct) {
      const reason = c.issues[0]?.text ?? 'The papers agreed with themselves.';
      const want = [
        ...new Set(
          c.expected.map(
            (e) =>
              ACTION_LABEL[e === 'APPROVE' || e === 'SEAL' ? 'RECORD' : e === 'REFER' ? 'TRAY' : 'CONTEST'],
          ),
        ),
      ].join(' / ');
      this.citation(
        `CITATION — ${reason} Should have been: ${want}.${this.shift.warnings > this.shift.freeWarnings ? ' Pay docked.' : ' (Warning)'}`,
      );
    }
    // Timer off: the day still moves, a case at a time, so the calls, the hatch and the tube arrive in
    // their order (they used to wait for a clock that never came; the bell rings after quota + 2).
    if (services.settings.timer === 'off') {
      this.shift.tick(
        Math.round((this.shift.endMinute - this.shift.plan.shiftStart) / (this.shift.plan.quota + 2)),
      );
      this.updateClock();
    }
    if (res.tip) this.time.delayedCall(900, () => this.coinOnCounter(res.tip));
    this.mech?.afterVerdict(res);
    // A petitioner with a story of their own stays with him a moment after they go.
    const thought = c.thought?.[res.verdict.stamp] ?? c.thought?.any;
    if (thought)
      this.time.delayedCall(1900, () =>
        this.margin({ id: `vig:${c.vignette ?? c.id}`, text: thought, linger: null }),
      );
    if (res.streakBonus)
      this.time.delayedCall(1200, () =>
        toast(this, `A clean run: ${res.streak} in a row. +${res.streakBonus} cr`, 'good', 150),
      );
    this.deskState = 'leaving';
    // A correction that went through is pencilled onto the paper; the papers wait a moment to be seen.
    const linger =
      slip && res.verdict.correct && (res.score?.result === 'full' || res.score?.result === 'partial')
        ? this.markCorrection(slip, res.score.result === 'full')
        : 0;
    // Round 17: now and then they do something about it (the gun, ink, a faint…), and the desk waits for it to end.
    if (res.incident) this.time.delayedCall(650 + linger, () => this.playIncident(c, res));
    else this.time.delayedCall(650 + linger, () => this.dismiss(c, res.response, res.responseTone));
    this.refreshTally();
    return res;
  }

  /** The red pencil on the paper and a mark on the slip. Returns how much longer the papers should stay. */
  private markCorrection(slip: CorrectionSlip, exact: boolean): number {
    const r = refFromKey(slip.field);
    const v = r.kind === 'field' ? this.docViews.get(r.docId) : undefined;
    if (v?.folded) this.toggleFold(v);
    this.time.delayedCall(260, () => v?.active && v.strike(r.kind === 'field' ? r.field : '', slip.value));
    this.time.delayedCall(420, () => {
      services.audio.sfx('sfx.confirm', { volume: exact ? 0.55 : 0.3, rate: exact ? 1.15 : 0.9 });
      const color = exact ? PAL.stampGreen : PAL.inkSoft;
      const mark = this.add.container(SLIP.x + SLIP.w - 40, SLIP.y + 22).setRotation(-0.12);
      const word = this.txt(0, 0, exact ? 'EXACT' : 'HALF-RIGHT', {
        face: 'label',
        size: 7,
        color,
        bold: true,
      }).setOrigin(0.5);
      const frame = this.add.graphics();
      frame.fillStyle(0xf2d8d0, 0.75).fillRect(-word.width / 2 - 5, -8, word.width + 10, 16);
      frame.lineStyle(1.5, color, 0.95).strokeRect(-word.width / 2 - 5, -8, word.width + 10, 16);
      mark.add([frame, word]);
      this.padLayer.add(mark);
      if (!services.settings.reducedMotion) {
        mark.setScale(1.7).setAlpha(0);
        this.tweens.add({ targets: mark, scale: 1, alpha: 1, duration: 150, ease: 'Back.easeOut' });
      }
    });
    return 900;
  }

  /** Drop the request in Oske's tray. */
  private toTray(): void {
    const c = this.shift.current;
    const v = this.requestView();
    if (!c || !v || this.deskState !== 'serving') return;
    services.audio.sfx('sfx.paper_slide', { volume: 0.7, rate: 0.8 });
    this.tweens.add({
      targets: v,
      x: TRAY.x + 4,
      y: TRAY.y + 10,
      scale: 0.3,
      rotation: 0.1,
      duration: 260,
      ease: 'Quad.easeIn',
    });
    this.coach.event('tray');
    this.verdict('TRAY', c);
  }

  private coinOnCounter(n: number): void {
    const coin = this.add.circle(300, 110, 3, PAL.gold).setStrokeStyle(1, PAL.brass).setDepth(80);
    services.audio.sfx('sfx.coin', { volume: 0.7 });
    this.tweens.add({ targets: coin, y: 130, duration: 220, ease: 'Bounce.easeOut' });
    this.floatLabel(300, 112, `+${n} cr`, PAL.gold, true);
    this.time.delayedCall(1400, () =>
      this.tweens.add({ targets: coin, alpha: 0, duration: 300, onComplete: () => coin.destroy() }),
    );
  }

  private citation(text: string): void {
    const g = this.add.container(240, 360).setDepth(7000);
    const t = this.txt(6, 5, text, { face: 'type', size: 6, color: PAL.ink, wrap: 150 });
    const bg = this.add
      .rectangle(0, 0, 162, t.height + 12, 0xf4d8d0)
      .setOrigin(0, 0)
      .setStrokeStyle(1, PAL.stampRed);
    g.add([bg, t]);
    services.audio.sfx('sfx.terminal_print', { volume: 0.4, rate: 1.4 });
    this.tweens.add({
      targets: g,
      y: 360 - t.height - 16,
      duration: 500,
      ease: 'Sine.easeOut',
      hold: 3500 + text.length * 30,
      yoyo: true,
      onComplete: () => g.destroy(),
    });
  }

  /** A note from Oske on the corner of the desk. */
  private oskeNote(text: string): void {
    if (!text) return;
    const c = this.add.container(240, 150).setDepth(7100).setAlpha(0);
    const t = this.txt(8, 16, text, { face: 'hand', size: 7, color: PAL.inkBlue, wrap: 160 });
    const bg = this.add
      .rectangle(0, 0, 176, t.height + 28, 0xf2e6a0, 0.98)
      .setOrigin(0, 0)
      .setStrokeStyle(1, PAL.paperDark);
    c.add([bg, this.txt(8, 5, '— H.O.', { face: 'label', size: 5, color: PAL.inkSoft }), t]);
    this.tweens.add({
      targets: c,
      alpha: 1,
      duration: 200,
      hold: 3500 + text.length * 30,
      yoyo: true,
      onComplete: () => c.destroy(),
    });
  }

  /**
   * Tiered hints on the correction flow, so nobody gets stuck: 1 — a mismatch has sat there a while
   * with no pen; 2 — a contest came back without a slip; 3 — again: exactly what to circle and where
   * the truth is.
   */
  private hint(tier: 1 | 2 | 3): void {
    const c = this.shift.current;
    if (!c || !services.settings.tutorials) return;
    const key = `${c.id}:${tier}`;
    if (this.hintsShown.has(key)) return;
    this.hintsShown.add(key);
    if (tier === 1)
      this.oskeNote(
        keyed(
          'A mismatch is only a mismatch. If it matters, pick up CONTESTED ([key:stampContest]) and say which end of your thread is wrong.',
        ),
      );
    else if (tier === 2)
      this.oskeNote(
        'A contest carries a slip: which entry is wrong, what is true, and what proves it. A thread between the two gives you all three.',
      );
    else {
      // Round 17: a forgery only an instrument shows: the hint names the instrument first.
      const forged = c.docs.find((d) => d.forgery?.kind === 'microprint' || d.forgery?.kind === 'ink');
      const need =
        forged?.forgery?.kind === 'microprint'
          ? forged.lit?.includes('loupe')
            ? null
            : 'Hold the loupe over the permit, along its band.'
          : forged?.forgery?.kind === 'ink' && !forged.tested?.includes(forged.forgery.field ?? '')
            ? 'Try a drop of the reagent on its entries, one by one.'
            : null;
      if (need) return this.oskeNote(`${need} Some papers are only wrong where the eye can't go.`);
      // The last hint names the thread to pull, if one can show it; otherwise what to circle and cite.
      const route = threadRoute(this.shift, c, false);
      if (route) {
        const a = this.shortRef(refKey(route.wrong), true),
          b = this.shortRef(refKey(route.other), true);
        const ledger =
          route.other.kind === 'field' &&
          this.shift.deskDocs().find((d) => d.id === (route.other as { docId: string }).docId)?.type ===
            'ledger_extract';
        return this.oskeNote(
          `Click ${a}, then ${b}${ledger ? ' (the Ledger, printed at the terminal)' : ''}. Then CONTESTED: ${a} is the wrong end.`,
        );
      }
      const sol = solveCase(this.shift, c, false);
      if (!sol.slip) return;
      const what = labelOfRef(this.sim, this.shift, sol.slip.field);
      const proof = sol.slip.source
        ? labelOfRef(this.sim, this.shift, sol.slip.source)
        : 'the Ledger, printed at the terminal';
      this.oskeNote(
        `Take the pen to ${what}. ${sol.slip.value ? `The true entry is "${sol.slip.value}". ` : ''}The proof is ${proof}.`,
      );
    }
  }

  private dismiss(c: Case, response: string, tone?: string): void {
    if (response) this.say(response, false, tone);
    for (const d of c.docs) {
      const v = this.docViews.get(d.id);
      if (!v) continue;
      this.tweens.add({
        targets: v,
        x: 172,
        y: 118,
        scale: 0.35,
        alpha: 0,
        duration: 450,
        ease: 'Cubic.easeIn',
        onComplete: () => v.destroy(),
      });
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
    if (this.ticket) {
      const k = this.ticket;
      this.ticket = null;
      this.tweens.add({ targets: k, alpha: 0, y: k.y - 6, duration: 250, onComplete: () => k.destroy() });
    }
    this.letGo();
    this.closeContestCard();
    this.focused = null;
    this.ledgerSlipOffset = 0;
    services.audio.sfx('sfx.paper_slide', { volume: 0.6 });
    this.askBtn?.container.destroy();
    this.askBtn = null;
    this.tutorialCard?.destroy();
    this.tutorialCard = null;
    this.refreshQuestion();
    this.time.delayedCall(1100, () => {
      if (this.portrait) {
        const p = this.portrait;
        this.portrait = null;
        this.walkOut(p, c);
        services.audio.sfx('sfx.footsteps', { volume: 0.35, rate: 0.95 });
      }
      this.refreshTally();
      this.refreshPad();
      this.time.delayedCall(500, () => {
        this.deskState = 'idle';
        this.speech.setText('');
        this.speechBg.clear();
        this.refreshQuestion();
        if (this.shift.over) this.endOfDay();
        else {
          this.checkPhone();
          this.coach.offer(this.nextLesson());
          if (this.nextQueued) {
            this.nextQueued = false;
            this.time.delayedCall(250, () => this.callNext());
          }
        }
      });
    });
  }

  private nextLesson(): string {
    const order: [string, string][] = [
      ['stamps', 'desk.verdicts'],
      ['terminal', 'desk.terminal'],
      ['rulebook', 'desk.rulebook'],
      ['crossref', 'desk.tidy'],
      ['magnifier', 'tool.lamp'],
      ['phone', 'tool.phone'],
      ['tube', 'tool.drawer'],
      ['handwriting', 'tool.hands'],
      ['uv', 'tool.uv'],
    ];
    for (const [tool, id] of order) if (this.sim.hasTool(tool) && !this.coach.seen(id)) return id;
    return '';
  }

  // ------------------------------------------------------------------ panels

  private openRulebook(): void {
    if (this.overlay || !this.sim.hasTool('rulebook')) return;
    // Every fact has a CROSS-REFERENCE button: the page is one end of a thread, an entry the other.
    const start = this.threadStart;
    const holding = start && start.kind !== 'rule' ? labelOfRef(this.sim, this.shift, refKey(start)) : null;
    // Pages about a story form only on the days one comes to the window (Round 7).
    const formsToday = new Set(this.shift.plan.cases.map((c) => c.form as string));
    const panel = new HandbookPanel(
      this,
      this.sim.rules().filter((r) => handbookShows(r, formsToday)),
      this.sim.day,
      {
        canCrossRef: this.sim.hasTool('crossref') && this.deskState === 'serving',
        holding,
        onCrossRef: (id) => {
          // With a page already loose, a second page replaces it (two pages can't be compared).
          if (this.threadStart?.kind === 'rule') this.letGo();
          this.threadEnd({ kind: 'rule', ruleId: id });
        },
        onClose: () => (this.overlay = null),
      },
    );
    this.overlay = panel;
    this.coach.event('rulebook');
  }

  private openTerminal(prefill?: { name?: string; ledgerNo?: string }): void {
    if (this.overlay || !this.sim.hasTool('terminal')) return;
    // A random power cut lasts all day; the strike's (Round 9) until the generator at noon.
    const powerCut =
      this.sim.state.flags.powerCut === this.sim.day &&
      (!this.shift.mechanic('power-cut') || this.shift.dark());
    const panel = new TerminalPanel(this, this.shift, {
      prefill,
      suggestions: this.paperNames(),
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

  /** Names and Ledger numbers on the current case's own papers (one-click look-ups at the terminal). */
  private paperNames(): string[] {
    const out = new Set<string>();
    for (const d of (this.shift.current?.docs ?? []).filter((x) => !x.held)) {
      for (const f of docType(services.content, d)?.fields ?? []) {
        const v = (d.values[f.key] ?? '').trim();
        if (v && /^(name|ledgerNo)$/.test(f.attr) && !/^[-—–\s]+$/.test(v)) out.add(v);
      }
    }
    // Names first, then numbers.
    return [...out].sort((a, b) => Number(/\d/.test(a)) - Number(/\d/.test(b)));
  }

  private showTutorial(lines: string[]): void {
    this.tutorialCard?.destroy();
    // On a touch screen the corner menu (☰, from x 603) stands at the top right: the note stops short of it.
    const NW = isTouchDevice() ? 262 : 296;
    const c = this.add.container(338, 82).setDepth(1500);
    // Printed, not pencilled: the handwriting face at this size was hard to read (B-132). A heading says
    // whose note it is; the lines are set a little apart.
    const head = this.txt(10, 5, "OSKE'S NOTE", { face: 'label', size: 5.5, color: PAL.stampRed });
    const text = this.txt(10, 16, lines.map((l) => `• ${keyed(l)}`).join('\n'), {
      face: 'ui',
      size: 7.5,
      color: 0x1c1a16,
      wrap: NW - 20,
      lineSpacing: 4,
    });
    // A long note keeps its foot on the rail and its head on the screen: the type shrinks a little to fit.
    if (text.height > 136 - 24) text.setScale(Math.max(0.8, (136 - 24) / text.height));
    const h = Math.min(136, text.height * text.scaleY + 24);
    // Pinned on the wall above the desk, its foot on the dado rail: over the clock and the board, never
    // over the papers it is talking about (it used to hide the booklet's head and the terminal).
    c.setY(Math.max(4, 140 - h));
    const bg = this.add
      .rectangle(0, 0, NW, h, 0xf2e6a0, 0.97)
      .setOrigin(0, 0)
      .setStrokeStyle(1, PAL.paperDark);
    const close = this.txt(NW - 12, 2, '✕', { size: 8, color: PAL.inkSoft }).setInteractive({
      useHandCursor: true,
    });
    close.on('pointerup', () => c.destroy());
    c.add([bg, head, text, close]);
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

  /** Timer off: the window closes when the clerk says so (the quota still counts). */
  /** Developer mode: play the case in front of the clerk the right way (the stamp comes down as usual). */
  devSolve(): string {
    const c = this.shift.current;
    if (!c || this.deskState !== 'serving') return 'No case at the window.';
    this.closeContestCard();
    const sol = solveCase(this.shift, c);
    if (sol.action === 'TRAY') {
      this.toTray();
      return "To Oske's tray.";
    }
    this.testPress(sol.action);
    return `${ACTION_LABEL[sol.action]}${sol.slip ? ` — ${sol.slip.field.split('.').pop()}: ${sol.slip.value ?? '—'}` : ''}`;
  }

  /** Developer mode: close the day now (the report, then the evening). */
  devEndShift(): void {
    this.endOfDay();
  }

  private endShiftByHand(): void {
    if (services.settings.timer !== 'off' || this.deskState !== 'idle' || this.dialogue || this.overlay)
      return;
    this.endOfDay();
  }

  /** Nothing left to put down: the pause menu. The desk (and its clock) stops; no saving mid-shift. */
  private openPause(): void {
    this.scene.launch('Pause', { from: this.scene.key, noSave: true });
    this.scene.pause();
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
    this.mech?.frame();
    this.endShiftBtn?.container.setVisible(services.settings.timer === 'off' && this.deskState === 'idle');
    this.updateStampCursor(dt);
    // The thread goes back in its box when the petitioner does.
    if (this.comparing && this.deskState !== 'serving') this.setCompare(false, true);
    this.drawThreads();
    // The instrument in the hand shows on its button (Round 17).
    const m = this.tools.mode;
    if (m !== this.shownMode) {
      this.shownMode = m;
      this.modeButtons.get('lamp')?.setSelected(m === 'lamp' || m === 'uv');
      this.modeButtons.get('loupe')?.setSelected(m === 'loupe');
      this.modeButtons.get('reagent')?.setSelected(m === 'reagent');
    }
    this.pollGamepad();
    this.tutorialCard?.setVisible(!this.coach.active);
    if (this.deskState === 'report' || this.deskState === 'intro' || this.deskState === 'closing') return;
    // Tier-1 hint: a mismatch sitting there with no slip for a while.
    if (
      this.mismatchAt &&
      this.time.now - this.mismatchAt > 25000 &&
      !this.shift.currentSlip() &&
      this.deskState === 'serving'
    ) {
      this.mismatchAt = 0;
      this.hint(1);
    }
    const timer = services.settings.timer;
    if (timer !== 'off' && !this.dialogue && !this.coach.active && !this.picker) {
      let ms = TUNING.shift.msPerGameMinute * (timer === 'relaxed' ? TUNING.shift.relaxedMultiplier : 1);
      if (this.sim.state.meters.fatigue >= TUNING.fatigue.blurThreshold) ms *= TUNING.fatigue.fastClockFactor;
      this.realAccum += dt;
      while (this.realAccum >= ms) {
        this.realAccum -= ms;
        const before = this.shift.clock;
        this.shift.tick(1);
        if (Math.floor(before / 15) !== Math.floor(this.shift.clock / 15))
          services.audio.sfx('sfx.clock_tick', { volume: 0.25 });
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

  /**
   * The held stamp has weight: a spring pulls it after the hand (it lags and settles, never snaps), it
   * leans into the movement and swings back past upright before it comes to rest, and it bobs a little
   * in the air. Below it, a ghost of the impression shows where it will land, and on what.
   */
  private updateStampCursor(dt: number): void {
    const c = this.stampCursor;
    if (!c || this.pressing) return;
    const p = this.input.activePointer;
    const reduced = services.settings.reducedMotion;
    const t = Math.min(0.05, dt / 1000);
    if (reduced) {
      c.setPosition(p.worldX, p.worldY);
    } else {
      const k = TUNING.feel.carrySpring,
        damp = TUNING.feel.carryDamping;
      const v = this.stampVel;
      const tilt = this.stampTilt;
      // Small fixed steps: one big step of this spring is unstable (at 20 fps it flung the stamp off the
      // screen, B-107), so a slow frame is integrated as several short ones.
      const steps = Math.max(1, Math.ceil(t / 0.008));
      const h = t / steps;
      for (let i = 0; i < steps; i++) {
        v.x += ((p.worldX - c.x) * k - v.x * damp) * h;
        v.y += ((p.worldY - c.y) * k - v.y * damp) * h;
        c.x += v.x * h;
        c.y += v.y * h;
        // Lean into the movement (the knob leads, the die trails), then swing back like a weight on a hand.
        const want = Phaser.Math.Clamp(v.x * 0.0011, -0.38, 0.38);
        tilt.v += ((want - tilt.a) * 170 - tilt.v * 9) * h;
        tilt.a += tilt.v * h;
      }
      // Never lose it: anything non-finite, or a stamp far from the hand, is back in the hand at once.
      if (
        !Number.isFinite(c.x + c.y + tilt.a) ||
        Phaser.Math.Distance.Between(c.x, c.y, p.worldX, p.worldY) > 400
      ) {
        c.setPosition(p.worldX, p.worldY);
        this.stampVel = { x: 0, y: 0 };
        this.stampTilt = { a: 0, v: 0 };
      }
      if (this.stampImg && !this.windingUp) {
        this.stampImg.setRotation(tilt.a);
        this.stampImg.y = -STAMP_HOVER + Math.sin(this.time.now / 260) * 0.7;
      }
      if (this.stampShadow && !this.windingUp) this.stampShadow.setPosition(3 + tilt.a * 10, 2);
    }
    this.drawAim(p.worldX, p.worldY);
  }

  /** Where the impression will land: its outline on the paper under the hand (green on the permit). */
  private drawAim(x: number, y: number): void {
    const g = this.aimG;
    if (!g || !this.held) return;
    g.clear();
    const target = this.topDocAt(x, y);
    if (!target || target.folded) return;
    const ok = this.isRequest(target);
    const color = ok ? PAL.good : PAL.bad;
    const w = 74,
      h = 20;
    const pulse = 0.35 + Math.sin(this.time.now / 140) * 0.12;
    g.lineStyle(1, color, pulse);
    // dashed frame
    for (let i = -w / 2; i < w / 2; i += 6) {
      g.lineBetween(x + i, y - h / 2, x + Math.min(i + 3, w / 2), y - h / 2);
      g.lineBetween(x + i, y + h / 2, x + Math.min(i + 3, w / 2), y + h / 2);
    }
    for (let j = -h / 2; j < h / 2; j += 6) {
      g.lineBetween(x - w / 2, y + j, x - w / 2, y + Math.min(j + 3, h / 2));
      g.lineBetween(x + w / 2, y + j, x + w / 2, y + Math.min(j + 3, h / 2));
    }
    g.fillStyle(color, pulse * 0.25).fillRect(x - w / 2, y - h / 2, w, h);
  }

  /** Gamepad: bumpers move focus between papers, Y folds the focused one by its corner. */
  private pollGamepad(): void {
    const pads = typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads() : [];
    const gp = [...pads].find((g) => !!g);
    if (!gp) return;
    const pressed = (i: number) => !!gp.buttons[i]?.pressed && !this.padPrev[i];
    if (!this.overlay && !this.dialogue) {
      if (pressed(4)) this.moveFocus_(-1);
      if (pressed(5)) this.moveFocus_(1);
      if (pressed(3) && this.focused) this.toggleFold(this.focused);
    }
    this.padPrev = gp.buttons.map((b) => b.pressed);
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
    this.mech?.tick(m);
  }

  private refreshTally(): void {
    const q = this.shift.plan.quota;
    const n = this.shift.processed;
    this.tallyText.setText(
      `Quota ${q}\nDone ${n}${this.shift.streak >= 3 ? `\nRun ${this.shift.streak}` : ''}`,
    );
    this.tallyText.setColor(n >= q ? '#4a6b44' : '#2a2e3a');
    // On its note, whatever the text size ("Quota 5" used to wrap, and "Done" fall off the paper).
    this.tallyText.setScale(1);
    this.tallyText.setScale(
      Math.min(1, 31 / Math.max(1, this.tallyText.width), 36 / Math.max(1, this.tallyText.height)),
    );
    // His own pencil tally on the cork under the note: a stroke for each case put right (gated in fives),
    // a small cross for each citation.
    const g = this.tallyG;
    g.clear();
    let x = 511;
    const y = 60;
    let right = 0;
    for (const v of this.shift.verdicts) {
      if (x > 586) break;
      if (v.correct) {
        right++;
        if (right % 5 === 0) {
          g.lineStyle(1, 0x2a2e3a, 0.85).lineBetween(x - 17, y + 6, x + 1, y);
          x += 5;
        } else {
          g.lineStyle(1, 0x2a2e3a, 0.85).lineBetween(x, y - 1, x + 0.5, y + 7);
          x += 4;
        }
      } else {
        g.lineStyle(1, PAL.stampRed, 0.9)
          .lineBetween(x, y, x + 4, y + 5)
          .lineBetween(x + 4, y, x, y + 5);
        x += 7;
      }
    }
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
    const sol = solveCase(this.shift, c, false);
    this.truthText.setText(
      `[${c.id}] ${ACTION_LABEL[sol.action]} (${c.expected.join('/')}; ${c.intent.error ?? 'clean'})${c.herrings?.length ? ` herrings: ${c.herrings.join(', ')}` : ''}\n${sol.slip ? `circle ${sol.slip.field} · true ${sol.slip.value ?? '—'} · proof ${sol.slip.source ?? '(print the Ledger)'}` : ''}\n${c.issues.map((i) => `- ${i.kind}: ${i.text}`).join('\n')}`,
    );
  }

  // ------------------------------------------------------------------ end of day

  private endOfDay(): void {
    if (this.deskState === 'report' || this.deskState === 'closing') return;
    this.deskState = 'closing';
    this.dropStamp(true);
    this.closeContestCard();
    this.setPen(false);
    this.letGo();
    // A capsule left in the basket all day is brought round at the bell: what came up the tube (a
    // misrouted requisition, a page from the Heron Register) is never lost to a player who didn't see it.
    if (this.tools.pending()) {
      toast(
        this,
        'At the bell, Mr Fell from the tube desk brings round a capsule nobody opened.',
        'info',
        150,
      );
      const beats = this.tools.collect(true);
      if (beats.length) {
        const next = () => {
          const b = beats.shift();
          if (b) this.runDialogue(b, undefined, next);
          else this.closeShift();
        };
        this.time.delayedCall(900, next);
        return;
      }
    }
    this.closeShift();
  }

  /** The bell: the day's calls, then the outro, then the report. */
  private closeShift(): void {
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
    // Whatever was still being said on the desk (the bell's toast) makes way for the day sheet.
    for (const o of this.children.list.filter((x) => x.name === 'toast')) o.destroy();
    const report = this.sim.finishShift();
    const v = this.shift.verdicts;
    const c = this.add.container(0, 0).setDepth(6000);
    c.add(this.add.rectangle(0, 0, 640, 360, 0x000000, 0.55).setOrigin(0, 0).setInteractive());
    // The day sheet: the sums on the left, every case at the window on the right.
    const X = 130,
      Y = 30,
      W = 380,
      H = 290;
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.35).fillRect(X + 3, Y + 4, W, H);
    g.fillStyle(0xf0e6cc, 1).fillRect(X, Y, W, H);
    g.lineStyle(1, PAL.paperDark, 1).strokeRect(X + 0.5, Y + 0.5, W - 1, H - 1);
    g.lineStyle(1, PAL.stampRed, 0.45).lineBetween(X + 14, Y, X + 14, Y + H);
    g.lineStyle(1, PAL.inkFaded, 0.35).lineBetween(X + 196, Y + 34, X + 196, Y + H - 40);
    c.add(g);
    const full = v.filter((x) => x.slipResult === 'full').length;
    const partial = v.filter((x) => x.slipResult === 'partial').length;
    const lines = [
      `Processed: ${report.processed} (quota ${report.quota})`,
      `Correct: ${report.correct}`,
      `Citations: ${report.wrong}`,
      full || partial ? `Corrections: ${full} exact${partial ? `, ${partial} half` : ''}` : '',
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
    c.add(this.txt(X + 24, Y + 12, 'END OF DAY', { face: 'label', size: 7, color: PAL.stampRed }));
    c.add(
      this.txt(
        X + 24,
        Y + 22,
        `${WEEKDAYS[weekdayIndex(this.shift.plan.date)]} ${formatOfficial(this.shift.plan.date)}`,
        { face: 'type', size: 6.5, color: PAL.inkSoft },
      ),
    );
    const sums = this.txt(X + 24, Y + 40, lines.join('\n'), {
      face: 'type',
      size: 6.5,
      color: PAL.ink,
      wrap: 164,
      lineSpacing: 2,
    });
    if (sums.height > H - 86) sums.setScale(Math.max(0.75, (H - 86) / sums.height));
    c.add(sums);
    // Every case, with the clerk's own mark beside it.
    c.add(this.txt(X + 206, Y + 22, 'AT THE WINDOW', { face: 'label', size: 5, color: PAL.inkSoft }));
    const marks = this.add.graphics();
    c.add(marks);
    let y = Y + 40;
    const shown = v.slice(0, 12);
    for (const verdict of shown) {
      const kase = this.shift.queue.find((q) => q.id === verdict.caseId);
      const who = kase?.petitioner?.name ?? kase?.docs[0]?.values.name ?? kase?.form ?? '';
      const what =
        verdict.action === 'TRAY'
          ? "Oske's tray"
          : verdict.action === 'CONTEST'
            ? verdict.slipResult === 'full'
              ? 'contested · exact'
              : verdict.slipResult === 'partial'
                ? 'contested · half'
                : verdict.slipResult === 'wrong-reason'
                  ? 'contested · wrong reason'
                  : 'contested'
            : verdict.action === 'HERON'
              ? 'the Heron Seal'
              : 'so recorded';
      const half =
        verdict.correct && (verdict.slipResult === 'partial' || verdict.slipResult === 'wrong-reason');
      const mx = X + 206,
        my = y + 4;
      if (!verdict.correct)
        marks
          .lineStyle(1.5, PAL.stampRed, 1)
          .lineBetween(mx, my - 3, mx + 6, my + 3)
          .lineBetween(mx + 6, my - 3, mx, my + 3);
      else
        marks
          .lineStyle(1.5, half ? PAL.inkSoft : PAL.stampGreen, 1)
          .lineBetween(mx, my, mx + 2, my + 3)
          .lineBetween(mx + 2, my + 3, mx + 7, my - 4);
      const t = this.txt(X + 218, y, `${who}`, { face: 'type', size: 6, color: PAL.ink });
      const w2 = this.txt(X + 218, y + 8, what, {
        face: 'hand',
        size: 6,
        color: verdict.correct ? PAL.inkBlue : PAL.stampRed,
      });
      for (const x of [t, w2]) if (x.width > W - 228) x.setScale((W - 228) / x.width, 1);
      c.add([t, w2]);
      y += 19;
    }
    if (v.length > shown.length)
      c.add(
        this.txt(X + 218, y, `and ${v.length - shown.length} more`, {
          face: 'hand',
          size: 6,
          color: PAL.inkSoft,
        }),
      );
    if (!v.length)
      c.add(this.txt(X + 206, y, 'Nobody, today.', { face: 'hand', size: 7, color: PAL.inkSoft }));
    const btn = this.button(X + W / 2 - 40, Y + H - 28, 'Go home', () => this.leave(), {
      w: 80,
      h: 18,
      size: 9,
      bg: PAL.paper,
      bgHover: PAL.paperLight,
      border: PAL.ink,
    });
    btn.container.setDepth(6001);
    c.setAlpha(0);
    this.tweens.add({ targets: c, alpha: 1, duration: 250 });
    services.audio.sfx('sfx.coin', { volume: report.pay > 0 ? 0.6 : 0 });
  }

  private leave(): void {
    services.audio.stop('ambience', 800);
    const elsewhere = this.shift.plan.script?.eveningScene;
    this.goto(elsewhere && this.scene.manager.keys[elsewhere] ? elsewhere : 'Evening', undefined, 700);
  }

  // ------------------------------------------------------------------ DeskHost

  lightDoc(docId: string, mode: 'lamp' | 'uv' | 'loupe'): void {
    if (!this.caseOpen()) return;
    const d = this.shift.deskDocs().find((x) => x.id === docId);
    const seen = !!d?.lit?.includes(mode);
    this.shift.light(docId, mode);
    if (!d || seen) return;
    if (mode === 'loupe' && d.forgery?.kind === 'microprint')
      toast(this, "Under the loupe, the line along the band isn't what the Hall prints.", 'info', 170);
    // What the light shows, said once (Round 14).
    if (mode === 'lamp' && d.overwritten && Object.keys(d.overwritten).length)
      toast(this, 'Under the lamp: one figure written over another.', 'info', 170);
    if (mode === 'uv' && d.voided)
      toast(this, 'Under the violet light, across the permit: VOID.', 'info', 170);
  }

  docViewsList(): DocumentView[] {
    return [...this.docViews.values()];
  }

  /** The topmost paper under a point, honouring rotation and folding. */
  topDocAt(x: number, y: number): DocumentView | null {
    let top: DocumentView | null = null;
    for (const v of this.docViews.values()) {
      if (!v.active || !v.visible) continue;
      const l = this.local(v, x, y);
      if (l.x >= 0 && l.y >= 0 && l.x < v.vw && l.y < v.vh && (!top || v.depth > top.depth)) top = v;
    }
    return top;
  }

  placeReference(doc: Doc): void {
    const d = { ...doc, persistent: true, reference: true };
    this.shift.receive(d, true);
    const v = this.placeDoc(
      d,
      300 + Math.floor(Math.random() * 30),
      170 + Math.floor(Math.random() * 20),
      false,
    );
    v.setAlpha(0);
    this.tweens.add({ targets: v, alpha: 1, duration: 300 });
  }

  setOverlay(o: { close(): void } | null): void {
    this.overlay = o;
  }

  hasOverlay(): boolean {
    return !!this.overlay || !!this.dialogue || !!this.picker || !!this.contestCard;
  }

  playBeat(dialogueId: string): void {
    this.runDialogue(dialogueId, undefined);
  }

  nudge(
    id: string,
    text: string,
    linger: string | null,
    delayMs: number,
    stillDue: () => boolean = () => true,
  ): void {
    this.time.delayedCall(delayMs, () => {
      if (!this.sys.isActive() || this.deskState === 'report' || !stillDue()) return;
      this.margin({ id, text, linger });
    });
  }

  // ------------------------------------------------------------------ test hooks

  currentCase(): Case | null {
    return this.shift.current;
  }
  testCallNext(): void {
    this.callNext();
  }
  /** Put a generated case of this permit and fault next in the queue (Round 7 e2e). */
  testQueueGenerated(form: string, outcome: Stamp, error: string | null, seed = 'e2e'): string {
    const c = this.sim.generator.generate(new Rng(`${seed}:${form}:${error}`), this.sim.day, this.sim.act, {
      form: form as Case['form'],
      outcome,
      error: error ?? undefined,
    });
    this.shift.queue.splice(this.shift.index + 1, 0, c);
    return c.id;
  }
  /** Round 18: the desk's Help card (today's notices; with `more`, whether one is about the person at the window). */
  testOpenHelp(): string {
    const h = deskHelp(this.sim, this.shift);
    openHelp(this, this.sim, h, t('help.desk'));
    return `${h.hint}
${h.more ?? ''}`;
  }
  /** Round 18: press ASK for the person at the window (a notice's paper, then the old ASK). */
  testAsk(): void {
    const c = this.shift.current;
    if (c && this.deskState === 'serving') this.ask(c);
  }
  /** How many thread pins are drawn on the desk (two per thread, one for a loose end). */
  testPins(): number {
    return this.shift.currentThreads().length * 2 + (this.threadStart ? 1 : 0);
  }
  /** The reading tag's text, if one is showing. */
  testReadTag(): string | null {
    if (!this.readTag) return null;
    return this.readTag.list
      .filter((o): o is Phaser.GameObjects.Text => o instanceof Phaser.GameObjects.Text)
      .map((t) => t.text)
      .join(' | ');
  }
  /** Where the carried stamp is, and its lean. */
  testStampPose(): { x: number; y: number; rot: number } | null {
    return this.stampCursor
      ? { x: this.stampCursor.x, y: this.stampCursor.y, rot: this.stampImg?.rotation ?? 0 }
      : null;
  }
  /** Play the current case as the rules require (the argument is ignored), without animation. */
  testStamp(_s?: string): void {
    const c = this.shift.current;
    if (!c || this.deskState !== 'serving') return;
    const sol = solveCase(this.shift, c);
    if (sol.slip) this.shift.setSlip(sol.slip);
    const v = this.requestView();
    if (v && sol.action !== 'TRAY') {
      const mark: StampMark = {
        stamp: 'APPROVE',
        action: sol.action,
        x: v.dw / 2,
        y: v.dh * 0.6,
        rot: 0.04,
        ink: 0.9,
        pressure: 1,
        seed: 7,
      };
      v.doc.stamps.push(mark);
      v.drawStamp(mark, false);
    }
    this.verdict(sol.action, c);
  }
  /** The full hold-and-slam, at a point on the request (fractions of its size). */
  testPress(action: 'RECORD' | 'CONTEST' | 'HERON', fx = 0.55, fy = 0.62, solve = true): void {
    const c = this.shift.current;
    const v = this.requestView();
    if (!c || !v) return;
    if (solve && action === 'CONTEST') {
      const sol = solveCase(this.shift, c);
      if (sol.slip) this.shift.setSlip(sol.slip);
    }
    this.pickStamp(action);
    this.windUp();
    const m = v.getWorldTransformMatrix();
    const x = m.getX(v.dw * fx, v.dh * fy),
      y = m.getY(v.dw * fx, v.dh * fy);
    this.time.delayedCall(240, () => this.slam(x, y));
  }
  /** The request's stamp marks, and the ink at (fx, fy) and at a far point (fractions of its size). */
  async testInk(
    fx: number,
    fy: number,
    farX = 0.05,
    farY = 0.95,
  ): Promise<{
    dw: number;
    dh: number;
    marks: { x: number; y: number; action?: string }[];
    here: number;
    far: number;
    strays: number;
  }> {
    const v = [...this.docViews.values()].find((x) => x.doc.stamps.length) ?? this.requestView();
    if (!v) return { dw: 0, dh: 0, marks: [], here: 0, far: 0, strays: 0 };
    // The densest ink within a few pixels (an imprint is letters and a frame, not a solid block).
    const densest = async (x: number, y: number) => {
      let best = 0;
      for (let dx = -6; dx <= 6; dx += 2)
        for (let dy = -6; dy <= 6; dy += 2)
          best = Math.max(
            best,
            await v.inkAlpha(
              Math.min(v.dw - 1, Math.max(0, x + dx)),
              Math.min(v.dh - 1, Math.max(0, y + dy)),
            ),
          );
      return best;
    };
    const here = await densest(v.dw * fx, v.dh * fy);
    const far = await densest(v.dw * farX, v.dh * farY);
    // Imprints are drawn into the paper's own texture; nothing may be left lying on the desk.
    const strays = this.children.list.filter((o) => o.name === 'imprint').length;
    return {
      dw: v.dw,
      dh: v.dh,
      marks: v.doc.stamps.map((m) => ({ x: m.x, y: m.y, action: m.action })),
      here,
      far,
      strays,
    };
  }
  /** Every field on every paper can be circled at its centre (the R-3 revision box couldn't). */
  testZoneAudit(): string[] {
    return [...this.docViews.values()].flatMap((v) => v.zoneAudit());
  }
  /** Each paper's on-screen bounds (B-017: none may land off the screen). */

  testPaperBounds(): { doc: string; x: number; y: number; right: number; bottom: number }[] {
    return [...this.docViews.values()]
      .filter((v) => v.visible && v.active)
      .map((v) => {
        const b = v.getBounds();
        return {
          doc: v.doc.id,
          x: Math.round(b.x),
          y: Math.round(b.y),
          right: Math.round(b.right),
          bottom: Math.round(b.bottom),
        };
      });
  }
  /** Where a paper's dog-ear corner is, in game pixels (for driving the real mouse). */
  testCornerAt(docId: string): { x: number; y: number } | null {
    const v = [...this.docViews.values()].find((x) => x.doc.id === docId);
    if (!v) return null;
    const m = v.corner.getWorldTransformMatrix();
    return {
      x: m.getX(v.corner.width / 2, v.corner.height / 2),
      y: m.getY(v.corner.width / 2, v.corner.height / 2),
    };
  }
  /** Where an entry (or the calendar, the face…) sits on screen, in game pixels — for driving the real mouse. */
  testAnchor(ref: XRef): { x: number; y: number } | null {
    return this.anchorOf(ref);
  }
  /** The current case's papers: id, type and the request's id. */
  testDocs(): { id: string; type: string; values: Record<string, string> }[] {
    // (What is on the desk: a paper still in the bearer's pocket is not, Round 18.)
    return (this.shift.current?.docs ?? []).filter((d) => !d.held).map((d) => ({ id: d.id, type: d.type, values: d.values }));
  }
  /** Every paper lying on the desk now (the case's, the day's, what came up the tube). */
  testDeskDocs(): { id: string; type: string; body?: string }[] {
    return [...this.docViews.values()].map((v) => ({ id: v.doc.id, type: v.doc.type, body: v.doc.body }));
  }
  testSlipNow(): CorrectionSlip | null {
    return this.shift.currentSlip();
  }
  testFolded(docId: string): boolean {
    return [...this.docViews.values()].find((x) => x.doc.id === docId)?.folded ?? false;
  }
  testFocused(): string | null {
    return [...this.docViews.values()].find((x) => x.focusOn)?.doc.id ?? null;
  }
  testThread(a: XRef, b: XRef): string {
    this.pull(a, b);
    const t = this.shift.currentThreads();
    return t[t.length - 1]?.result ?? '';
  }
  testCircle(ref: XRef): void {
    this.circle(ref);
  }
  testSlip(value: string | null, source: string | null): void {
    const s = this.shift.currentSlip();
    if (s) this.shift.setSlip({ ...s, value, source });
    this.refreshPad();
  }
  testOpenPicker(which: 'value' | 'source'): void {
    this.openPicker(which);
  }
  testTray(): void {
    this.toTray();
  }
  testState(): string {
    return this.deskState;
  }
  /** What the person at the window last said, and the tone they said it in (Round 13). */
  testSpeech(): { text: string; tone: string | null } {
    return { text: this.speechFull, tone: this.speechTone };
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
  /** The open Handbook: its chapter, a fact's CROSS-REFERENCE button, a chapter's tab (null when shut). */
  testHandbookChapter(): Chapter | null {
    return this.overlay instanceof HandbookPanel ? this.overlay.testChapter() : null;
  }
  testHandbookButton(ruleId: string): { x: number; y: number } | null {
    return this.overlay instanceof HandbookPanel ? this.overlay.testButton(ruleId) : null;
  }
  testHandbookTab(ch: Chapter): { x: number; y: number } | null {
    return this.overlay instanceof HandbookPanel ? this.overlay.testTab(ch) : null;
  }
  testCloseOverlay(): void {
    this.overlay?.close();
    this.closePicker();
  }
  /** 'pen' takes the pen out; anything else puts it down (the thread needs no mode now). */
  testMode(m: string): void {
    this.setPen(m === 'pen');
  }
  /** The one-thread route to the current contest (prints the Ledger if that's where the truth is). */
  testThreadRoute(): { wrong: XRef; other: XRef; slip: CorrectionSlip } | null {
    const c = this.shift.current;
    const r = c ? threadRoute(this.shift, c, true) : null;
    // A printed extract must be on the desk, as the terminal would put it there.
    for (const d of this.shift.deskDocs())
      if (!this.docViews.has(d.id) && d.type === 'ledger_extract') this.placeDoc(d, 330, 196, false);
    return r;
  }
  /** Pull a thread through the desk's own path (sound, label, pad), by refs. */
  testPull(a: XRef, b: XRef): void {
    this.pull(a, b);
  }
  /** The contest card's answers (the ends of the clerk's own disagreeing threads). */
  testContestOptions(): ContestOption[] {
    return this.shift.contestOptions();
  }
  /** Pick up CONTESTED: opens the contest card when there's no slip yet. */
  testPickContest(): boolean {
    this.pickStamp('CONTEST');
    return !!this.contestCard;
  }
  testChooseOption(i: number): void {
    const o = this.shift.contestOptions()[i];
    if (o) this.chooseOption(o);
  }
  testCloseContestCard(): void {
    this.closeContestCard();
  }
  testHeld(): string | null {
    return this.held;
  }
  testFoldAll(): void {
    this.tidy();
  }
  testFold(docId: string): void {
    const v = this.docViews.get(docId);
    if (v) this.toggleFold(v);
  }
  testQuestion(): string {
    this.question();
    return this.speech.text;
  }
  /** Grab-area audit: does input hit-testing agree with what is drawn, for every paper (rotated, folded)? */
  testGrabAudit(): {
    doc: string;
    folded: boolean;
    rotation: number;
    inside: number;
    outside: number;
    misses: number;
    cornerMisses: number;
  }[] {
    const out: {
      doc: string;
      folded: boolean;
      rotation: number;
      inside: number;
      outside: number;
      misses: number;
      cornerMisses: number;
    }[] = [];
    const cam = this.cameras.main;
    const z = cam.zoom;
    const pointer = this.input.activePointer;
    for (const v of this.docViews.values()) {
      if (!v.active) continue;
      // Only the paper being audited is tested against, so overlap doesn't count against it.
      const m = v.getWorldTransformMatrix();
      let inside = 0,
        outside = 0,
        misses = 0,
        cornerMisses = 0;
      const probe = (fx: number, fy: number, objs: Phaser.GameObjects.GameObject[]) => {
        const wx = m.getX(fx, fy),
          wy = m.getY(fx, fy);
        pointer.x = wx * z;
        pointer.y = wy * z;
        pointer.worldX = wx;
        pointer.worldY = wy;
        return this.input.manager.hitTest(pointer, objs, cam);
      };
      for (let i = 1; i < 10; i++)
        for (let j = 1; j < 10; j++) {
          for (const [fx, fy, expectIn] of [
            [(i / 10) * v.vw, (j / 10) * v.vh, true],
            [-3 - (i % 3), (j / 10) * v.vh, false],
            [v.vw + 3 + (i % 3), (j / 10) * v.vh, false],
            [(i / 10) * v.vw, -3 - (j % 3), false],
            [(i / 10) * v.vw, v.vh + 3 + (j % 3), false],
          ] as [number, number, boolean][]) {
            const hit = probe(fx, fy, [v]).includes(v);
            if (expectIn) inside++;
            else outside++;
            if (hit !== expectIn) misses++;
          }
        }
      // The corner: its own small area, inside the paper's top-right.
      if (!probe(v.vw - 4, 4, [v.corner]).includes(v.corner)) cornerMisses++;
      if (probe(v.vw - 14, 14, [v.corner]).includes(v.corner)) cornerMisses++;
      out.push({
        doc: v.doc.type,
        folded: v.folded,
        rotation: v.rotation,
        inside,
        outside,
        misses,
        cornerMisses,
      });
    }
    return out;
  }
  /** Spread every document type on the desk (grab-area tests, screenshots). */
  testSpreadAllTypes(rotate: number, fold: boolean): void {
    for (const v of this.docViews.values()) v.destroy();
    this.docViews.clear();
    services.content.docTypes.forEach((t, i) => {
      const d: Doc = { id: `spread-${t.id}`, type: t.id, roles: {}, values: {}, stamps: [], title: t.title };
      const v = this.placeDoc(d, 150 + (i % 4) * 80, 150 + Math.floor(i / 4) * 30, false);
      v.setRotation(rotate * (i % 2 ? 1 : -1));
      if (fold) v.fold(true, false);
    });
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
