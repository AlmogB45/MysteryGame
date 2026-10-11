/**
 * Player settings (persisted separately from saves). Pure data + persistence; no Phaser.
 */
export type TimerMode = 'normal' | 'relaxed' | 'off';

export interface KeyBindings {
  crossRef: string;
  rulebook: string;
  terminal: string;
  stampApprove: string;
  stampAmend: string;
  stampReject: string;
  stampRefer: string;
  stampSeal: string;
  magnifier: string;
  uv: string;
  note: string;
  pause: string;
  confirm: string;
  cancel: string;
  next: string;
  question: string;
  fold: string;
  tidy: string;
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
  /** Coach lessons already shown (shared by every save on this machine). */
  tutorialsSeen: string[];
}

export const DEFAULT_KEYS: KeyBindings = {
  crossRef: 'TAB',
  rulebook: 'B',
  terminal: 'T',
  stampApprove: 'ONE',
  stampAmend: 'TWO',
  stampReject: 'THREE',
  stampRefer: 'FOUR',
  stampSeal: 'FIVE',
  magnifier: 'M',
  uv: 'U',
  note: 'N',
  pause: 'ESC',
  confirm: 'ENTER',
  cancel: 'BACKSPACE',
  next: 'SPACE',
  question: 'Q',
  fold: 'F',
  tidy: 'G',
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
  };
}

const KEY = 'ledger.settings';

export function loadSettings(): Settings {
  const base = defaultSettings();
  try {
    const raw = globalThis.localStorage?.getItem(KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<Settings>;
    return {
      ...base,
      ...parsed,
      volume: { ...base.volume, ...(parsed.volume ?? {}) },
      keys: { ...base.keys, ...(parsed.keys ?? {}) },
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
