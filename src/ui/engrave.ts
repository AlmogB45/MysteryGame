/**
 * Carved-stone lettering: each line is drawn as a dark incised stroke with a pale lower-right lip,
 * auto-shrunk to fit its width so long names keep proper kerning (the font's own) without overflow.
 */
import Phaser from 'phaser';
import type { BaseScene } from '../scenes/BaseScene';
import { PAL } from './palette';

export interface EngraveLine {
  text: string;
  size: number;
  bold?: boolean;
  gap?: number; // extra space after the line
  italic?: boolean;
}

export interface EngraveOpts {
  x: number; // centre x
  y: number; // top
  maxWidth: number;
  dark?: number;
  light?: number;
  face?: 'stone' | 'news';
  minSize?: number;
  letterSpacing?: number;
}

/** Returns the container holding the engraving and the total height used. */
export function engrave(scene: BaseScene, lines: EngraveLine[], o: EngraveOpts): { container: Phaser.GameObjects.Container; height: number } {
  const c = scene.add.container(0, 0);
  let y = o.y;
  const dark = o.dark ?? PAL.stoneDark;
  const light = o.light ?? PAL.stoneLight;
  for (const line of lines) {
    let size = line.size;
    const make = (color: number, dx: number, dy: number) =>
      scene.txt(o.x + dx, y + dy, line.text, { face: o.face ?? 'stone', size, color, bold: line.bold, italic: line.italic, align: 'center', fixedFace: true });
    // Fit: shrink until the line fits the face of the stone.
    let probe = make(dark, 0, 0);
    while (probe.width > o.maxWidth && size > (o.minSize ?? 5)) {
      probe.destroy();
      size -= 0.5;
      probe = make(dark, 0, 0);
    }
    if (o.letterSpacing) probe.setLetterSpacing(o.letterSpacing);
    probe.destroy();
    const lip = make(light, 0.5, 0.5);
    const cut = make(dark, 0, 0);
    const shade = make(0x000000, 0, -0.5);
    shade.setAlpha(0.25);
    for (const t of [lip, cut, shade]) {
      t.setOrigin(0.5, 0);
      if (o.letterSpacing) t.setLetterSpacing(o.letterSpacing);
    }
    c.add([lip, shade, cut]);
    y += cut.height + (line.gap ?? 1);
  }
  return { container: c, height: y - o.y };
}
