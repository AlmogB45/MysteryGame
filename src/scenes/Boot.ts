/**
 * Boot: load fonts and every manifest asset (final if swapped in, else placeholder), then go to Title.
 * URL params (dev): ?scene=Desk&seed=X&day=3 jumps straight to a scene with a debug game.
 */
import Phaser from 'phaser';
import { BaseScene } from './BaseScene';
import { services } from '../app/services';
import { assetUrl } from '../assets/manifest';
import { loadFonts } from '../ui/fonts';
import { PAL } from '../ui/palette';

export class BootScene extends BaseScene {
  constructor() {
    super('Boot');
  }

  preload(): void {
    this.setupScene();
    const bar = this.add.graphics();
    const label = this.add.text(320, 196, 'Opening the ledger…', { fontFamily: 'Georgia, serif', fontSize: '10px', color: '#b8a888' }).setOrigin(0.5);
    this.load.on('progress', (p: number) => {
      bar.clear();
      bar.fillStyle(PAL.paperShadow, 1).fillRect(220, 180, 200 * p, 2);
      bar.lineStyle(1, PAL.paperDark, 1).strokeRect(219.5, 178.5, 201, 5);
    });
    this.load.on('loaderror', (file: Phaser.Loader.File) => {
      console.warn(`Asset failed to load: ${file.key} (${file.url})`);
    });
    for (const e of services.manifest.values()) {
      const url = assetUrl(e);
      if (e.kind === 'image') this.load.image(e.key, url);
      else if (e.kind === 'spritesheet')
        this.load.spritesheet(e.key, url, { frameWidth: e.frameWidth ?? 16, frameHeight: e.frameHeight ?? 16 });
      else if (e.kind === 'audio') this.load.audio(e.key, url);
    }
    this.load.once('complete', () => label.destroy());
  }

  async create(): Promise<void> {
    await loadFonts();
    services.audio.init(this.game, services.manifest, services.settings);
    document.getElementById('boot')?.remove();
    const params = new URLSearchParams(window.location.search);
    const jump = params.get('scene');
    if (jump && __DEV_TOOLS__) {
      this.registry.set('devJump', { scene: jump, seed: params.get('seed'), day: Number(params.get('day') ?? '1') });
      this.scene.start('DevJump', {});
      return;
    }
    this.scene.start('Title', {});
  }
}
