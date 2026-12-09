/**
 * A petitioner seen side-on through the booth glass: drawn from the same portrait spec as the face they
 * turn to show (skin, hair style and colour, coat, hat), so the person who walks up is the person at the
 * window. Facing left; the container's origin is the middle of a 64×80 portrait box, so it can turn about
 * its centre (scaleX) and hand over to the front portrait.
 */
import Phaser from 'phaser';
import { PORTRAIT_SKIN, PORTRAIT_W, type PortraitSpec } from './portraitLayout';
import { mix } from './palette';

/** `sampled`: the colours were read off a drawn portrait, so they are used as they are (not as a multiply tint). */
export type WalkerSpec = PortraitSpec & { hairTint?: number; clothesTint?: number; skinTone?: number; sampled?: boolean };

export interface Walker {
  container: Phaser.GameObjects.Container;
  /** Swing the arm and bob for a walk phase (radians); 0 stands still. */
  pose(phase: number): void;
}

const DEFAULT_HAIR = 0x5a4a3a;
const DEFAULT_COAT = 0x5a5e66;

export function makeWalker(scene: Phaser.Scene, spec: WalkerSpec | null, x: number, y: number): Walker {
  const c = scene.add.container(x, y);
  const s: WalkerSpec = spec ?? { clothes: 0, head: 1, eyes: 0, mouth: 0, hair: 2, extra: 0 };
  const skin = s.skinTone ?? PORTRAIT_SKIN[((s.head % PORTRAIT_SKIN.length) + PORTRAIT_SKIN.length) % PORTRAIT_SKIN.length] as number;
  const shade = mix(skin, 0x000000, 0.22);
  const hair = s.hairTint ?? DEFAULT_HAIR;
  const hairDark = mix(hair, 0x000000, 0.3);
  // The front portrait's clothes are grey frames multiplied by the tint: match their depth.
  const coat = s.sampled && s.clothesTint !== undefined ? s.clothesTint : mix(s.clothesTint ?? DEFAULT_COAT, 0x000000, 0.28);
  const coatDark = mix(coat, 0x000000, 0.35);
  const coatLight = mix(coat, 0xffffff, 0.15);
  const ox = -PORTRAIT_W / 2;
  const P = (px: number) => ox + px;

  // the far arm, behind the body (swings opposite)
  const farArm = scene.add.graphics();
  farArm.fillStyle(coatDark, 1).fillRoundedRect(-3, 0, 7, 22, 3);
  farArm.setPosition(P(34), 60);
  c.add(farArm);

  const g = scene.add.graphics();
  // torso in profile: chest forward (left), back straight, the coat's hem below the glass line
  g.fillStyle(coat, 1).fillPoints(
    [
      new Phaser.Math.Vector2(P(25), 57),
      new Phaser.Math.Vector2(P(40), 56),
      new Phaser.Math.Vector2(P(44), 64),
      new Phaser.Math.Vector2(P(46), 84),
      new Phaser.Math.Vector2(P(19), 84),
      new Phaser.Math.Vector2(P(20), 66),
    ],
    true,
  );
  g.fillStyle(coatLight, 1).fillRect(P(20), 66, 1, 18); // the lit front edge
  g.fillStyle(coatDark, 1).fillRect(P(44), 64, 2, 20);
  // collar: a shirt or blouse at the throat, a lapel line
  const collar = s.clothes % 6 === 0 || s.clothes % 6 === 5 ? 0xf0ece0 : coatDark;
  g.fillStyle(collar, 1).fillTriangle(P(25), 57, P(31), 57, P(27), 63);
  g.lineStyle(1, coatDark, 1).lineBetween(P(27), 60, P(23), 74);
  // neck
  g.fillStyle(shade, 1).fillRect(P(28), 47, 8, 11);
  // head: the face toward the left
  g.fillStyle(skin, 1).fillEllipse(P(32), 34, 22, 33);
  // nose, chin and the line of the jaw
  g.fillStyle(skin, 1).fillTriangle(P(22), 29, P(17), 38, P(22), 40);
  g.fillStyle(skin, 1).fillEllipse(P(25), 46, 9, 7);
  g.fillStyle(shade, 1).fillRect(P(19), 38, 3, 1);
  g.lineStyle(1, shade, 1).lineBetween(P(26), 50, P(34), 48);
  // eye, brow, mouth
  g.fillStyle(0x2a2420, 1).fillRect(P(23), 30, 2, 2);
  g.fillStyle(0x4a3a30, 1).fillRect(P(22), 27, 4, 1);
  g.fillStyle(0x7a4038, 1).fillRect(P(21), 43, 3, 1);
  // ear
  g.fillStyle(shade, 1).fillEllipse(P(35), 35, 5, 7);

  // hair, by style
  const h = s.hair;
  g.fillStyle(hair, 1);
  if (h < 8) {
    g.fillEllipse(P(33), 23, 24, 16);
    g.fillRect(P(36), 22, 8, 16 - (h % 4) * 2);
    if (h % 2) g.fillRect(P(22), 20, 8, 4); // fringe
  } else if (h < 12) {
    g.fillEllipse(P(33), 23, 26, 18);
    g.fillRect(P(36), 22, 9, 34 + (h % 2) * 8); // falling behind the shoulder
    if (h === 10) g.fillCircle(P(44), 17, 5); // bun
    g.fillStyle(hairDark, 1).fillRect(P(41), 30, 1, 20);
  } else if (h === 12) {
    g.fillRect(P(37), 28, 6, 10); // bald, with the sides
  } else if (h === 13) {
    g.fillEllipse(P(36), 25, 16, 12);
    g.fillRect(P(37), 24, 6, 14);
  } else if (h === 14) {
    g.fillEllipse(P(33), 23, 26, 16);
    g.fillCircle(P(43), 16, 6); // grey bun
    g.fillRect(P(37), 22, 7, 14);
  } else {
    g.fillEllipse(P(33), 23, 24, 15);
    g.fillRect(P(36), 22, 8, 14);
  }
  g.fillStyle(hairDark, 1).fillRect(P(33), 26, 1, 8); // the hairline over the ear

  // extras
  switch (s.extra) {
    case 1: // flat cap, peak forward
      g.fillStyle(0x5a5048, 1).fillEllipse(P(33), 19, 26, 10).fillRect(P(17), 20, 10, 3);
      break;
    case 7: // hat with a band
      g.fillStyle(0x3a3430, 1).fillRect(P(15), 18, 34, 3).fillRect(P(22), 7, 22, 12);
      g.fillStyle(0x9a3b32, 1).fillRect(P(22), 15, 22, 2);
      break;
    case 6: // headscarf, tied under the chin
      g.fillStyle(0x8a5a4a, 1).fillEllipse(P(34), 26, 28, 28).fillTriangle(P(26), 46, P(38), 46, P(34), 56);
      break;
    case 2:
    case 8: // spectacles
      g.lineStyle(1, s.extra === 8 ? 0x8a7a40 : 0x3a3a3a, 1).strokeCircle(P(23), 31, 3).lineBetween(P(26), 31, P(34), 32);
      if (s.extra === 8) g.fillStyle(0xd0d0d0, 1).fillEllipse(P(26), 47, 12, 10);
      break;
    case 3: // scarf
      g.fillStyle(0x9a3b32, 1).fillRect(P(26), 51, 12, 7).fillRect(P(36), 56, 5, 12);
      break;
    case 4: // beard
      g.fillStyle(0x5a4a3a, 1).fillEllipse(P(26), 46, 14, 11);
      break;
    case 5: // moustache
      g.fillStyle(0x4a3a2a, 1).fillRect(P(19), 41, 6, 2);
      break;
    case 9: // bandage
      g.fillStyle(0xf0f0e8, 1).fillRect(P(21), 22, 24, 4);
      break;
    default:
      break;
  }
  c.add(g);

  // the near arm, in front (pivots at the shoulder)
  const arm = scene.add.graphics();
  arm.fillStyle(coat, 1).fillRoundedRect(-4, 0, 8, 24, 3);
  arm.fillStyle(coatLight, 1).fillRect(-4, 2, 1, 20);
  arm.fillStyle(skin, 1).fillCircle(0, 25, 3);
  arm.setPosition(P(32), 60);
  c.add(arm);

  c.setSize(PORTRAIT_W, 80);
  return {
    container: c,
    pose(phase: number) {
      arm.setRotation(Math.sin(phase) * 0.35);
      farArm.setRotation(-Math.sin(phase) * 0.3);
      g.setY(-Math.abs(Math.sin(phase)) * 1.5);
      arm.setY(60 - Math.abs(Math.sin(phase)) * 1.5);
    },
  };
}
