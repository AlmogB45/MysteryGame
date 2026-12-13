/**
 * Developer mode (docs/DEVMODE.md): a small DEV badge over every scene, opening a panel that works on a
 * phone as well as a desktop.
 *  - JUMP: any day (1–37) and any part of it (the morning, the street, the desk, the evening, the board,
 *    the archive, after hours, the Wall, the forgery, four bells, the epilogue), or the prologue. A jump
 *    plays every day before it with a careful clerk (src/sim/dev/autoplay.ts), so the story, tools, board
 *    and archive are where a real player would have them; or "fresh" for a bare jump.
 *  - NOW: the current game: show or play the right answer at the desk, end the shift, go to the next day,
 *    set the meters, fill the board, open the archive, all tools, the tutorials.
 * Turned on in Settings, or by tapping the version number on the title screen five times.
 */
import Phaser from 'phaser';
import { BaseScene } from './BaseScene';
import { services } from '../app/services';
import { newSession } from '../app/flow';
import { PAL } from '../ui/palette';
import { defaultFamily, type FamilyConfig } from '../sim/state';
import { actForDay } from '../sim/game';
import { dayToDate, formatLong, weekday } from '../sim/calendar/calendar';
import { forwardDay, forwardFinish, deduceAll, tryKnownCodes, type ForwardStage } from '../sim/dev/autoplay';
import { toast } from '../ui/widgets';

/** What each day is for, in a line (docs/STORY_BIBLE.md, docs/ROUND9.md §2). */
export const DEV_DAYS: Record<number, string> = {
  1: 'First morning. Oske; the two powers; the red thread',
  2: 'Pim. The Ledger search; Penhallow listed twice',
  3: 'Lamp and telephone. Ruth Coyle, alive and recorded dead',
  4: 'The tube. Bastian Rook: a backdated death',
  5: 'The Closing Act memo: closed numbers at the terminal',
  6: 'Saturday queue. Pim asks about Remembrance files',
  7: 'Sunday. Rest; the long way past the Wall',
  8: 'Edda Marrow: Pela or Pella. The first Remembrance file',
  9: 'The Q memo. The carbon tray',
  10: 'Known hands. The Private Ledger (cork board)',
  11: 'Power cut: the desk by lamplight, the printed Closed List',
  12: 'Pim is gone: report or protect. Archive and After Hours open',
  13: 'Two memos. The blotter: the Amber code',
  14: 'Sunday. The Lantern Row register',
  15: 'Oske at his door all morning. A raise and a warning',
  16: 'UV lamp. Joss Harrow: the heron watermark',
  17: 'The map cabinet: the blank above the Rise',
  18: 'Osmund Tale. "Up the Hill"',
  19: 'The seed requisition: her handwriting',
  20: 'Remembrance Day. The Memorial Wall at night',
  21: 'Sunday. The Fever Index: who was chosen',
  22: 'Census returns. Dorran Fisk: Gate Nine, four bells',
  23: 'Census. The Murmur deletion spree',
  24: "St. Ide's: Hester Vane",
  25: 'Wren Bridge. The seal stamp',
  26: 'The Burial Lottery: sand in the graves',
  27: "The 6:10. Mr Fell's stopwatch begins",
  28: 'Sunday. The Crimson archive: the rosters',
  29: 'The family file',
  30: 'The mirror: his own name on the plaque',
  31: 'Confronting Oske. The Heron code',
  32: 'The typewriter. The plan board',
  33: 'Two ledgers: pocket the blanks',
  34: 'The Heron seal at the counter',
  35: 'Sunday. The Assembly Address',
  36: 'Four bells',
  37: 'Epilogue: the Reunion Registry, a year on',
};

interface Section {
  label: string;
  scene: string;
  stage: ForwardStage;
  /** Days this part exists on. */
  on(day: number, rest: boolean): boolean;
  /** The phase the scene expects. */
  phase?: 'morning' | 'shift' | 'evening' | 'resolution' | 'epilogue' | 'credits';
}

const SECTIONS: Section[] = [
  { label: 'Morning', scene: 'Home', stage: 'morning', on: (d) => d <= 37 },
  { label: 'Street', scene: 'Commute', stage: 'morning', on: (d) => d <= 35 },
  { label: 'Desk', scene: 'Desk', stage: 'morning', phase: 'shift', on: (d, rest) => (d <= 35 && !rest) || d === 37 },
  { label: 'Evening', scene: 'Evening', stage: 'evening', on: (d) => d <= 35 },
  { label: 'Board', scene: 'Pinboard', stage: 'evening', on: (d) => d >= 10 && d <= 35 },
  { label: 'Archive', scene: 'Archive', stage: 'evening', on: (d) => d >= 12 && d <= 35 },
  { label: 'After hours', scene: 'AfterHours', stage: 'evening', on: (d) => d >= 12 && d <= 35 },
  { label: 'The Wall', scene: 'Wall', stage: 'evening', on: (d) => d === 20 },
  { label: 'Forgery', scene: 'Forgery', stage: 'evening', on: (d) => d >= 32 && d <= 35 },
  { label: 'Four bells', scene: 'Infiltration', stage: 'morning', phase: 'resolution', on: (d) => d === 36 },
  { label: 'Epilogue', scene: 'Epilogue', stage: 'morning', phase: 'epilogue', on: (d) => d === 37 },
  { label: 'Credits', scene: 'Credits', stage: 'morning', phase: 'credits', on: () => true },
];

const ACT_COLOR = [0, 0x4a6a8a, 0x6a5a8a, 0x3a7a5a, 0x8a5a3a, 0x8a3a3a];
const BG = 0x0e0d0c;

export class DevScene extends BaseScene {
  private sheet: Phaser.GameObjects.Container | null = null;
  private tab: 'jump' | 'now' = 'jump';
  private day = 1;
  private played = true;
  private deduce = true;
  private freshSeed = false;
  private info: Phaser.GameObjects.Text | null = null;

  constructor() {
    super({ key: 'Dev', active: false });
  }

  create(): void {
    this.setupScene();
    this.scene.bringToTop();
    this.day = services.session?.state.day ?? 1;
    const c = this.add.container(3, 3).setDepth(9990);
    const bg = this.add.rectangle(0, 0, 26, 12, 0x7a1e1e, 0.85).setOrigin(0, 0).setStrokeStyle(1, 0xe8c8a0, 0.9);
    const t = this.txt(13, 6, 'DEV', { face: 'label', size: 6, color: 0xffe8d0, align: 'center' }).setOrigin(0.5);
    const zone = this.add.zone(-4, -4, 34, 20).setOrigin(0, 0).setInteractive({ useHandCursor: true });
    zone.on('pointerup', () => (this.sheet ? this.close() : this.open()));
    c.add([bg, t, zone]);
    void c;
    this.input.keyboard?.on('keydown-F9', () => (this.sheet ? this.close() : this.open()));
  }

  override update(): void {
    // Above every scene, including overlays launched after it.
    const top = this.scene.manager.getScenes(true).at(-1);
    if (top && top !== this && top.scene.key !== 'Debug') this.scene.bringToTop();
    if (this.info && this.tab === 'now') this.info.setText(this.status());
  }

  private open(): void {
    this.sheet?.destroy();
    this.day = Math.max(1, Math.min(37, services.session?.state.day ?? this.day));
    this.render();
  }

  private close(): void {
    this.sheet?.destroy();
    this.sheet = null;
    this.info = null;
  }

  private render(): void {
    this.sheet?.destroy();
    const p = this.add.container(0, 0).setDepth(9980);
    this.sheet = p;
    const shade = this.add.rectangle(0, 0, 640, 360, BG, 0.95).setOrigin(0, 0).setInteractive();
    p.add(shade);
    p.add(this.txt(36, 6, 'DEVELOPER MODE', { face: 'label', size: 8, color: 0xe8c8a0 }));
    this.btn(p, 170, 4, 64, 'Jump', () => this.switch('jump'), { selected: this.tab === 'jump' });
    this.btn(p, 238, 4, 64, 'Now', () => this.switch('now'), { selected: this.tab === 'now' });
    this.btn(p, 584, 4, 50, 'Close ✕', () => this.close());
    if (this.tab === 'jump') this.renderJump(p);
    else this.renderNow(p);
  }

  private switch(t: 'jump' | 'now'): void {
    this.tab = t;
    this.render();
  }

  // ------------------------------------------------------------------ jump

  private renderJump(p: Phaser.GameObjects.Container): void {
    let y = 26;
    p.add(this.txt(10, y + 3, 'PROLOGUE', { face: 'label', size: 6, color: PAL.paperShadow }));
    this.btn(p, 70, y, 86, 'Family portrait', () => this.prologue('FamilyPortrait'));
    this.btn(p, 160, y, 70, 'Cemetery', () => this.prologue('Cemetery'));
    this.btn(p, 234, y, 86, 'The memory', () => this.prologue('Prologue'));
    this.btn(p, 324, y, 60, 'Title', () => this.start('Title'));
    y = 48;
    p.add(this.txt(10, y, 'DAY', { face: 'label', size: 6, color: PAL.paperShadow }));
    for (let d = 1; d <= 37; d++) {
      const i = d - 1;
      const x = 10 + (i % 13) * 48,
        yy = y + 10 + Math.floor(i / 13) * 24;
      const rest = this.isRest(d);
      const b = this.button(x, yy, `${d}${rest ? ' ·S' : ''}`, () => {
        this.day = d;
        this.render();
      }, { w: 44, h: 20, size: 8, face: 'label', bg: ACT_COLOR[actForDay(d)] ?? PAL.soot, bgHover: PAL.sootLight, border: d === this.day ? 0xffe0a0 : 0x000000, textColor: 0xf0e8d8 });
      if (d === this.day) {
        b.setSelected(true);
        b.label.setColor('#2a2018');
      }
      p.add(b.container);
    }
    y = 134;
    const date = dayToDate(Math.min(this.day, 36));
    const when = this.day === 37 ? '21.III.389 — a year on' : formatLong(date);
    p.add(this.txt(10, y, `Day ${this.day} · Act ${actForDay(this.day)} · ${when}`, { face: 'label', size: 7, color: 0xe8c8a0 }));
    p.add(this.txt(10, y + 12, DEV_DAYS[this.day] ?? '', { face: 'ui', size: 8, color: PAL.paperLight, wrap: 620 }));
    y = 166;
    p.add(this.txt(10, y, 'GO TO', { face: 'label', size: 6, color: PAL.paperShadow }));
    const rest = this.isRest(this.day);
    SECTIONS.forEach((s, i) => {
      const ok = s.on(this.day, rest);
      const b = this.button(10 + (i % 6) * 104, y + 10 + Math.floor(i / 6) * 26, s.label, () => this.go(s), { w: 98, h: 22, size: 8, face: 'label', bg: ok ? 0x2a3a2a : 0x1a1a1a, bgHover: 0x3a5a3a, border: ok ? 0x7aa070 : 0x333333, textColor: ok ? 0xe8f0e0 : 0x555555, disabled: !ok });
      p.add(b.container);
    });
    y = 232;
    p.add(this.txt(10, y, 'HOW', { face: 'label', size: 6, color: PAL.paperShadow }));
    this.toggle(p, 10, y + 10, 196, this.played ? 'Played through (careful clerk) ✓' : 'Fresh jump (nothing played)', () => (this.played = !this.played));
    this.toggle(p, 212, y + 10, 160, this.deduce ? 'Board filled in ✓' : 'Board left empty', () => (this.deduce = !this.deduce), this.played);
    this.toggle(p, 378, y + 10, 160, this.freshSeed ? 'New seed' : `Same seed (${services.session?.state.seed ?? 'DEVSEED1'})`, () => (this.freshSeed = !this.freshSeed));
    p.add(
      this.txt(
        10,
        y + 40,
        'Played through: every day before the one chosen is played by a clerk who gets every case right, reads the archive and fills the board, so the story, tools and notes are where a player would have them. The family is kept from the current game. A jump replaces the current game (save first if it matters).',
        { face: 'ui', size: 7, color: PAL.paperShadow, wrap: 620 },
      ),
    );
    this.btn(p, 10, 330, 120, 'Turn dev mode off', () => {
      services.updateSettings({ devMode: false });
    });
  }

  private isRest(day: number): boolean {
    if (day >= 37) return false;
    if (day === 36) return true;
    return weekday(dayToDate(day)) === 'Sunday';
  }

  private family(): FamilyConfig {
    const f = services.session?.state.family;
    if (!f) return defaultFamily();
    return { surname: f.surname, maiden: f.maiden, protagonist: f.protagonist, spouse: f.spouse, children: f.children.map((c) => ({ given: c.given, sex: c.sex })) };
  }

  private seed(): string {
    if (this.freshSeed) return `DEV${Math.floor(Math.random() * 1e6).toString().padStart(6, '0')}`;
    return services.session?.state.seed ?? 'DEVSEED1';
  }

  private go(s: Section): void {
    const day = this.day;
    const g = newSession(this.family(), this.seed());
    if (this.played) {
      const o = { deduce: this.deduce };
      while (g.day < Math.min(day, 36)) if (!forwardDay(g, o)) break;
      forwardFinish(g, day, s.stage, o);
    } else g.debugJumpToDay(day, s.scene);
    if (s.phase) g.state.phase = s.phase;
    this.start(s.scene);
  }

  private prologue(scene: string): void {
    if (scene !== 'FamilyPortrait') newSession(this.family(), this.seed());
    this.start(scene);
  }

  private start(scene: string): void {
    this.close();
    for (const s of this.scene.manager.getScenes(true)) if (s.scene.key !== 'Dev' && s.scene.key !== 'Debug') this.scene.stop(s.scene.key);
    this.scene.launch(scene, {});
    this.scene.bringToTop();
  }

  // ------------------------------------------------------------------ now

  private status(): string {
    const g = services.session;
    const scenes = this.scene.manager
      .getScenes(true)
      .map((s) => s.scene.key)
      .filter((k) => k !== 'Dev' && k !== 'Debug');
    if (!g) return `No game running.  Scenes: ${scenes.join(', ')}  ·  ${this.game.loop.actualFps.toFixed(0)} fps`;
    const m = g.state.meters;
    return [
      `Day ${g.state.day} · Act ${g.act} · ${g.state.phase} · seed ${g.state.seed} · ${this.game.loop.actualFps.toFixed(0)} fps`,
      `Scenes: ${scenes.join(', ')}`,
      `Standing ${m.standing}  Scrutiny ${m.scrutiny}  Money ${m.money}  Fatigue ${m.fatigue}  Health ${m.health}`,
      `Notes ${g.state.notebook.length} · known ${g.state.knowledge.length} · flags ${Object.keys(g.state.flags).length} · tools ${g.state.unlockedTools.length}`,
    ].join('\n');
  }

  private renderNow(p: Phaser.GameObjects.Container): void {
    this.info = this.txt(10, 28, this.status(), { face: 'terminal', size: 8, color: PAL.terminalGreen, lineSpacing: 2 });
    p.add(this.info);
    const g = services.session;
    const desk = this.scene.manager.getScene('Desk') as unknown as { devSolve?: () => string; devEndShift?: () => void; scene: Phaser.Scenes.ScenePlugin } | null;
    const atDesk = !!desk && this.scene.isActive('Desk');
    let y = 90;
    const row = (title: string) => {
      p.add(this.txt(10, y + 4, title, { face: 'label', size: 6, color: PAL.paperShadow }));
    };
    row('DESK');
    this.btn(p, 70, y, 120, 'Do this case right', () => toast(this, desk?.devSolve?.() ?? 'Not at the desk.', 'info', 300), { disabled: !atDesk });
    this.btn(p, 194, y, 130, this.registry.get('revealTruth') ? 'Answers shown ✓' : 'Show the answers', () => {
      this.registry.set('revealTruth', !this.registry.get('revealTruth'));
      this.render();
    });
    this.btn(p, 328, y, 90, 'Clock +1 hour', () => (desk as unknown as { shift?: { tick(n: number): void } }).shift?.tick(60), { disabled: !atDesk });
    this.btn(p, 422, y, 90, 'End the shift', () => {
      desk?.devEndShift?.();
      this.close();
    }, { disabled: !atDesk });
    y += 26;
    row('DAY');
    this.btn(p, 70, y, 120, 'Next morning', () => this.nextMorning(), { disabled: !g || g.state.day >= 37 });
    this.btn(p, 194, y, 130, 'This evening', () => this.thisEvening(), { disabled: !g || g.state.day > 35 });
    y += 26;
    row('METERS');
    const meter = (x: number, w: number, label: string, fn: () => void) => this.btn(p, x, y, w, label, () => {
      fn();
      this.render();
    }, { disabled: !g });
    meter(70, 80, 'Scrutiny 0', () => g && (g.state.meters.scrutiny = 0));
    meter(154, 80, 'Scrutiny 85', () => g && (g.state.meters.scrutiny = 85));
    meter(238, 70, 'Money +50', () => g && (g.state.meters.money += 50));
    meter(312, 70, 'Fatigue 0', () => g && (g.state.meters.fatigue = 0));
    meter(386, 72, 'Health 100', () => g && (g.state.meters.health = 100));
    meter(462, 80, 'Standing +20', () => g && (g.state.meters.standing = Math.min(100, g.state.meters.standing + 20)));
    y += 26;
    row('STORY');
    this.btn(p, 70, y, 120, 'Fill the board now', () => {
      if (!g) return;
      const n = deduceAll(g);
      toast(this, `${n.length} sentences made certain.`, 'info', 300);
    }, { disabled: !g });
    this.btn(p, 194, y, 130, 'Open known archive codes', () => g && tryKnownCodes(g), { disabled: !g });
    this.btn(p, 328, y, 90, 'Every tool', () => {
      if (!g) return;
      const all = new Set<string>();
      for (const d of g.content.days.values()) for (const t of d.unlock) all.add(t);
      g.unlock([...all]);
      toast(this, 'Every tool unlocked (it shows from the next scene).', 'info', 300);
    }, { disabled: !g });
    y += 26;
    row('HINTS');
    const s = services.settings;
    this.btn(p, 70, y, 120, s.tutorials ? 'Tutorial hints on ✓' : 'Tutorial hints off', () => {
      services.updateSettings({ tutorials: !s.tutorials });
      this.render();
    });
    this.btn(p, 194, y, 130, 'Show every hint again', () => {
      services.updateSettings({ tutorials: true, tutorialsSeen: [] });
      toast(this, 'Every lesson will show again.', 'info', 300);
    });
    y += 30;
    p.add(
      this.txt(10, y, 'Keyboard: F9 opens this panel. In dev builds F1 shows the debug line and F2 the old jumper.', { face: 'ui', size: 7, color: PAL.paperShadow, wrap: 620 }),
    );
    this.btn(p, 10, 330, 120, 'Turn dev mode off', () => services.updateSettings({ devMode: false }));
  }

  private nextMorning(): void {
    const g = services.session;
    if (!g) return;
    const target = g.state.day + 1;
    // A day not begun is played out by the careful clerk; a shift under way is closed; then the night.
    if (g.state.phase === 'morning') forwardDay(g);
    else {
      if (g.state.phase === 'shift' && g.shift && !g.shift.ended) g.finishShift();
      g.state.phase = 'evening';
      g.sleep();
    }
    forwardFinish(g, target, 'morning');
    this.start('Home');
  }

  private thisEvening(): void {
    const g = services.session;
    if (!g) return;
    if (g.state.phase === 'morning') forwardFinish(g, g.state.day, 'evening');
    g.state.phase = 'evening';
    this.start('Evening');
  }

  // ------------------------------------------------------------------ widgets

  private btn(p: Phaser.GameObjects.Container, x: number, y: number, w: number, label: string, fn: () => void, o: { selected?: boolean; disabled?: boolean } = {}): void {
    const b = this.button(x, y, label, fn, { w, h: 20, size: 7, face: 'label', bg: PAL.soot, bgHover: PAL.sootLight, border: PAL.paperDark, textColor: PAL.paperLight, disabled: !!o.disabled });
    if (o.selected) {
      b.setSelected(true);
      b.label.setColor('#2a2018');
    }
    p.add(b.container);
  }

  private toggle(p: Phaser.GameObjects.Container, x: number, y: number, w: number, label: string, flip: () => void, enabled = true): void {
    const b = this.button(x, y, label, () => {
      flip();
      this.render();
    }, { w, h: 22, size: 7, face: 'label', bg: 0x2a2a3a, bgHover: 0x3a3a5a, border: 0x8080a0, textColor: PAL.paperLight, disabled: !enabled });
    p.add(b.container);
  }
}
