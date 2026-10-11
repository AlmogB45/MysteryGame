/**
 * Audio manager: categories (music, ambience, radio, sfx, ui) with volumes from Settings,
 * one track each for music/ambience/radio with crossfades, fire-and-forget SFX.
 */
import type Phaser from 'phaser';
import type { Settings } from '../settings/settings';
import type { AudioCategory, ManifestEntry } from '../assets/manifest';

type Channel = 'music' | 'ambience' | 'radio';

interface Fade {
  sound: Phaser.Sound.BaseSound;
  from: number;
  to: number;
  t: number;
  dur: number;
  stopAtEnd: boolean;
}

export class AudioManager {
  private game: Phaser.Game | null = null;
  private entries = new Map<string, ManifestEntry>();
  private current: Record<Channel, { key: string; sound: Phaser.Sound.BaseSound } | null> = {
    music: null,
    ambience: null,
    radio: null,
  };
  private fades: Fade[] = [];
  private settings: Settings | null = null;
  /** Ducking multiplier for music/ambience (e.g. during dialogue). */
  private duck = 1;

  init(game: Phaser.Game, entries: Map<string, ManifestEntry>, settings: Settings): void {
    this.game = game;
    this.entries = entries;
    this.settings = settings;
    game.events.on('step', (_t: number, dt: number) => this.tick(dt));
  }

  applySettings(settings: Settings): void {
    this.settings = settings;
    for (const ch of ['music', 'ambience', 'radio'] as Channel[]) {
      const c = this.current[ch];
      if (c) this.setVol(c.sound, this.volumeFor(ch));
    }
  }

  private volumeFor(cat: AudioCategory): number {
    const s = this.settings;
    if (!s) return 0.5;
    const v = s.volume;
    const catVol = cat === 'music' ? v.music : cat === 'ambience' ? v.ambience : cat === 'radio' ? v.radio : cat === 'ui' ? v.ui : v.sfx;
    const duck = cat === 'music' || cat === 'ambience' ? this.duck : 1;
    return v.master * catVol * duck;
  }

  private has(key: string): boolean {
    return !!this.game && this.game.cache.audio.exists(key);
  }

  private setVol(sound: Phaser.Sound.BaseSound, v: number): void {
    if (sound.pendingRemove || !(sound as unknown as { manager?: unknown }).manager) return;
    try {
      (sound as Phaser.Sound.WebAudioSound).setVolume?.(v);
    } catch {
      /* sound already torn down */
    }
  }

  play(channel: Channel, key: string, opts: { fadeMs?: number; loop?: boolean } = {}): void {
    if (!this.game || !this.has(key)) return;
    const cur = this.current[channel];
    if (cur?.key === key) return;
    const fade = opts.fadeMs ?? 800;
    if (cur) this.fadeOut(cur.sound, fade);
    const loop = opts.loop ?? this.entries.get(key)?.audio?.loop ?? true;
    const sound = this.game.sound.add(key, { loop, volume: 0 });
    sound.play();
    this.current[channel] = { key, sound };
    this.fades.push({ sound, from: 0, to: this.volumeFor(channel), t: 0, dur: Math.max(1, fade), stopAtEnd: false });
  }

  music(key: string, opts?: { fadeMs?: number; loop?: boolean }): void {
    this.play('music', key, opts);
  }
  ambience(key: string, opts?: { fadeMs?: number }): void {
    this.play('ambience', key, { ...opts, loop: true });
  }
  radio(key: string, opts?: { fadeMs?: number }): void {
    this.play('radio', key, { ...opts, loop: true });
  }

  stop(channel: Channel, fadeMs = 800): void {
    const cur = this.current[channel];
    if (!cur) return;
    this.fadeOut(cur.sound, fadeMs);
    this.current[channel] = null;
  }

  stopAll(fadeMs = 500): void {
    this.stop('music', fadeMs);
    this.stop('ambience', fadeMs);
    this.stop('radio', fadeMs);
  }

  currentKey(channel: Channel): string | null {
    return this.current[channel]?.key ?? null;
  }

  sfx(key: string, opts: { volume?: number; rate?: number; detune?: number; ui?: boolean } = {}): void {
    if (!this.game || !this.has(key)) return;
    const cat: AudioCategory = opts.ui ? 'ui' : 'sfx';
    this.game.sound.play(key, {
      volume: this.volumeFor(cat) * (opts.volume ?? 1),
      rate: opts.rate ?? 1,
      detune: opts.detune ?? 0,
    });
  }

  setDuck(d: number): void {
    this.duck = d;
    this.applySettings(this.settings as Settings);
  }

  private fadeOut(sound: Phaser.Sound.BaseSound, ms: number): void {
    // Cancel any fade-in still running on this sound.
    this.fades = this.fades.filter((f) => f.sound !== sound);
    const from = (sound as Phaser.Sound.WebAudioSound).volume ?? 0;
    this.fades.push({ sound, from, to: 0, t: 0, dur: Math.max(1, ms), stopAtEnd: true });
  }

  private tick(dt: number): void {
    if (!this.fades.length) return;
    for (const f of this.fades) {
      f.t += dt;
      const k = Math.min(1, f.t / f.dur);
      this.setVol(f.sound, f.from + (f.to - f.from) * k);
      if (k >= 1 && f.stopAtEnd && !f.sound.pendingRemove) {
        f.sound.stop();
        f.sound.destroy();
      }
    }
    this.fades = this.fades.filter((f) => f.t < f.dur);
  }
}

/** The evening/home score for an act: quiet in Act I, uneasy through the middle, quiet again at the end. */
export function actMusic(act: number): string {
  if (act >= 2 && act <= 4) return 'music.strings_tense';
  return 'music.strings_low';
}
