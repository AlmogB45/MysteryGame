/**
 * The game palette. Single source of truth for both runtime UI (Phaser) and the placeholder
 * art generator (tools/gen-assets.ts). Hex numbers (0xRRGGBB).
 */
export const PAL = {
  // Ostrel: sepia, soot, faded ink, tired green
  paper: 0xd8ccb0,
  paperLight: 0xe6dcc4,
  paperShadow: 0xb8a888,
  paperDark: 0x9a8a6c,
  cream: 0xeee4cc,
  ink: 0x2a2e3a,
  inkSoft: 0x4a4e5a,
  inkBlue: 0x3b4a6b,
  inkFaded: 0x6a7288,
  soot: 0x3a3836,
  sootDark: 0x1e1d1c,
  sootLight: 0x5a5754,
  brick: 0x6b4a3a,
  brickDark: 0x4a3328,
  brickLight: 0x84604c,
  wood: 0x5c4130,
  woodDark: 0x3e2b20,
  woodLight: 0x7a5a42,
  green: 0x5e6b52,
  greenDark: 0x3f4a38,
  lamp: 0xd9b46a,
  lampDim: 0xa88850,
  stampRed: 0x9a3b32,
  stampBlue: 0x3b5a8a,
  stampGreen: 0x4a6b44,
  stampBlack: 0x2a2a2a,
  brass: 0xb0904a,
  steel: 0x7a8088,
  steelDark: 0x4a5058,
  // Cemetery / cold
  coldDark: 0x3a4048,
  cold: 0x5a6068,
  coldLight: 0x868c94,
  rain: 0xa8b0b8,
  stone: 0x8a8c88,
  stoneDark: 0x5c5e5a,
  stoneLight: 0xaeb0aa,
  // Sepia portrait (warm)
  sepiaDark: 0x5a4028,
  sepia: 0x9a7a52,
  sepiaLight: 0xd8b888,
  sepiaHighlight: 0xf0dcb0,
  // Upper Ostrel (revelation colours)
  grass: 0x5fa043,
  grassDark: 0x3f7a2f,
  gold: 0xe6b83a,
  quince: 0xd9d26a,
  sky: 0x8cc6e8,
  skyLight: 0xc4e4f4,
  verdigris: 0x2f6b5a,
  blossom: 0xf0c8d0,
  // UI
  black: 0x000000,
  white: 0xffffff,
  night: 0x141826,
  nightBlue: 0x23293d,
  terminalGreen: 0x9ad08a,
  terminalBg: 0x10170f,
  cork: 0x9a7a52,
  corkDark: 0x7a5c3a,
  string: 0xb03a30,
  highlight: 0xe8c860,
  good: 0x5e8a52,
  bad: 0xa84a3a,
  // Colorblind-safe highlight pair (blue/orange) used with patterns
  cbA: 0x3a7fd0,
  cbB: 0xe08a2a,
} as const;

export type PaletteKey = keyof typeof PAL;

export function hex(c: number): string {
  return '#' + c.toString(16).padStart(6, '0');
}

/** Linear blend between two colours. */
export function mix(a: number, b: number, t: number): number {
  const ar = (a >> 16) & 255,
    ag = (a >> 8) & 255,
    ab = a & 255;
  const br = (b >> 16) & 255,
    bg = (b >> 8) & 255,
    bb = b & 255;
  const r = Math.round(ar + (br - ar) * t);
  const g = Math.round(ag + (bg - ag) * t);
  const bl = Math.round(ab + (bb - ab) * t);
  return (r << 16) | (g << 8) | bl;
}
