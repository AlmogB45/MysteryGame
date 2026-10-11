/**
 * Placeholder scene used while a scene is not yet implemented (M0 skeleton).
 * Shows the scene name and its intended background so navigation can be tested end to end.
 */
import { BaseScene } from './BaseScene';
import { PAL } from '../ui/palette';

export function makeStub(key: string, bg: string | null, next: string | null): typeof BaseScene {
  return class extends BaseScene {
    constructor() {
      super(key);
    }
    create(): void {
      this.setupScene();
      if (bg && this.textures.exists(bg)) this.add.image(0, 0, bg).setOrigin(0, 0).setAlpha(0.8);
      this.panel(200, 150, 240, 60, PAL.paperLight, PAL.ink, 0.92);
      this.txt(320, 162, key, { face: 'stone', size: 14, align: 'center' }).setOrigin(0.5, 0);
      this.txt(320, 182, '(not yet built)', { size: 8, color: PAL.inkSoft, align: 'center' }).setOrigin(0.5, 0);
      if (next) this.button(270, 220, `→ ${next}`, () => this.goto(next), { w: 100 });
      this.fadeIn(300);
    }
  } as unknown as typeof BaseScene;
}
