/**
 * The last morning and after: Infiltration (four bells, how he went up), Reunion (the Seed Room, then
 * the square in full colour), Epilogue (the amended Wall and the new map), Credits.
 */
import { BaseScene } from './BaseScene';
import { services } from '../app/services';
import { PAL } from '../ui/palette';
import { playDialogue } from '../ui/DialogueBox';
import { resolveRoutes, type Resolution } from '../sim/act5/act5';
import type { Game } from '../sim/game';
import { drawMap } from '../ui/MapView';
import { addLanterns, addRain } from '../ui/fx';
import { engrave } from '../ui/engrave';
import { headstoneLines, HEADSTONE } from './Cemetery';

function sim(): Game {
  return services.session as Game;
}

async function card(scene: BaseScene, text: string, ms = 2600): Promise<void> {
  const t = scene.txt(320, 180, text, { face: 'type', size: 12, color: PAL.paperShadow, align: 'center', wrap: 500 }).setOrigin(0.5).setAlpha(0).setDepth(9000);
  await new Promise<void>((resolve) => scene.tweens.add({ targets: t, alpha: 1, duration: 1000, hold: ms, yoyo: true, onComplete: () => resolve() }));
  t.destroy();
}

export class InfiltrationScene extends BaseScene {
  constructor() {
    super('Infiltration');
  }

  async create(): Promise<void> {
    this.setupScene();
    const g = sim();
    g.state.phase = 'resolution';
    g.beginDay();
    const res: Resolution = resolveRoutes(g);
    this.registry.set('resolution', res);
    this.cameras.main.setBackgroundColor('#000000');
    services.audio.stopAll(800);
    await card(this, 'Monday, 6 April 388. Four bells.');
    const bg = res.how === 'paper' ? 'bg.gate_nine' : res.how === 'cart' ? 'bg.cart_yard' : 'bg.rise_road_dawn';
    this.add.image(0, 0, bg).setOrigin(0, 0);
    services.audio.ambience(res.how === 'cart' ? 'ambience.street' : 'ambience.garden', { fadeMs: 2000 });
    if (res.how === 'cart') services.audio.sfx('sfx.cart', { volume: 0.6 });
    this.fadeIn(1500);
    await new Promise((r) => this.time.delayedCall(1600, r));
    if (res.notes.length) {
      const notes = this.txt(320, 24, res.notes.join('\n'), { face: 'ui', size: 8, color: PAL.paperLight, align: 'center', wrap: 520 }).setOrigin(0.5, 0);
      notes.setShadow(1, 1, '#000000', 0, false, true);
      await playDialogue(this, 'end.notes');
      notes.destroy();
    }
    if (res.how === 'cart') {
      await playDialogue(this, 'end.way.cart');
      this.children.removeAll(true);
      this.add.image(0, 0, 'bg.gate_nine').setOrigin(0, 0);
      services.audio.sfx('sfx.gate', { volume: 0.7 });
    } else {
      await playDialogue(this, `end.way.${res.how}`);
      if (res.how !== 'paper') {
        this.children.removeAll(true);
        this.add.image(0, 0, 'bg.gate_nine').setOrigin(0, 0);
      }
      services.audio.sfx('sfx.gate', { volume: 0.7 });
    }
    await new Promise((r) => this.time.delayedCall(1800, r));
    g.state.phase = 'reunion';
    services.saves.save(g.state, 'auto', 'The morning');
    this.goto('Reunion', undefined, 2500, 0xffffff);
  }
}

export class ReunionScene extends BaseScene {
  constructor() {
    super('Reunion');
  }

  async create(): Promise<void> {
    this.setupScene();
    const g = sim();
    g.state.phase = 'reunion';
    const res = (this.registry.get('resolution') as Resolution | undefined) ?? resolveRoutes(g);
    this.add.image(0, 0, 'bg.seed_room').setOrigin(0, 0);
    services.audio.stopAll(500);
    services.audio.music('music.reunion', { fadeMs: 4000, loop: false });
    services.audio.ambience('ambience.garden', { fadeMs: 4000 });
    this.cameras.main.fadeIn(3500, 255, 255, 255);
    await new Promise((r) => this.time.delayedCall(3800, r));
    await playDialogue(this, 'end.reunion');
    // Public, second.
    this.cameras.main.fadeOut(1800, 255, 255, 255);
    await new Promise((r) => this.time.delayedCall(1900, r));
    this.children.removeAll(true);
    this.add.image(0, 0, 'bg.orchard_square').setOrigin(0, 0);
    if (res.exposure !== 'none') addLanterns(this, { x: 40, y: 220, w: 560, h: 120 }, 30);
    this.cameras.main.fadeIn(2200, 255, 255, 255);
    await new Promise((r) => this.time.delayedCall(2400, r));
    await playDialogue(this, res.exposure !== 'none' ? 'end.public.exposed' : 'end.public.quiet');
    this.cameras.main.fadeOut(2500, 0, 0, 0);
    await new Promise((r) => this.time.delayedCall(2600, r));
    this.children.removeAll(true);
    this.cameras.main.resetFX();
    await card(this, 'A year later.', 2000);
    g.beginEpilogue();
    services.saves.save(g.state, 'auto', 'A year later');
    this.scene.start('Home', {});
  }
}

export class EpilogueScene extends BaseScene {
  constructor() {
    super('Epilogue');
  }

  async create(): Promise<void> {
    this.setupScene();
    const g = sim();
    g.state.phase = 'epilogue';
    this.add.image(0, 0, 'bg.epilogue_wall').setOrigin(0, 0);
    services.audio.stopAll(800);
    services.audio.ambience('ambience.garden', { fadeMs: 2000 });
    services.audio.music('music.garden_motif', { fadeMs: 3000 });
    this.fadeIn(2000);
    await new Promise((r) => this.time.delayedCall(2200, r));
    await playDialogue(this, 'epi.wall', { position: 'top' });
    // The headstone, amended.
    this.children.removeAll(true);
    this.add.image(0, 0, 'bg.cemetery').setOrigin(0, 0).setTint(0xd8e4d0);
    this.add.image(HEADSTONE.x, HEADSTONE.y, 'img.headstone').setOrigin(0, 0);
    const lines = headstoneLines().map((l) => (l.text === 'GONE UP' ? { ...l, text: 'RETURNED', bold: true, italic: false, size: 9 } : l));
    engrave(this, lines, { x: HEADSTONE.x + HEADSTONE.w / 2, y: HEADSTONE.y + (lines.length > 7 ? 46 : 54), maxWidth: 168, letterSpacing: 0.5, dark: 0x343634, light: 0xd4d6d0 });
    this.fadeIn(1500);
    await new Promise((r) => this.time.delayedCall(5000, r));
    // The new map.
    this.children.removeAll(true);
    this.add.image(0, 0, 'bg.map_table').setOrigin(0, 0);
    const rev13 = services.content.maps.find((m) => m.id === 'rev13');
    if (rev13) drawMap(this, rev13, 60, 26, 1, {});
    this.fadeIn(1500);
    await new Promise((r) => this.time.delayedCall(5500, r));
    this.goto('Credits', undefined, 2000);
  }
}

const CREDITS = [
  'THE LEDGER OF OSTREL',
  '',
  'A game about paper.',
  '',
  'Design, writing and code',
  'made with Claude Code',
  '',
  'Fonts (SIL Open Font License / Apache 2.0)',
  'Pixelify Sans · Silkscreen · VT323 · Special Elite',
  'Caveat · Cinzel · IM Fell English · Atkinson Hyperlegible',
  '',
  'Art and sound',
  'generated placeholders, waiting for an artist',
  '',
  'Built with Phaser, TypeScript and Vite',
  '',
  'For everyone who has kept a lamp lit',
  'for someone the paper said was gone.',
];

export class CreditsScene extends BaseScene {
  constructor() {
    super('Credits');
  }

  create(data: { fromTitle?: boolean } = {}): void {
    this.setupScene();
    this.cameras.main.setBackgroundColor('#000000');
    this.add.image(0, 0, 'bg.title').setOrigin(0, 0).setAlpha(0.35);
    addRain(this, { count: 40, alpha: 0.2 });
    services.audio.stop('ambience', 2000);
    services.audio.music('music.credits', { fadeMs: 2000, loop: false });
    const g = services.session;
    const lines = [...CREDITS];
    if (g && !data.fromTitle) {
      const f = g.state.family;
      lines.splice(2, 0, '', `${f.protagonist} ${f.surname} · ${f.spouse} ${f.surname} · ${f.children.map((c) => c.given).join(' · ')}`, 'returned');
    }
    const text = this.txt(320, 380, lines.join('\n'), { face: 'stone', size: 10, color: PAL.paperLight, align: 'center', lineSpacing: 6, fixedFace: true }).setOrigin(0.5, 0);
    this.tweens.add({
      targets: text,
      y: -text.height - 20,
      duration: services.settings.reducedMotion ? 30000 : 42000,
      onComplete: () => this.finish(),
    });
    this.input.on('pointerup', () => this.finish());
    this.input.keyboard?.on('keydown-ESC', () => this.finish());
    this.fadeIn(1500);
    if (g && !data.fromTitle) {
      g.state.phase = 'credits';
      services.saves.save(g.state, 'auto', 'The end');
    }
  }

  private done = false;
  private finish(): void {
    if (this.done) return;
    this.done = true;
    services.audio.stopAll(1500);
    this.goto('Title', undefined, 1500);
  }
}

