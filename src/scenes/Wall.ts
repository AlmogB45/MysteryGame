/**
 * Remembrance night at the Memorial Wall: lanterns on the canal, the choir, ribbons, the panels.
 * One panel carries the family's names; at another the Deputy Registrar stands with his hat off
 * (both vary per save: src/sim/world/worldvars.ts).
 */
import Phaser from 'phaser';
import { RoomScene } from './RoomScene';
import { services } from '../app/services';
import { worldVars } from '../sim/world/worldvars';
import { PAL } from '../ui/palette';
import { addLanterns } from '../ui/fx';
import { engrave, type EngraveLine } from '../ui/engrave';

const STRETCHES = [
  { first: 5, label: 'Panels 5–12' },
  { first: 19, label: 'Panels 19–26' },
];

export class WallScene extends RoomScene {
  private stretch = 0;
  private layer!: Phaser.GameObjects.Container;

  constructor() {
    super('Wall');
  }

  create(): void {
    this.setupRoom();
    this.sim.state.phase = 'evening';
    this.stretch = 0;
    this.add.image(0, 0, 'bg.wall_night').setOrigin(0, 0);
    addLanterns(this, { x: 0, y: 272, w: 640, h: 84 }, 36);
    this.layer = this.add.container(0, 0);
    this.setupRoomUI();
    const walk = this.button(14, 312, 'Walk along ›', () => {
      this.stretch = (this.stretch + 1) % STRETCHES.length;
      services.audio.sfx('sfx.footsteps', { volume: 0.5 });
      this.build();
    }, { w: 84, h: 16, size: 8, bg: PAL.sootDark, bgHover: PAL.soot, border: PAL.paperDark, textColor: PAL.paperLight });
    walk.container.setDepth(950);
    const home = this.button(548, 312, 'Go home ›', () => {
      if (this.dialogue) return;
      this.sim.setFlag('wallVisited');
      // The night's one clue (where Oske grieves) is not left to chance: walking home along the towpath
      // he passes the old man at his panel, if he hadn't stopped there already.
      if (!this.sim.state.flags.sawOskeAtWall) this.runDialogue('wall.oske.leaving', () => this.goto('Evening', undefined, 1000));
      else this.goto('Evening', undefined, 1000);
    }, { w: 80, h: 16, size: 8, bg: PAL.sootDark, bgHover: PAL.soot, border: PAL.paperDark, textColor: PAL.paperLight });
    home.container.setDepth(950);
    services.audio.ambience('ambience.canal_night', { fadeMs: 1500 });
    services.audio.music('music.garden_broken', { fadeMs: 2000, loop: false });
    this.build();
    this.fadeIn(1500);
    this.setCaption('The Memorial Wall, Remembrance night. Six thousand nine hundred and twelve names, and a light on the water for every one.');
  }

  private build(): void {
    this.layer.removeAll(true);
    this.clearHotspots();
    const st = STRETCHES[this.stretch]!;
    for (let p = 0; p < 8; p++) {
      const num = st.first + p;
      const x = 6 + p * 80;
      this.layer.add(this.txt(x + 37, 128, `PANEL ${num}`, { face: 'label', size: 4.5, color: PAL.stoneLight, align: 'center' }).setOrigin(0.5, 0));
      this.hotspot(x, 126, 74, 108, `Panel ${num}`, () => this.showPanel(num));
    }
    // The choir, by the towpath.
    const g = this.add.graphics();
    for (let i = 0; i < 7; i++) {
      const cx = 250 + i * 18;
      g.fillStyle(PAL.night, 0.95).fillCircle(cx, 228, 4).fillRect(cx - 5, 232, 10, 22);
    }
    this.layer.add(g);
    this.hotspot(240, 220, 130, 40, "The Widowers' Choir", () => this.choir());
    if (this.stretch === 0) {
      // Oske, hat in hand, at his panel.
      const o = this.add.graphics();
      const ox = 6 + (worldVars(this.sim.state.seed).oskePanel - st.first) * 80 + 37;
      o.fillStyle(0x1a1c24, 1).fillCircle(ox, 220, 5).fillRect(ox - 6, 225, 12, 28).fillRect(ox - 5, 253, 4, 12).fillRect(ox + 1, 253, 4, 12);
      o.fillStyle(0x1a1c24, 1).fillRect(ox + 6, 236, 8, 3);
      this.layer.add(o);
      this.hotspot(ox - 10, 210, 26, 58, 'A man with his hat in his hand', () => this.runDialogue('wall.oske'));
    }
    if (this.sim.state.flags.boughtLantern && !this.sim.state.flags.floatedLantern) {
      this.hotspot(300, 268, 80, 40, 'Float your lantern', () => {
        this.sim.setFlag('floatedLantern');
        const l = this.add.image(320, 290, 'fx.lantern').setScale(1.4).setBlendMode(Phaser.BlendModes.ADD);
        this.tweens.add({ targets: l, x: 700, duration: 30000 });
        this.runDialogue('wall.lantern');
      });
    }
  }

  private showPanel(num: number): void {
    const sim = this.sim;
    const f = sim.state.family;
    const m = this.modalPanel(150, 60, 340, 240, PAL.sootDark);
    m.container.add(this.add.image(170, 80, 'img.wall_panel').setOrigin(0, 0));
    let lines: EngraveLine[];
    const wv = worldVars(sim.state.seed);
    if (num === wv.familyPanel) {
      lines = [
        { text: `PANEL ${num}`, size: 8, gap: 6 },
        { text: 'GABRIEL WEIR', size: 9 },
        { text: 'HETTY COLEMAN · ANNIS COLEMAN', size: 9 },
        { text: `${f.spouse} ${f.surname}`.toUpperCase(), size: 11, bold: true },
        ...f.children.map((c) => ({ text: `${c.given} ${f.surname}`.toUpperCase(), size: 11, bold: true })),
        { text: 'DOT LOCKETT · SIGNE TALLIS', size: 9 },
      ];
      sim.learn(['clue.family-on-wall']);
    } else if (num === wv.oskePanel) {
      const r = wv.oskeRow;
      lines = [
        { text: `PANEL ${num}`, size: 8, gap: 6 },
        { text: `ROW ${r - 2} · ROWAN CANNING`, size: 9 },
        { text: `ROW ${r - 1} · MARIT OSKE`, size: 9 },
        { text: `ROW ${r} · LIESL OSKE`, size: 11, bold: true },
        { text: `ROW ${r + 1} · NELL FISK`, size: 9 },
        { text: `ROW ${r + 2} · BEL HARROWGATE`, size: 9 },
      ];
      sim.learn(['person.liesl', 'person.nell', 'person.bel', 'clue.oske-liesl']);
    } else {
      lines = [{ text: `PANEL ${num}`, size: 6, gap: 6 }, { text: 'Names, and names, and names.', size: 7, italic: true }];
    }
    const e = engrave(this, lines, { x: 320, y: 100, maxWidth: 270, dark: 0x242624, light: 0xe0e2dc });
    m.container.add(e.container);
    if (num === wv.familyPanel && !sim.state.flags.sawFamilyPanel) {
      sim.setFlag('sawFamilyPanel');
      this.time.delayedCall(1200, () => {
        m.close();
        this.runDialogue('wall.family');
      });
    }
  }

  private choir(): void {
    this.sim.applyEffects({ collect: ['song:lantern-carol'], learn: ['place.memorial-wall'] });
    services.audio.music('music.garden_motif', { fadeMs: 2000 });
    this.runDialogue('wall.choir');
  }
}
