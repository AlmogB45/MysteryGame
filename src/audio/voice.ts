/**
 * Round 7: people mutter as they speak. Not words — syllables of mumbled speech (voice.<bank>.<n>,
 * synthesised through vowel formants and muffled, as if through the glass), one every few letters while
 * the line types out. Each person has a bank (low, mid, high, child) and a pitch of their own that never
 * changes, so a voice is recognisable from one visit to the next.
 */
import { services } from '../app/services';

export type VoiceBank = 'low' | 'mid' | 'high' | 'child';
export interface Voice {
  bank: VoiceBank;
  /** Playback rate: this person's own pitch (0.85 … 1.15). */
  rate: number;
}

export const SYLLABLES = 8;

/** A stable number in [0, 1) from a string (the same person always sounds the same). */
function hash01(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return ((h >>> 0) % 10000) / 10000;
}

/** A petitioner's voice from who they are: sex and age pick the bank, their id the pitch. */
export function voiceForPerson(id: string, sex: 'm' | 'f' | string, age: number): Voice {
  const r = hash01(id);
  const bank: VoiceBank = age < 15 ? 'child' : sex === 'f' ? (age > 60 && r < 0.5 ? 'mid' : 'high') : age > 55 || r < 0.6 ? 'low' : 'mid';
  return { bank, rate: 0.88 + hash01(`${id}/pitch`) * 0.24 };
}

/** The story's speakers. The narrator and the wireless have none. */
const SPEAKER_VOICES: Record<string, Voice> = {
  oske: { bank: 'low', rate: 0.9 },
  pim: { bank: 'mid', rate: 1.08 },
  brannock: { bank: 'high', rate: 0.86 },
  fisk: { bank: 'low', rate: 0.86 },
  wynn: { bank: 'mid', rate: 1.0 },
  teo: { bank: 'child', rate: 1.0 },
  tale: { bank: 'low', rate: 1.0 },
  ashe: { bank: 'low', rate: 0.95 },
  quill: { bank: 'mid', rate: 0.94 },
  spouse: { bank: 'high', rate: 1.0 },
  child1: { bank: 'child', rate: 0.95 },
  child2: { bank: 'child', rate: 1.05 },
  child3: { bank: 'child', rate: 1.12 },
  protagonist: { bank: 'mid', rate: 0.92 },
  petitioner: { bank: 'mid', rate: 1 },
  voice: { bank: 'low', rate: 0.97 },
};

export function voiceForSpeaker(id: string): Voice | null {
  return SPEAKER_VOICES[id] ?? null;
}

/**
 * Plays a voice in time with text being typed out: call `char()` for each character revealed. A syllable
 * on roughly every third letter, none on spaces, a pause at punctuation, never two closer than 60 ms.
 */
export class Mutter {
  private count = 0;
  private last = -1e9;
  private gap = 0;

  constructor(
    private voice: Voice | null,
    private opts: { volume?: number; now?: () => number } = {},
  ) {}

  char(ch: string): void {
    if (!this.voice) return;
    if (/[.,!?;:—…]/.test(ch)) {
      this.gap = 2;
      return;
    }
    if (!/[A-Za-z0-9]/.test(ch)) return;
    if (this.gap > 0) {
      this.gap--;
      return;
    }
    if (this.count++ % 3 !== 0) return;
    const now = this.opts.now?.() ?? performance.now();
    if (now - this.last < 60) return;
    this.last = now;
    const n = Math.floor(Math.random() * SYLLABLES);
    const jitter = 0.94 + Math.random() * 0.12;
    services.audio.sfx(`voice.${this.voice.bank}.${n}`, { volume: this.opts.volume ?? 0.42, rate: this.voice.rate * jitter });
  }
}
