/**
 * Portrait compositing layout, shared by the placeholder generator and the runtime compositor.
 * `portrait.parts` is a spritesheet of 64×80 frames; layers are drawn in LAYER order.
 */
export const PORTRAIT_W = 64;
/** Skin tones by `head` variant (the generator paints the head frames with these; the walker matches them). */
export const PORTRAIT_SKIN = [0xf0d0b0, 0xe0b890, 0xc89870, 0xa87850, 0x885838, 0x684028];
export const PORTRAIT_H = 80;

export const PORTRAIT_LAYERS = ['clothes', 'head', 'eyes', 'mouth', 'hair', 'extra'] as const;
export type PortraitLayer = (typeof PORTRAIT_LAYERS)[number];

/** Number of variants per layer, laid out consecutively in the sheet in this order. */
export const PORTRAIT_COUNTS: Record<PortraitLayer, number> = {
  clothes: 12,
  head: 6,
  eyes: 6,
  mouth: 6,
  hair: 16,
  extra: 10,
};

export function portraitFrame(layer: PortraitLayer, variant: number): number {
  let base = 0;
  for (const l of PORTRAIT_LAYERS) {
    if (l === layer) return base + (((variant % PORTRAIT_COUNTS[l]) + PORTRAIT_COUNTS[l]) % PORTRAIT_COUNTS[l]);
    base += PORTRAIT_COUNTS[l];
  }
  return 0;
}

export const PORTRAIT_TOTAL_FRAMES = PORTRAIT_LAYERS.reduce((s, l) => s + PORTRAIT_COUNTS[l], 0);
export const PORTRAIT_SHEET_COLS = 12;

/** Hair variants 0-7 suit any; 8-11 long (often women); 12-15 bald/receding/grey (older). */
export const HAIR_HINTS = { short: [0, 1, 2, 3, 4, 5, 6, 7], long: [8, 9, 10, 11], old: [12, 13, 14, 15] };
/** Extras: 0 none, 1 cap, 2 glasses, 3 scarf, 4 beard, 5 moustache, 6 headscarf, 7 hat, 8 spectacles+beard, 9 bandage */
export const EXTRA_NONE = 0;

export interface PortraitSpec {
  clothes: number;
  head: number;
  eyes: number;
  mouth: number;
  hair: number;
  extra: number;
}
