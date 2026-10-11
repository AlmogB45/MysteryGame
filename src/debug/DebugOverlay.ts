/**
 * Dev-only overlay. F1: info panel (scene, day, meters, seed, fps). F2: scene/day jumper.
 * F3: reveal truths on the current case (handled by Desk via registry flag). F4: meter editor.
 */
import Phaser from 'phaser';
import { BaseScene } from '../scenes/BaseScene';
import { services } from '../app/services';
import { PAL } from '../ui/palette';
import type { MeterName } from '../sim/state';

export const JUMP_SCENES = [
  'Title',
  'FamilyPortrait',
  'Cemetery',
  'Home',
  'Commute',
  'Desk',
  'Evening',
  'Pinboard',
  'Archive',
  'Infiltration',
  'Reunion',
  'Epilogue',
  'Credits',
];

export class DebugOverlay extends BaseScene {
  private info!: Phaser.GameObjects.Text;
  private infoVisible = false;
  private jumper: Phaser.GameObjects.Container | null = null;

  constructor() {
    super({ key: 'Debug', active: false });
  }

  create(): void {
    this.setupScene();
    this.scene.bringToTop();
    this.info = this.txt(4, 4, '', { face: 'terminal', size: 9, color: PAL.terminalGreen });
    this.info.setBackgroundColor('#000000aa').setPadding(3, 2, 3, 2).setVisible(false).setDepth(9999);
    const kb = this.input.keyboard;
    kb?.on('keydown-F1', (e: KeyboardEvent) => {
      e.preventDefault();
      this.infoVisible = !this.infoVisible;
      this.info.setVisible(this.infoVisible);
    });
    kb?.on('keydown-F2', (e: KeyboardEvent) => {
      e.preventDefault();
      this.toggleJumper();
    });
    kb?.on('keydown-F3', (e: KeyboardEvent) => {
      e.preventDefault();
      this.registry.set('revealTruth', !this.registry.get('revealTruth'));
    });
    kb?.on('keydown-F4', (e: KeyboardEvent) => {
      e.preventDefault();
      this.cycleMeters();
    });
  }

  override update(): void {
    this.scene.bringToTop();
    if (!this.infoVisible) return;
    const active = this.scene.manager.getScenes(true).map((s) => s.scene.key).filter((k) => k !== 'Debug');
    const s = services.session;
    const lines = [
      `scenes: ${active.join(', ')}`,
      `fps: ${this.game.loop.actualFps.toFixed(0)}`,
    ];
    if (s) {
      const m = s.state.meters;
      lines.push(
        `seed ${s.state.seed} · day ${s.state.day} · act ${s.act} · ${s.state.phase}`,
        `standing ${m.standing} scrutiny ${m.scrutiny} money ${m.money} fatigue ${m.fatigue} health ${m.health}`,
        `flags ${Object.keys(s.state.flags).length} · knowledge ${s.state.knowledge.length} · notebook ${s.state.notebook.length}`,
        `F2 jump · F3 truth ${this.registry.get('revealTruth') ? 'ON' : 'off'} · F4 meters`,
      );
    } else lines.push('no session · F2 jump');
    this.info.setText(lines.join('\n'));
  }

  private cycleMeters(): void {
    const s = services.session;
    if (!s) return;
    const order: MeterName[] = ['scrutiny', 'fatigue', 'standing'];
    const presets = [0, 30, 50, 70, 90];
    const idx = (Number(this.registry.get('meterCycle') ?? 0) + 1) % (order.length * presets.length);
    this.registry.set('meterCycle', idx);
    const meter = order[Math.floor(idx / presets.length)] as MeterName;
    s.state.meters[meter] = presets[idx % presets.length] as number;
  }

  private toggleJumper(): void {
    if (this.jumper) {
      this.jumper.destroy();
      this.jumper = null;
      return;
    }
    const c = this.add.container(470, 20).setDepth(9999);
    const bg = this.add.rectangle(0, 0, 160, 20 + JUMP_SCENES.length * 14 + 40, 0x000000, 0.85).setOrigin(0, 0);
    c.add(bg);
    const label = this.txt(6, 4, 'JUMP (debug game)', { face: 'terminal', size: 9, color: PAL.terminalGreen });
    c.add(label);
    JUMP_SCENES.forEach((key, i) => {
      const t = this.txt(8, 18 + i * 14, key, { face: 'terminal', size: 10, color: PAL.paperLight });
      t.setInteractive({ useHandCursor: true }).on('pointerup', () => {
        this.registry.set('devJump', { scene: key, seed: services.session?.state.seed ?? null, day: services.session?.state.day ?? 1 });
        this.stopGameScenes();
        this.scene.launch('DevJump');
        this.toggleJumper();
      });
      c.add(t);
    });
    const dayY = 22 + JUMP_SCENES.length * 14;
    const dayLabel = this.txt(8, dayY, 'day −  +', { face: 'terminal', size: 10, color: PAL.lamp });
    dayLabel.setInteractive({ useHandCursor: true }).on('pointerup', (p: Phaser.Input.Pointer) => {
      const s = services.session;
      if (!s) return;
      const local = p.worldX - c.x;
      s.state.day = Math.max(1, Math.min(37, s.state.day + (local < 50 ? -1 : 1)));
    });
    c.add(dayLabel);
    this.jumper = c;
  }

  private stopGameScenes(): void {
    for (const s of this.scene.manager.getScenes(true)) {
      if (s.scene.key !== 'Debug') this.scene.stop(s.scene.key);
    }
  }
}
