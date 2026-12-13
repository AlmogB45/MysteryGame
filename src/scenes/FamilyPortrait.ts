/**
 * The naming deception, part 1. A warm sepia photograph and a stack of index cards:
 * "Who waits for you at home?" Everything here should feel hopeful. Nothing sad.
 */
import Phaser from 'phaser';
import { BaseScene } from './BaseScene';
import { services } from '../app/services';
import { t } from '../i18n/i18n';
import { PAL } from '../ui/palette';
import type { FamilyConfig, Sex } from '../sim/state';
import { newSession } from '../app/flow';
import { listJoin } from '../content/template';

interface ChildPick {
  given: string;
  sex: Sex;
}

const CARD_X = 372;
const CARD_W = 248;

export class FamilyPortraitScene extends BaseScene {
  private family!: { surname: string; maiden: string; husband: string; wife: string; children: ChildPick[]; count: number };
  private figures: Phaser.GameObjects.Image[] = [];
  private caption!: Phaser.GameObjects.Text;
  private motto!: Phaser.GameObjects.Text;
  private cardLayer!: Phaser.GameObjects.Container;
  private picker: Phaser.GameObjects.Container | null = null;
  private confirmed = false;

  constructor() {
    super('FamilyPortrait');
  }

  create(): void {
    this.setupScene();
    this.confirmed = false;
    const n = services.content.familyNames;
    const r = () => Math.random();
    const pick = (xs: string[]) => xs[Math.floor(r() * xs.length)] as string;
    this.family = {
      surname: pick(n.surnames),
      maiden: pick(n.maiden),
      husband: pick(n.husband),
      wife: pick(n.wife),
      children: [
        { given: pick(n.daughters), sex: 'f' },
        { given: pick(n.sons), sex: 'm' },
        { given: pick(n.daughters), sex: 'f' },
      ],
      count: 2,
    };
    this.dedupeChildren();

    this.add.image(0, 0, 'bg.portrait_table').setOrigin(0, 0);
    // The photograph and its frame
    this.add.image(36, 62, 'img.portrait_photo').setOrigin(0, 0);
    this.figures = [];
    this.add.image(24, 50, 'img.photo_frame').setOrigin(0, 0).setDepth(5);

    const heading = this.txt(186, 16, t('portrait.heading'), { face: 'hand', size: 20, color: PAL.sepiaDark, align: 'center', bold: true });
    heading.setOrigin(0.5, 0);
    this.caption = this.txt(186, 280, '', { face: 'hand', size: 13, color: PAL.sepiaDark, align: 'center', wrap: 340 });
    this.caption.setOrigin(0.5, 0);
    this.motto = this.txt(186, 326, t('portrait.sub'), { face: 'hand', size: 10, color: PAL.sepiaDark, align: 'center' }).setOrigin(0.5, 0).setAlpha(0.8);

    this.cardLayer = this.add.container(0, 0);
    this.buildCards();
    this.refreshPhoto();

    services.audio.stopAll(300);
    services.audio.music('music.garden_motif', { fadeMs: 1200 });
    this.input.keyboard?.on('keydown-ESC', () => this.closePicker());
    this.fadeIn(900);
  }

  // ---------------------------------------------------------------- cards

  private buildCards(): void {
    this.cardLayer.removeAll(true);
    this.focusables = this.focusables.filter((f) => f.container.active);
    const n = services.content.familyNames;
    let y = 40;
    y = this.nameCard(y, t('portrait.surname'), () => this.family.surname, n.surnames, (v) => (this.family.surname = v));
    y = this.nameCard(y, t('portrait.husband'), () => this.family.husband, n.husband, (v) => (this.family.husband = v));
    y = this.nameCard(y, t('portrait.wife'), () => this.family.wife, n.wife, (v) => (this.family.wife = v), {
      label: t('portrait.maiden'),
      get: () => this.family.maiden,
      list: n.maiden,
      set: (v) => (this.family.maiden = v),
    });
    y = this.countCard(y);
    for (let i = 0; i < this.family.count; i++) y = this.childCard(y, i);

    const random = this.button(CARD_X, 322, t('portrait.random'), () => this.randomize(), { w: 110, h: 20, bg: PAL.cream, bgHover: PAL.paperLight, border: PAL.sepiaDark, textColor: PAL.sepiaDark, size: 9 });
    const begin = this.button(CARD_X + CARD_W - 110, 322, t('portrait.confirm'), () => this.confirm(), { w: 110, h: 20, bg: PAL.sepiaLight, bgHover: PAL.sepiaHighlight, border: PAL.sepiaDark, textColor: PAL.sepiaDark, size: 11 });
    this.cardLayer.add([random.container, begin.container]);
  }

  private cardBg(y: number, h: number): void {
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.12).fillRect(CARD_X + 2, y + 2, CARD_W, h);
    g.fillStyle(PAL.cream, 1).fillRect(CARD_X, y, CARD_W, h);
    g.lineStyle(1, PAL.stampRed, 0.7).lineBetween(CARD_X + 4, y + 11.5, CARD_X + CARD_W - 4, y + 11.5);
    g.lineStyle(1, PAL.paperShadow, 1).strokeRect(CARD_X + 0.5, y + 0.5, CARD_W - 1, h - 1);
    this.cardLayer.add(g);
  }

  private arrowPair(x: number, y: number, list: string[], get: () => string, set: (v: string) => void, width: number): void {
    const step = (d: number) => {
      const i = list.indexOf(get());
      set(list[(i + d + list.length) % list.length] as string);
      services.audio.sfx('sfx.page_turn', { ui: true, volume: 0.4, rate: 1.2 });
      this.dedupeChildren();
      this.buildCards();
      this.refreshPhoto();
    };
    const left = this.button(x, y, '‹', () => step(-1), { w: 14, h: 14, bg: PAL.cream, bgHover: PAL.paperLight, border: PAL.paperShadow, textColor: PAL.sepiaDark, size: 10, sfx: false });
    // Two pixels taller than its arrows: a long name in the hand face at text size A++ (a phone's default) was
    // squashed to fit the height.
    const name = this.button(x + 16, y - 1, get(), () => this.openPicker(list, get(), (v) => {
      set(v);
      this.dedupeChildren();
      this.buildCards();
      this.refreshPhoto();
    }), { w: width, h: 16, bg: PAL.cream, bgHover: PAL.paperLight, border: PAL.cream, textColor: PAL.ink, face: 'hand', size: 11, sfx: false });
    const right = this.button(x + 18 + width, y, '›', () => step(1), { w: 14, h: 14, bg: PAL.cream, bgHover: PAL.paperLight, border: PAL.paperShadow, textColor: PAL.sepiaDark, size: 10, sfx: false });
    this.cardLayer.add([left.container, name.container, right.container]);
  }

  private nameCard(
    y: number,
    label: string,
    get: () => string,
    list: string[],
    set: (v: string) => void,
    second?: { label: string; get: () => string; list: string[]; set: (v: string) => void },
  ): number {
    const h = 34;
    this.cardBg(y, h);
    this.cardLayer.add(this.txt(CARD_X + 6, y + 2, label.toUpperCase(), { face: 'label', size: 7, color: PAL.sepia }));
    if (second) {
      // A given name, then a maiden name: the surnames run longer (Merriweather), so they get the wider slot.
      this.arrowPair(CARD_X + 6, y + 15, list, get, set, 66);
      this.cardLayer.add(this.txt(CARD_X + 112, y + 17, second.label, { face: 'hand', size: 10, color: PAL.sepia }));
      this.arrowPair(CARD_X + 134, y + 15, second.list, second.get, second.set, 80);
    } else {
      this.arrowPair(CARD_X + 6, y + 15, list, get, set, 120);
    }
    return y + h + 6;
  }

  private countCard(y: number): number {
    const h = 30;
    this.cardBg(y, h);
    this.cardLayer.add(this.txt(CARD_X + 6, y + 2, t('portrait.childCount').toUpperCase(), { face: 'label', size: 7, color: PAL.sepia }));
    for (let k = 1; k <= 3; k++) {
      const b = this.button(CARD_X + 6 + (k - 1) * 30, y + 14, String(k), () => {
        this.family.count = k;
        services.audio.sfx('sfx.pin', { ui: true, volume: 0.5 });
        this.buildCards();
        this.refreshPhoto();
      }, { w: 24, h: 13, bg: PAL.cream, bgHover: PAL.paperLight, border: PAL.paperShadow, textColor: PAL.sepiaDark, size: 9, sfx: false });
      b.setSelected(this.family.count === k);
      this.cardLayer.add(b.container);
    }
    return y + h + 6;
  }

  private childCard(y: number, i: number): number {
    const h = 30;
    const n = services.content.familyNames;
    const child = this.family.children[i] as ChildPick;
    this.cardBg(y, h);
    const ordinal = ['Eldest', 'Middle', 'Youngest'];
    const label = this.family.count === 1 ? 'Your little one' : this.family.count === 2 ? ['Eldest', 'Youngest'][i] : ordinal[i];
    this.cardLayer.add(this.txt(CARD_X + 6, y + 2, (label ?? '').toUpperCase(), { face: 'label', size: 7, color: PAL.sepia }));
    const toggle = this.button(CARD_X + 6, y + 14, child.sex === 'f' ? t('portrait.daughter') : t('portrait.son'), () => {
      child.sex = child.sex === 'f' ? 'm' : 'f';
      const list = child.sex === 'f' ? n.daughters : n.sons;
      child.given = list[Math.floor(Math.random() * list.length)] as string;
      this.dedupeChildren();
      this.buildCards();
      this.refreshPhoto();
    }, { w: 54, h: 13, bg: PAL.cream, bgHover: PAL.paperLight, border: PAL.paperShadow, textColor: PAL.sepiaDark, size: 8 });
    this.cardLayer.add(toggle.container);
    const list = child.sex === 'f' ? n.daughters : n.sons;
    this.arrowPair(CARD_X + 66, y + 14, list, () => child.given, (v) => (child.given = v), 120);
    return y + h + 4;
  }

  // ---------------------------------------------------------------- picker

  private openPicker(list: string[], current: string, onPick: (v: string) => void): void {
    this.closePicker();
    const c = this.add.container(0, 0).setDepth(100);
    const shade = this.add.rectangle(0, 0, 640, 360, 0x2a1a10, 0.35).setOrigin(0, 0).setInteractive();
    shade.on('pointerup', () => this.closePicker());
    c.add(shade);
    const cols = 4;
    const rows = Math.ceil(list.length / cols);
    const cw = 92,
      rh = 14;
    const w = cols * cw + 16,
      h = rows * rh + 30;
    const x0 = Math.round(320 - w / 2),
      y0 = Math.round(Math.max(8, 180 - h / 2));
    const g = this.add.graphics();
    g.fillStyle(PAL.cream, 1).fillRect(x0, y0, w, h);
    g.lineStyle(1, PAL.sepiaDark, 1).strokeRect(x0 + 0.5, y0 + 0.5, w - 1, h - 1);
    g.lineStyle(1, PAL.stampRed, 0.6).lineBetween(x0 + 6, y0 + 16.5, x0 + w - 6, y0 + 16.5);
    c.add(g);
    c.add(this.txt(x0 + 8, y0 + 4, 'Choose a name', { face: 'label', size: 7, color: PAL.sepia }));
    list.forEach((name, i) => {
      const col = Math.floor(i / rows),
        row = i % rows;
      const tx = this.txt(x0 + 10 + col * cw, y0 + 22 + row * rh, name, {
        face: 'hand',
        size: 11,
        color: name === current ? PAL.stampRed : PAL.ink,
      });
      tx.setInteractive({ useHandCursor: true });
      tx.on('pointerover', () => tx.setColor('#9a3b32'));
      tx.on('pointerout', () => tx.setColor(name === current ? '#9a3b32' : '#2a2e3a'));
      tx.on('pointerup', () => {
        services.audio.sfx('sfx.pin', { ui: true, volume: 0.5 });
        this.closePicker();
        onPick(name);
      });
      c.add(tx);
    });
    this.picker = c;
  }

  private closePicker(): void {
    this.picker?.destroy();
    this.picker = null;
  }

  // ---------------------------------------------------------------- photo

  private refreshPhoto(): void {
    for (const f of this.figures) f.destroy();
    this.figures = [];
    // Adults centre-left, children beside them, tallest first, all standing on the meadow line.
    const foot = 62 + 186;
    const kids = this.family.children.slice(0, this.family.count);
    const frames = kids.map((_, i) => (this.family.count === 1 ? 3 : [2, 3, 4][i] as number));
    const slots: { frame: number; x: number }[] = [
      { frame: 0, x: 140 },
      { frame: 1, x: 170 },
      ...frames.map((frame, i) => ({ frame, x: 204 + i * 26 })),
    ];
    for (const s of slots) {
      const img = this.add.image(s.x, foot, 'fig.family', s.frame).setOrigin(0.5, 1).setDepth(2);
      this.figures.push(img);
    }
    const names = kids.map((k) => k.given);
    this.caption.setText(`${this.family.husband} & ${this.family.wife}, with ${listJoin(names)}.\nA Sunday in the meadow.`);
    // Two lines fit above the motto; a long family (or larger text) shrinks to fit rather than running into it.
    // Three lines' room under the photograph (long names at text size A++ used to squash to half size).
    this.caption.setScale(Math.min(1, 56 / Math.max(1, this.caption.height)));
    this.motto?.setY(Math.max(326, this.caption.y + this.caption.displayHeight + 1));
  }

  private dedupeChildren(): void {
    const n = services.content.familyNames;
    const used = new Set<string>([this.family.husband, this.family.wife]);
    for (const c of this.family.children) {
      if (used.has(c.given)) {
        const list = c.sex === 'f' ? n.daughters : n.sons;
        c.given = list.find((x) => !used.has(x)) ?? c.given;
      }
      used.add(c.given);
    }
  }

  private randomize(): void {
    const n = services.content.familyNames;
    const pick = (xs: string[]) => xs[Math.floor(Math.random() * xs.length)] as string;
    this.family.surname = pick(n.surnames);
    this.family.maiden = pick(n.maiden);
    this.family.husband = pick(n.husband);
    this.family.wife = pick(n.wife);
    this.family.count = 1 + Math.floor(Math.random() * 3);
    for (const c of this.family.children) {
      c.sex = Math.random() < 0.5 ? 'f' : 'm';
      c.given = pick(c.sex === 'f' ? n.daughters : n.sons);
    }
    this.dedupeChildren();
    services.audio.sfx('sfx.music_box_wind', { ui: true, volume: 0.5 });
    this.buildCards();
    this.refreshPhoto();
  }

  // ---------------------------------------------------------------- confirm

  familyConfig(): FamilyConfig {
    return {
      surname: this.family.surname,
      maiden: this.family.maiden,
      protagonist: this.family.husband,
      spouse: this.family.wife,
      children: this.family.children.slice(0, this.family.count).map((c) => ({ given: c.given, sex: c.sex })),
    };
  }

  /** Test hook: set the family directly. */
  setFamily(f: FamilyConfig): void {
    this.family = {
      surname: f.surname,
      maiden: f.maiden,
      husband: f.protagonist,
      wife: f.spouse,
      children: [...f.children, ...([{ given: 'Ada', sex: 'f' }, { given: 'Tomas', sex: 'm' }, { given: 'Lise', sex: 'f' }] as ChildPick[])].slice(0, 3),
      count: f.children.length,
    };
    this.buildCards();
    this.refreshPhoto();
  }

  confirm(): void {
    if (this.confirmed) return;
    this.confirmed = true;
    const game = newSession(this.familyConfig());
    game.state.phase = 'prologue';
    // The hard cut: no fade, no music. Silence, then the cemetery scene winds the box down.
    services.audio.stopAll(0);
    this.cameras.main.setBackgroundColor('#000000');
    this.children.each((c) => (c as unknown as Phaser.GameObjects.Components.Visible).setVisible?.(false));
    this.scene.start('Cemetery', {});
  }
}
