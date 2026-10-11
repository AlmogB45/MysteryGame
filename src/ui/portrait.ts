/**
 * Portrait compositor: layers frames from `portrait.parts` with hair/clothes tints, or uses a named
 * character portrait asset (portrait.oske …) when one exists.
 */
import Phaser from 'phaser';
import { PORTRAIT_H, PORTRAIT_LAYERS, PORTRAIT_W, portraitFrame, type PortraitSpec } from './portraitLayout';

export type PortraitData = PortraitSpec & { hairTint?: number; clothesTint?: number };

export function makePortrait(scene: Phaser.Scene, x: number, y: number, spec: PortraitData | null, key?: string, scale = 1): Phaser.GameObjects.Container {
  const c = scene.add.container(x, y);
  if (key && scene.textures.exists(key)) {
    c.add(scene.add.image(0, 0, key).setOrigin(0, 0).setScale(scale));
  } else if (spec) {
    for (const layer of PORTRAIT_LAYERS) {
      const v = spec[layer];
      if (layer === 'extra' && v === 0) continue;
      const img = scene.add.image(0, 0, 'portrait.parts', portraitFrame(layer, v)).setOrigin(0, 0).setScale(scale);
      if (layer === 'hair' && spec.hairTint !== undefined) img.setTint(spec.hairTint);
      if (layer === 'clothes' && spec.clothesTint !== undefined) img.setTint(spec.clothesTint);
      c.add(img);
    }
  }
  c.setSize(PORTRAIT_W * scale, PORTRAIT_H * scale);
  return c;
}
