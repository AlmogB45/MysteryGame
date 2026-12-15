/**
 * Player settings (persisted separately from saves). Pure data + persistence; no Phaser.
 */
export type TimerMode = 'normal' | 'relaxed' | 'off';

export interface KeyBindings {
  /** The red thread (one gesture for every comparison). */
  thread: string;
  rulebook: string;
  terminal: string;
  stampRecord: string;
  stampContest: string;
  stampHeron: string;
  pen: string;
  lamp: string;
  /** Round 17: the loupe (microprint) and the reagent (ink). */
  loupe: string;
  reagent: string;
  /** Round 17: the window's steel shutter, and the bell to the porter's lodge. */
  shutter: string;
  alarm: string;
  notebook: string;
  /** Send the request to Oske's tray. */
  tray: string;
  question: string;
  tidy: string;
  /** Move keyboard focus between papers, and fold the focused one by its corner. */
  focusPrev: string;
  focusNext: string;
  corner: string;
  pause: string;
  confirm: string;
  cancel: string;
  next: string;
}

export interface Settings {
  volume: { master: number; music: number; ambience: number; sfx: number; ui: number; radio: number };
  textScale: 1 | 1.15 | 1.3;
  highContrast: boolean;
  readableFont: boolean;
  timer: TimerMode;
  reducedMotion: boolean;
  colorblindPatterns: boolean;
  fullscreen: boolean;
  keys: KeyBindings;
  /** Show coach marks the first time each part of the game comes up. */
  tutorials: boolean;
  /** Gentle: when a thread is started, papers worth comparing glow faintly. */
  deduction: 'standard' | 'gentle';
  /** Coach lessons already shown (shared by every save on this machine). */
  tutorialsSeen: string[];
  /** Developer mode (docs/DEVMODE.md): the DEV badge and its jump / test panel, in any build. */
  devMode: boolean;
}

/** How a stored key name reads to a player: digits as digits ("ONE" → "1"). */
export function shownKey(name: string): string {
  const digits = ['ZERO', 'ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN', 'EIGHT', 'NINE'];
  const i = digits.indexOf(name);
  return i >= 0 ? String(i) : name;
}

export const DEFAULT_KEYS: KeyBindings = {
  thread: 'TAB',
  rulebook: 'B',
  terminal: 'T',
  stampRecord: 'ONE',
  stampContest: 'TWO',
  stampHeron: 'THREE',
  pen: 'P',
  lamp: 'L',
  loupe: 'M',
  reagent: 'R',
  shutter: 'S',
  alarm: 'A',
  notebook: 'N',
  tray: 'O',
  question: 'Q',
  tidy: 'G',
  focusPrev: 'OPEN_BRACKET',
  focusNext: 'CLOSED_BRACKET',
  corner: 'C',
  pause: 'ESC',
  confirm: 'ENTER',
  cancel: 'BACKSPACE',
  next: 'SPACE',
};

export function defaultSettings(): Settings {
  return {
    volume: { master: 0.8, music: 0.7, ambience: 0.6, sfx: 0.8, ui: 0.6, radio: 0.6 },
    textScale: 1,
    highContrast: false,
    readableFont: false,
    timer: 'normal',
    reducedMotion: false,
    colorblindPatterns: false,
    fullscreen: false,
    keys: { ...DEFAULT_KEYS },
    tutorials: true,
    tutorialsSeen: [],
    deduction: 'standard',
    devMode: false,
  };
}

const KEY = 'ledger.settings';

/** Stored settings over the defaults; `device` adjusts a default for this screen (a phone reads larger). */
export function loadSettings(device: Partial<Settings> = {}): Settings {
  const base = { ...defaultSettings(), ...device };
  try {
    const raw = globalThis.localStorage?.getItem(KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<Settings>;
    return {
      ...base,
      ...parsed,
      volume: { ...base.volume, ...(parsed.volume ?? {}) },
      keys: { ...base.keys, ...Object.fromEntries(Object.entries(parsed.keys ?? {}).filter(([k]) => k in base.keys)) },
    };
  } catch {
    return base;
  }
}

export function saveSettings(s: Settings): void {
  try {
    globalThis.localStorage?.setItem(KEY, JSON.stringify(s));
  } catch {
    /* storage unavailable */
  }
}
