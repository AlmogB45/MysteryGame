/**
 * Placeholder audio generators, keyed by manifest key.
 * The Garden motif (a music-box waltz in D) is the game's musical identity.
 */
import { Rng } from '../../src/sim/rng/rng';
import {
  Track,
  SR,
  tone,
  noise,
  filtered,
  scale,
  musicBoxNote,
  midiToHz,
  lowpassInPlace,
} from './synth';

/** [midi, beats] — 3/4 waltz, 8 bars. 0 = rest. */
export const GARDEN_MOTIF: [number, number][] = [
  [74, 1], [78, 1], [81, 1],
  [79, 2], [78, 1],
  [76, 1], [74, 1], [76, 1],
  [78, 3],
  [74, 1], [78, 1], [81, 1],
  [83, 2], [81, 1],
  [79, 1], [76, 1], [73, 1],
  [74, 3],
];
const MOTIF_BASS: number[] = [50, 55, 57, 54, 50, 55, 57, 50]; // one per bar

function motifTrack(opts: { bpm: number; repeats: number; slowdown?: number; detuneDrift?: number; stopAfterBeats?: number; warm?: boolean }): Track {
  const beat0 = 60 / opts.bpm;
  // Precompute note start times with optional progressive slowdown (wind-down).
  const events: { midi: number; at: number; dur: number; bass?: boolean }[] = [];
  let t = 0.15;
  let beatIdx = 0;
  const totalBeats = GARDEN_MOTIF.reduce((s, [, b]) => s + b, 0) * opts.repeats;
  outer: for (let r = 0; r < opts.repeats; r++) {
    let barBeat = 0;
    let bar = 0;
    for (const [midi, beats] of GARDEN_MOTIF) {
      if (opts.stopAfterBeats !== undefined && beatIdx >= opts.stopAfterBeats) break outer;
      const progress = beatIdx / totalBeats;
      const slow = opts.slowdown ? 1 + opts.slowdown * progress * progress : 1;
      const beat = beat0 * slow;
      if (barBeat === 0) events.push({ midi: MOTIF_BASS[bar % 8] as number, at: t, dur: beat * 3, bass: true });
      events.push({ midi, at: t, dur: beat * beats });
      t += beat * beats;
      beatIdx += beats;
      barBeat += beats;
      if (barBeat >= 3) {
        barBeat = 0;
        bar++;
      }
    }
  }
  const tr = new Track(t + 2.2);
  for (const e of events) {
    const drift = opts.detuneDrift ? -opts.detuneDrift * (e.at / t) : 0;
    if (e.bass) {
      const n = opts.warm
        ? tone(midiToHz(e.midi - 12), e.dur + 0.4, { wave: 'tri', attack: 0.08, decay: 1.6, release: 0.3, harmonics: [[1, 1], [2, 0.3]] })
        : musicBoxNote(e.midi, Math.min(2.4, e.dur + 0.8), drift);
      tr.mix(n, e.at, opts.warm ? 0.22 : 0.18);
    } else {
      tr.mix(musicBoxNote(e.midi, Math.min(2.6, e.dur + 1.2), drift), e.at, 0.32);
    }
  }
  return tr.room(0.3, 1.4).normalize(0.7).fadeEdges(0.01, 0.4);
}

function pad(chords: number[][], secondsPerChord: number, rng: Rng): Track {
  const tr = new Track(chords.length * secondsPerChord + 1.5);
  chords.forEach((ch, i) => {
    for (const m of ch) {
      const n = tone(midiToHz(m), secondsPerChord + 1.5, {
        wave: 'saw',
        attack: secondsPerChord * 0.45,
        release: secondsPerChord * 0.5,
        vibrato: 0.04,
        vibratoRate: 4.5 + rng.float(-0.5, 0.5),
        detune: rng.float(-6, 6),
      });
      lowpassInPlace(n, 700);
      tr.mix(n, i * secondsPerChord, 0.12);
    }
  });
  return tr;
}

function crackle(tr: Track, rng: Rng, density = 30, gain = 0.15): void {
  const pops = Math.floor(tr.length / SR * density);
  for (let i = 0; i < pops; i++) {
    const at = rng.next() * (tr.length / SR);
    tr.mix(noise(0.004, rng, { decay: 0.001 }), at, gain * rng.float(0.3, 1));
  }
  tr.mix(filtered(noise(tr.length / SR, rng), 2000, 6000), 0, 0.02);
}

function rainBed(seconds: number, rng: Rng, intensity = 1): Track {
  const tr = new Track(seconds);
  tr.mix(filtered(noise(seconds, rng), 400, 3000), 0, 0.25 * intensity);
  const drops = Math.floor(seconds * 90 * intensity);
  for (let i = 0; i < drops; i++) {
    const d = tone(rng.float(1800, 4200), 0.02, { wave: 'sine', decay: 0.006, attack: 0.0005 });
    tr.mix(d, rng.next() * seconds, rng.float(0.02, 0.07));
  }
  return tr;
}

export type AudioGen = (rng: Rng) => Track;

// ---------------------------------------------------------------- Round 7: physical sounds
// A stamp is a thump with a body: a sub punch that drops in pitch, the desk's wooden modes ringing
// under it, the crack of rubber on paper, a crunch of paper. Threads are plucked strings
// (Karplus–Strong). Voices are mumbled syllables through vowel formants, muffled by the glass.

/** A sine whose pitch glides exponentially from `f0` to `f1` over `glide` s, decaying with time constant `tau`. */
function glideThump(f0: number, f1: number, glide: number, tau: number, dur: number, wave: 'sine' | 'tri' = 'sine'): Float32Array {
  const n = Math.floor(dur * SR);
  const out = new Float32Array(n);
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const k = Math.min(1, t / glide);
    const f = f0 * Math.pow(f1 / f0, k);
    ph += f / SR;
    const p = ph - Math.floor(ph);
    const v = wave === 'sine' ? Math.sin(2 * Math.PI * p) : 4 * Math.abs(p - 0.5) - 1;
    const atk = Math.min(1, t / 0.0015);
    out[i] = v * atk * Math.exp(-t / tau);
  }
  return out;
}

/** Damped sinusoids: the resonant modes of a struck body (wood, brass). [freq, tau, gain][] */
function modes(list: [number, number, number][], dur: number, rng: Rng): Float32Array {
  const n = Math.floor(dur * SR);
  const out = new Float32Array(n);
  for (const [f, tau, g] of list) {
    const ph = rng.next() * Math.PI * 2;
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      out[i] = (out[i] as number) + Math.sin(2 * Math.PI * f * t + ph) * Math.exp(-t / tau) * g * Math.min(1, t / 0.0008);
    }
  }
  return out;
}

/** Biquad band-pass (0 dB peak) in place. */
function bandpassInPlace(buf: Float32Array, f0: number, q: number): void {
  const w0 = (2 * Math.PI * f0) / SR;
  const alpha = Math.sin(w0) / (2 * q);
  const a0 = 1 + alpha;
  const b0 = alpha / a0,
    b2 = -alpha / a0,
    a1 = (-2 * Math.cos(w0)) / a0,
    a2 = (1 - alpha) / a0;
  let x1 = 0,
    x2 = 0,
    y1 = 0,
    y2 = 0;
  for (let i = 0; i < buf.length; i++) {
    const x = buf[i] as number;
    const y = b0 * x + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1;
    x1 = x;
    y2 = y1;
    y1 = y;
    buf[i] = y;
  }
}

/** Soft saturation: weight without clipping. */
function saturate(tr: Track, drive: number): Track {
  const k = Math.tanh(drive);
  for (let i = 0; i < tr.buf.length; i++) tr.buf[i] = Math.tanh((tr.buf[i] as number) * drive) / k;
  return tr;
}

/** A plucked string (Karplus–Strong), with an optional upward bend as it is pulled taut. */
function pluck(freq: number, dur: number, rng: Rng, o: { decay?: number; bright?: number; bend?: number } = {}): Float32Array {
  const n = Math.floor(dur * SR);
  const out = new Float32Array(n);
  const N0 = Math.max(2, Math.round(SR / freq));
  const line = new Float32Array(N0 + 8);
  for (let i = 0; i < line.length; i++) line[i] = rng.next() * 2 - 1;
  // a softer pluck: low-pass the excitation
  const bright = o.bright ?? 0.5;
  for (let i = 1; i < line.length; i++) line[i] = (line[i] as number) * bright + (line[i - 1] as number) * (1 - bright);
  const decay = o.decay ?? 0.996;
  let idx = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const bend = o.bend ? 1 - o.bend * Math.exp(-t / 0.04) : 1;
    const N = Math.max(2, Math.min(line.length - 1, Math.round(N0 * bend)));
    const a = line[idx % N] as number;
    const b = line[(idx + 1) % N] as number;
    const v = decay * 0.5 * (a + b);
    line[idx % N] = v;
    out[i] = a;
    idx++;
  }
  return out;
}

/** One mumbled syllable through vowel formants (F1, F2, F3), with an optional consonant onset. */
const VOWELS: [number, number, number][] = [
  [730, 1090, 2440], // a
  [530, 1840, 2480], // e
  [300, 2200, 2900], // i
  [570, 840, 2410], // o
  [320, 900, 2240], // u
  [500, 1500, 2500], // schwa
];
function syllable(rng: Rng, f0: number, formantScale: number): Track {
  const dur = rng.float(0.085, 0.14);
  const tr = new Track(dur + 0.03);
  const n = Math.floor(dur * SR);
  // glottal source: a band-limited buzz with a small pitch contour and jitter
  const src = new Float32Array(n);
  const contour = rng.float(-0.12, 0.1);
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const f = f0 * (1 + contour * (t / dur)) * (1 + (rng.next() - 0.5) * 0.01);
    ph += f / SR;
    let v = 0;
    const nh = Math.min(24, Math.floor(3800 / f));
    for (let h = 1; h <= nh; h++) v += Math.sin(2 * Math.PI * ph * h) / h;
    src[i] = v * 0.5;
  }
  const [a1, a2, a3] = rng.pick(VOWELS);
  const out = new Float32Array(n);
  for (const [f, g, q] of [
    [a1 * formantScale, 1, 6],
    [a2 * formantScale, 0.55, 9],
    [a3 * formantScale, 0.25, 12],
  ] as [number, number, number][]) {
    const b = new Float32Array(src);
    bandpassInPlace(b, f, q);
    for (let i = 0; i < n; i++) out[i] = (out[i] as number) + (b[i] as number) * g;
  }
  // envelope: quick in, held, out
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const env = Math.min(1, t / 0.014) * Math.min(1, (dur - t) / 0.035);
    out[i] = (out[i] as number) * env;
  }
  // a consonant at the front, sometimes: a plosive tick or a soft hiss
  const c = rng.next();
  if (c < 0.35) tr.mix(filtered(noise(0.012, rng, { decay: 0.004 }), 1200, 5000), 0, 0.35);
  else if (c < 0.55) tr.mix(filtered(noise(0.04, rng, { attack: 0.01, decay: 0.02 }), 3000, 7000), 0, 0.12);
  tr.mix(out, c < 0.55 ? 0.012 : 0, 1);
  // heard through the glass and the grille: muffled
  return tr.lowpass(2600).normalize(0.8).fadeEdges(0.003, 0.012);
}

/** Voice banks: base pitch and formant scale. */
export const VOICE_BANKS: Record<string, [number, number]> = {
  low: [98, 1],
  mid: [138, 1.06],
  high: [205, 1.17],
  child: [265, 1.28],
};
export const SYLLABLES_PER_VOICE = 8;


export const AUDIO_GENERATORS: Record<string, AudioGen> = {
  // ---------------- music ----------------
  'music.garden_motif': () => motifTrack({ bpm: 84, repeats: 2 }),
  'music.garden_winddown': () => motifTrack({ bpm: 84, repeats: 1, slowdown: 3.5, detuneDrift: 60, stopAfterBeats: 11 }),
  'music.garden_broken': () => motifTrack({ bpm: 72, repeats: 1, detuneDrift: 35, stopAfterBeats: 15 }),
  'music.reunion': () => {
    const tr = motifTrack({ bpm: 70, repeats: 2, warm: true });
    const rng = new Rng('reunion-pad');
    const p = pad([[50, 57, 62, 66], [55, 59, 62, 67], [57, 61, 64, 69], [50, 57, 62, 66]], tr.length / SR / 4, rng);
    tr.mix(p.buf, 0, 0.5);
    return tr.normalize(0.75).fadeEdges(0.5, 1.5);
  },
  'music.strings_low': (rng) => {
    const tr = pad([[38, 45, 50], [34, 41, 50], [36, 43, 48], [33, 45, 52]], 8, rng);
    return tr.room(0.35, 2).normalize(0.5).loopify(1.5);
  },
  'music.strings_tense': (rng) => {
    const tr = pad([[38, 44, 50], [37, 44, 49], [38, 45, 51], [36, 42, 48]], 7, rng);
    return tr.room(0.35, 2).normalize(0.5).loopify(1.5);
  },
  'music.radio_dance': (rng) => {
    // A small dance-band tune heard through a wireless.
    const tune: [number, number][] = [
      [67, 1], [69, 1], [71, 2], [74, 1], [71, 1], [69, 2], [67, 1], [64, 1], [62, 2], [64, 2], [67, 4],
      [69, 1], [71, 1], [72, 2], [76, 1], [74, 1], [72, 2], [71, 1], [69, 1], [67, 2], [66, 2], [67, 4],
    ];
    const beat = 0.32;
    const total = tune.reduce((s, [, b]) => s + b, 0) * beat + 1;
    const tr = new Track(total);
    let t = 0.1;
    let k = 0;
    for (const [m, b] of tune) {
      tr.mix(tone(midiToHz(m), b * beat, { wave: 'square', attack: 0.01, decay: 0.5, release: 0.05 }), t, 0.12);
      if (k % 2 === 0) tr.mix(tone(midiToHz(m - 19), beat * 2, { wave: 'tri', attack: 0.01, decay: 0.3 }), t, 0.2);
      t += b * beat;
      k += b;
    }
    tr.lowpass(2600).highpass(400);
    crackle(tr, rng, 25, 0.12);
    return tr.normalize(0.55).loopify(0.3);
  },
  'music.credits': () => motifTrack({ bpm: 66, repeats: 3, warm: true }),

  // ---------------- ambience ----------------
  'ambience.rain': (rng) => rainBed(12, rng).normalize(0.5).loopify(1),
  'ambience.rain_heavy': (rng) => rainBed(12, rng, 2).normalize(0.6).loopify(1),
  'ambience.office': (rng) => {
    const tr = new Track(14);
    tr.mix(filtered(noise(14, rng), 80, 400), 0, 0.12); // room tone
    for (let i = 0; i < 40; i++) {
      // distant typewriters
      const at = rng.next() * 13.5;
      tr.mix(filtered(noise(0.02, rng, { decay: 0.006 }), 1200, 4000), at, 0.06);
    }
    for (let i = 0; i < 3; i++) tr.mix(filtered(noise(0.5, rng, { attack: 0.1, decay: 0.2 }), 200, 900), rng.float(1, 12), 0.04); // coughs
    return tr.normalize(0.35).loopify(1);
  },
  'ambience.street': (rng) => {
    const tr = new Track(14);
    tr.mix(filtered(noise(14, rng), 60, 300), 0, 0.3); // wind
    for (let i = 0; i < 18; i++) tr.mix(filtered(noise(0.05, rng, { decay: 0.015 }), 300, 1500), 1 + i * 0.7 + rng.float(0, 0.1), 0.08); // footsteps
    tr.mix(tone(midiToHz(55), 2.5, { wave: 'tri', attack: 0.4, release: 1, vibrato: 0.3, vibratoRate: 0.5 }), 8, 0.03); // distant horn
    return tr.normalize(0.4).loopify(1);
  },
  'ambience.canal_night': (rng) => {
    const tr = new Track(14);
    tr.mix(filtered(noise(14, rng), 100, 600), 0, 0.15);
    for (let i = 0; i < 30; i++) tr.mix(tone(rng.float(300, 700), 0.15, { wave: 'sine', decay: 0.05, pitchDrop: 5 }), rng.next() * 13.5, 0.05); // lapping water
    return tr.normalize(0.35).loopify(1);
  },
  'ambience.archive': (rng) => {
    const tr = new Track(12);
    tr.mix(tone(60, 12, { wave: 'saw', attack: 1, release: 1 }), 0, 0.05);
    tr.mix(filtered(noise(12, rng), 100, 500), 0, 0.08);
    tr.lowpass(900);
    return tr.normalize(0.3).loopify(1);
  },
  'ambience.garden': (rng) => {
    const tr = new Track(14);
    tr.mix(filtered(noise(14, rng), 200, 1500), 0, 0.08); // breeze
    for (let i = 0; i < 16; i++) {
      // birds
      const at = rng.next() * 13;
      const base = rng.float(2400, 3600);
      for (let k = 0; k < rng.int(2, 5); k++) tr.mix(tone(base * rng.float(0.9, 1.2), 0.07, { wave: 'sine', decay: 0.04, pitchDrop: -4 }), at + k * 0.09, 0.05);
    }
    return tr.normalize(0.4).loopify(1);
  },

  // ---------------- sfx ----------------
  'sfx.stamp': (rng) => {
    const tr = new Track(0.35);
    tr.mix(tone(70, 0.3, { wave: 'sine', decay: 0.06, pitchDrop: 8 }), 0, 0.9);
    tr.mix(filtered(noise(0.08, rng, { decay: 0.02 }), 200, 2500), 0, 0.6);
    return tr.normalize(0.9).fadeEdges(0.001, 0.05);
  },
  // Round 7: the thump. A sub punch dropping in pitch, the body, the desk's wooden modes, the crack of
  // rubber on paper and its crunch; saturated for weight. CONTESTED cracks harder and its head rattles in
  // the mount; the Heron Seal is deeper still, wet, and rings like brass.
  'sfx.stamp_record': (rng) => {
    const tr = new Track(0.75);
    tr.mix(glideThump(130, 44, 0.075, 0.13, 0.6), 0, 1);
    tr.mix(glideThump(210, 92, 0.05, 0.045, 0.25, 'tri'), 0, 0.45);
    tr.mix(modes([[188, 0.17, 0.32], [297, 0.12, 0.22], [455, 0.08, 0.15], [731, 0.045, 0.1], [1180, 0.025, 0.06]], 0.6, rng), 0.002, 1);
    tr.mix(filtered(noise(0.008, rng, { decay: 0.0025 }), 1400, 7500), 0, 0.7);
    tr.mix(filtered(noise(0.07, rng, { attack: 0.002, decay: 0.022 }), 2200, 8500), 0.001, 0.22);
    tr.room(0.14, 0.55);
    return saturate(tr, 1.7).normalize(0.98).fadeEdges(0.0005, 0.12);
  },
  'sfx.stamp_contest': (rng) => {
    const tr = new Track(0.8);
    tr.mix(glideThump(150, 50, 0.07, 0.12, 0.6), 0, 1);
    tr.mix(glideThump(260, 110, 0.04, 0.04, 0.22, 'tri'), 0, 0.55);
    tr.mix(modes([[205, 0.15, 0.3], [322, 0.11, 0.22], [498, 0.07, 0.17], [802, 0.04, 0.13], [1310, 0.022, 0.08]], 0.6, rng), 0.002, 1);
    tr.mix(filtered(noise(0.012, rng, { decay: 0.004 }), 700, 6000), 0, 0.85);
    tr.mix(filtered(noise(0.09, rng, { attack: 0.002, decay: 0.03 }), 2000, 8500), 0.001, 0.3);
    // the head knocking in its mount, a beat after
    tr.mix(modes([[1840, 0.012, 0.25], [2630, 0.008, 0.15]], 0.06, rng), 0.034, 1);
    tr.mix(modes([[1790, 0.01, 0.16], [2580, 0.007, 0.1]], 0.05, rng), 0.058, 1);
    tr.room(0.13, 0.5);
    return saturate(tr, 2).normalize(0.99).fadeEdges(0.0005, 0.12);
  },
  'sfx.stamp_heron': (rng) => {
    const tr = new Track(1.6);
    tr.mix(glideThump(110, 36, 0.1, 0.22, 1), 0, 1);
    tr.mix(glideThump(170, 78, 0.06, 0.07, 0.4, 'tri'), 0, 0.5);
    tr.mix(modes([[162, 0.22, 0.32], [251, 0.16, 0.22], [388, 0.11, 0.15]], 0.9, rng), 0.003, 1);
    tr.mix(filtered(noise(0.3, rng, { attack: 0.012, decay: 0.07 }), 380, 1500), 0.01, 0.3); // wet
    tr.mix(modes([[587, 0.9, 0.09], [881, 0.7, 0.06], [1322, 0.5, 0.04], [1987, 0.3, 0.02]], 1.5, rng), 0.02, 1); // brass
    tr.mix(filtered(noise(0.01, rng, { decay: 0.003 }), 1000, 6000), 0, 0.5);
    tr.room(0.32, 1.2);
    return saturate(tr, 1.6).normalize(0.97).fadeEdges(0.0005, 0.25);
  },
  // Down on the bare desk, no paper under it: all wood.
  'sfx.stamp_desk': (rng) => {
    const tr = new Track(0.45);
    tr.mix(modes([[236, 0.12, 0.35], [517, 0.07, 0.25], [1093, 0.03, 0.15], [1780, 0.015, 0.08]], 0.4, rng), 0, 1);
    tr.mix(filtered(noise(0.006, rng, { decay: 0.002 }), 1500, 8000), 0, 0.5);
    return tr.room(0.1, 0.4).normalize(0.8).fadeEdges(0.0005, 0.06);
  },
  // Lifted out of the rack: a knock of wood, the rubber leaving its socket, a little air.
  'sfx.stamp_lift': (rng) => {
    const tr = new Track(0.32);
    tr.mix(modes([[930, 0.025, 0.3], [1470, 0.016, 0.2], [2210, 0.01, 0.1]], 0.12, rng), 0, 1);
    tr.mix(filtered(noise(0.02, rng, { decay: 0.006 }), 250, 1400), 0.012, 0.5);
    tr.mix(filtered(noise(0.2, rng, { attack: 0.05, decay: 0.06 }), 900, 4500), 0.03, 0.18);
    return tr.normalize(0.7).fadeEdges(0.0005, 0.04);
  },
  // Set back in the rack: two knocks, wood on wood.
  'sfx.stamp_set': (rng) => {
    const tr = new Track(0.3);
    tr.mix(modes([[720, 0.03, 0.3], [1260, 0.018, 0.2], [96, 0.04, 0.3]], 0.15, rng), 0, 1);
    tr.mix(modes([[760, 0.02, 0.18], [1310, 0.012, 0.12]], 0.1, rng), 0.028, 1);
    tr.mix(filtered(noise(0.005, rng, { decay: 0.0015 }), 1500, 7000), 0, 0.3);
    return tr.normalize(0.65).fadeEdges(0.0005, 0.04);
  },
  // The arm coming down: a short rush of air.
  'sfx.stamp_swish': (rng) => {
    const tr = new Track(0.12);
    const n = noise(0.11, rng, { attack: 0.07, release: 0.01 });
    tr.mix(filtered(n, 500, 3500), 0, 0.6);
    return tr.normalize(0.45).fadeEdges(0.002, 0.008);
  },
  // The rubber peeling off the paper.
  'sfx.stamp_peel': (rng) => {
    const tr = new Track(0.12);
    let t = 0;
    for (let k = 0; k < 9; k++) {
      tr.mix(filtered(noise(0.003, rng, { decay: 0.001 }), 2000, 7000), t, 0.3 + rng.next() * 0.3);
      t += 0.012 - k * 0.0009;
    }
    tr.mix(filtered(noise(0.08, rng, { attack: 0.01, decay: 0.025 }), 2500, 6500), 0, 0.12);
    return tr.normalize(0.5).fadeEdges(0.0005, 0.02);
  },
  // A stamp nudged in the rack (on hover): a tiny wooden rattle.
  'sfx.stamp_rattle': (rng) => {
    const tr = new Track(0.1);
    tr.mix(modes([[1650, 0.008, 0.3], [2480, 0.006, 0.2]], 0.04, rng), 0, 1);
    tr.mix(modes([[1580, 0.007, 0.2], [2390, 0.005, 0.15]], 0.04, rng), 0.022, 1);
    return tr.normalize(0.4).fadeEdges(0.0005, 0.01);
  },
  // ------- the thread: a brass pin pressed in, the thread drawn taut, and what it says
  'sfx.pin_tap': (rng) => {
    const tr = new Track(0.18);
    tr.mix(modes([[3120, 0.012, 0.3], [4690, 0.008, 0.18], [6200, 0.005, 0.08]], 0.08, rng), 0, 1); // the brass head
    tr.mix(glideThump(260, 120, 0.02, 0.022, 0.08), 0, 0.5); // pushed home into the paper and the wood
    tr.mix(filtered(noise(0.025, rng, { decay: 0.007 }), 1800, 7000), 0.002, 0.25);
    return tr.normalize(0.75).fadeEdges(0.0003, 0.03);
  },
  // ------- Round 17: the red pencil; trouble at the window; the new instruments
  // The circle: graphite dragged round in one loop, a little louder as it comes round, a tap at the end.
  'sfx.pencil': (rng) => {
    const tr = new Track(0.42);
    const n = Math.floor(0.34 * SR);
    const buf = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      const grain = (rng.next() * 2 - 1) * (0.5 + 0.5 * Math.abs(Math.sin(2 * Math.PI * 9 * t)));
      buf[i] = grain * Math.min(1, t / 0.02) * (0.6 + 0.4 * Math.sin(Math.PI * (t / 0.34)));
    }
    tr.mix(filtered(buf, 2200, 7500), 0, 0.5);
    tr.mix(modes([[2400, 0.01, 0.2], [900, 0.02, 0.15]], 0.06, rng), 0.33, 0.6);
    return tr.normalize(0.4).fadeEdges(0.005, 0.04);
  },
  'sfx.pen_take': (rng) => {
    const tr = new Track(0.15);
    tr.mix(modes([[1900, 0.012, 0.3], [3100, 0.008, 0.15], [420, 0.02, 0.2]], 0.1, rng), 0, 1);
    tr.mix(filtered(noise(0.04, rng, { decay: 0.012 }), 2000, 7000), 0.01, 0.15);
    return tr.normalize(0.45).fadeEdges(0.0005, 0.03);
  },
  'sfx.pen_put': (rng) => {
    const tr = new Track(0.2);
    tr.mix(modes([[1500, 0.01, 0.25], [2600, 0.007, 0.12], [380, 0.025, 0.25]], 0.12, rng), 0, 1);
    tr.mix(modes([[1650, 0.008, 0.15], [360, 0.02, 0.15]], 0.08, rng), 0.045, 0.7);
    return tr.normalize(0.4).fadeEdges(0.0005, 0.03);
  },
  // The steel shutter of the window pulled down hard: a rattle of slats, then the bang at the sill.
  'sfx.shutter_down': (rng) => {
    const tr = new Track(1.0);
    let t = 0;
    for (let k = 0; k < 14; k++) {
      tr.mix(modes([[620 + rng.next() * 300, 0.02, 0.25], [1400 + rng.next() * 500, 0.01, 0.12]], 0.06, rng), t, 0.5 + k * 0.02);
      t += 0.028 - k * 0.0008;
    }
    tr.mix(filtered(noise(0.35, rng, { attack: 0.02, decay: 0.15 }), 300, 4000), 0, 0.35);
    tr.mix(glideThump(120, 50, 0.04, 0.12, 0.4), t + 0.02, 1);
    tr.mix(modes([[210, 0.12, 0.5], [530, 0.06, 0.3], [1170, 0.04, 0.2]], 0.5, rng), t + 0.02, 1);
    tr.room(0.25, 0.8);
    return saturate(tr, 1.4).normalize(0.95).fadeEdges(0.002, 0.15);
  },
  // The bell to the porter's lodge: an electric bell, its hammer chattering on the gong.
  'sfx.alarm_bell': (rng) => {
    const tr = new Track(1.8);
    for (let t = 0; t < 1.45; t += 1 / 22) tr.mix(modes([[2093, 0.18, 0.35], [2637, 0.12, 0.2], [4186, 0.05, 0.1], [5600, 0.03, 0.06]], 0.25, rng), t, 0.32);
    tr.room(0.3, 1.1);
    return tr.normalize(0.8).fadeEdges(0.003, 0.25);
  },
  // A fist on the glass: a dull thud and the pane's ring.
  'sfx.glass_thud': (rng) => {
    const tr = new Track(0.7);
    tr.mix(glideThump(110, 60, 0.02, 0.05, 0.25), 0, 0.9);
    tr.mix(modes([[1830, 0.15, 0.25], [2950, 0.1, 0.15], [4700, 0.06, 0.08]], 0.6, rng), 0.003, 0.7);
    tr.mix(filtered(noise(0.03, rng, { decay: 0.01 }), 600, 4000), 0, 0.4);
    return saturate(tr, 1.2).normalize(0.9).fadeEdges(0.0005, 0.15);
  },
  // An inkpot thrown at the glass: the pot's knock and the wet slap of ink.
  'sfx.ink_splash': (rng) => {
    const tr = new Track(0.7);
    tr.mix(modes([[1600, 0.03, 0.3], [2900, 0.02, 0.15]], 0.1, rng), 0, 0.8);
    tr.mix(filtered(noise(0.25, rng, { attack: 0.004, decay: 0.07 }), 400, 3000), 0.01, 0.9);
    for (let k = 0; k < 6; k++) tr.mix(filtered(noise(0.02, rng, { decay: 0.006 }), 800, 5000), 0.1 + rng.next() * 0.4, 0.2);
    return tr.normalize(0.85).fadeEdges(0.0005, 0.1);
  },
  // A revolver's hammer drawn back: two hard clicks.
  'sfx.revolver_cock': (rng) => {
    const tr = new Track(0.35);
    tr.mix(modes([[3400, 0.006, 0.4], [5200, 0.004, 0.25], [1500, 0.01, 0.2]], 0.05, rng), 0, 1);
    tr.mix(modes([[2800, 0.008, 0.45], [4600, 0.005, 0.3], [1200, 0.015, 0.25]], 0.06, rng), 0.14, 1.1);
    return tr.normalize(0.8).fadeEdges(0.0003, 0.05);
  },
  // Paper torn in two.
  'sfx.paper_tear': (rng) => {
    const tr = new Track(0.55);
    const n = Math.floor(0.45 * SR);
    const buf = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      buf[i] = (rng.next() * 2 - 1) * (rng.next() < 0.3 ? 1 : 0.35) * Math.min(1, t / 0.01) * Math.exp(-t / 0.3);
    }
    tr.mix(filtered(buf, 900, 6500), 0, 0.9);
    return tr.normalize(0.7).fadeEdges(0.002, 0.06);
  },
  // The loupe set down on a paper: a small glass-and-brass knock.
  'sfx.loupe': (rng) => {
    const tr = new Track(0.25);
    tr.mix(modes([[3900, 0.03, 0.3], [5800, 0.02, 0.15], [1200, 0.015, 0.15]], 0.2, rng), 0, 1);
    return tr.normalize(0.4).fadeEdges(0.0005, 0.05);
  },
  // A drop of reagent from the dropper: a soft plip, and the faint fizz of it taking.
  'sfx.dropper': (rng) => {
    const tr = new Track(0.6);
    tr.mix(glideThump(900, 1700, 0.03, 0.02, 0.06), 0, 0.5);
    tr.mix(filtered(noise(0.4, rng, { attack: 0.05, decay: 0.15 }), 4000, 9000), 0.05, 0.12);
    return tr.normalize(0.45).fadeEdges(0.001, 0.08);
  },
  'sfx.thread_taut': (rng) => {
    const tr = new Track(0.7);
    tr.mix(filtered(noise(0.06, rng, { attack: 0.02, decay: 0.03 }), 2500, 8000), 0, 0.2); // drawn through the fingers
    tr.mix(pluck(220, 0.6, rng, { decay: 0.993, bright: 0.6, bend: 0.06 }), 0.045, 0.6);
    return tr.normalize(0.55).fadeEdges(0.001, 0.08);
  },
  'sfx.thread_match': (rng) => {
    const tr = new Track(0.9);
    tr.mix(pluck(294, 0.8, rng, { decay: 0.994, bright: 0.45 }), 0, 0.5);
    tr.mix(pluck(440, 0.8, rng, { decay: 0.993, bright: 0.45 }), 0.06, 0.4);
    return tr.room(0.25, 1).normalize(0.45).fadeEdges(0.001, 0.15);
  },
  // Found: a low hit under two strings a semitone apart, and a cold bell over them.
  'sfx.thread_mismatch': (rng) => {
    const tr = new Track(1.5);
    tr.mix(glideThump(95, 42, 0.12, 0.3, 1), 0, 0.9);
    tr.mix(modes([[150, 0.3, 0.2], [233, 0.2, 0.1]], 1, rng), 0.002, 1);
    tr.mix(pluck(146.8, 1.3, rng, { decay: 0.9975, bright: 0.7 }), 0.004, 0.5);
    tr.mix(pluck(155.6, 1.3, rng, { decay: 0.9975, bright: 0.7 }), 0.012, 0.45);
    tr.mix(modes([[1245, 0.45, 0.12], [3420, 0.2, 0.05], [2010, 0.3, 0.04]], 1.2, rng), 0.02, 1);
    tr.mix(filtered(noise(0.01, rng, { decay: 0.003 }), 1200, 6000), 0, 0.4);
    tr.room(0.3, 1.25);
    return saturate(tr, 1.3).normalize(0.95).fadeEdges(0.0005, 0.25);
  },
  // A loose end let go: the thread goes slack.
  'sfx.thread_slack': (rng) => {
    const tr = new Track(0.3);
    tr.mix(pluck(110, 0.25, rng, { decay: 0.97, bright: 0.3 }), 0, 0.5);
    tr.mix(filtered(noise(0.08, rng, { attack: 0.01, decay: 0.03 }), 1500, 6000), 0, 0.12);
    return tr.normalize(0.35).fadeEdges(0.001, 0.05);
  },
  // ------- COMPARE: the spool of red thread taken out of its box, and put back
  'sfx.spool_take': (rng) => {
    const tr = new Track(0.42);
    tr.mix(modes([[880, 0.02, 0.3], [1390, 0.014, 0.2], [180, 0.03, 0.25]], 0.1, rng), 0, 1); // lifted off the wood
    // thread running off the spool: a fast purr of little ticks, slowing
    let t = 0.03;
    for (let k = 0; k < 16; k++) {
      tr.mix(filtered(noise(0.004, rng, { decay: 0.0015 }), 2500, 7500), t, 0.25 + rng.next() * 0.15);
      t += 0.012 + k * 0.0012;
    }
    tr.mix(pluck(330, 0.25, rng, { decay: 0.985, bright: 0.5 }), 0.06, 0.25);
    return tr.normalize(0.6).fadeEdges(0.0005, 0.05);
  },
  'sfx.spool_put': (rng) => {
    const tr = new Track(0.25);
    tr.mix(modes([[700, 0.025, 0.3], [1180, 0.016, 0.2], [120, 0.04, 0.3]], 0.12, rng), 0, 1);
    tr.mix(modes([[740, 0.015, 0.15], [1240, 0.01, 0.1]], 0.08, rng), 0.03, 1);
    return tr.normalize(0.5).fadeEdges(0.0005, 0.04);
  },
  // ------- the window: papers pushed under the grille; a booklet laid down on the counter
  'sfx.doc_arrive': (rng) => {
    const tr = new Track(0.5);
    tr.mix(filtered(noise(0.28, rng, { attack: 0.04, decay: 0.12 }), 600, 3800), 0, 0.55); // slid across the wood
    tr.mix(modes([[190, 0.05, 0.4], [420, 0.03, 0.2], [980, 0.012, 0.1]], 0.2, rng), 0.24, 1); // squared up with a tap
    tr.mix(filtered(noise(0.01, rng, { decay: 0.003 }), 1200, 6000), 0.24, 0.2);
    return tr.room(0.08, 0.4).normalize(0.55).fadeEdges(0.005, 0.05);
  },
  'sfx.booklet_drop': (rng) => {
    const tr = new Track(0.35);
    tr.mix(glideThump(160, 80, 0.03, 0.04, 0.2), 0, 0.7); // card covers on the counter
    tr.mix(modes([[260, 0.05, 0.3], [610, 0.02, 0.15]], 0.2, rng), 0, 1);
    tr.mix(filtered(noise(0.05, rng, { attack: 0.003, decay: 0.02 }), 900, 5000), 0, 0.3); // pages fanning
    return tr.normalize(0.55).fadeEdges(0.0005, 0.05);
  },
  // ------- the passing of days: a calendar leaf torn off
  'sfx.calendar_tear': (rng) => {
    const tr = new Track(0.6);
    let t = 0;
    for (let k = 0; k < 22; k++) {
      tr.mix(filtered(noise(0.006, rng, { decay: 0.003 }), 1500 + rng.next() * 2500, 8000), t, 0.25 + rng.next() * 0.3);
      t += 0.009 + rng.next() * 0.008;
    }
    tr.mix(filtered(noise(0.25, rng, { attack: 0.02, decay: 0.08 }), 900, 5000), t, 0.3); // the leaf flutters down
    return tr.normalize(0.5).fadeEdges(0.001, 0.06);
  },
  // ------- the evening board: a note pinned up; two notes that belong together; a realisation
  'sfx.note_pin': (rng) => {
    const tr = new Track(0.2);
    tr.mix(filtered(noise(0.05, rng, { attack: 0.005, decay: 0.02 }), 1200, 6000), 0, 0.3); // card against cork
    tr.mix(modes([[2900, 0.01, 0.25], [4400, 0.006, 0.12]], 0.05, rng), 0.03, 1); // the pin's head
    tr.mix(glideThump(200, 90, 0.02, 0.02, 0.07), 0.03, 0.4); // into the cork
    return tr.normalize(0.55).fadeEdges(0.0005, 0.03);
  },
  'sfx.realize': (rng) => {
    // The moment it adds up: a low swell, then a music-box phrase from the Garden motif, then a held bell.
    const tr = new Track(3.2);
    tr.mix(glideThump(55, 55, 0.01, 1.2, 2.4), 0, 0.35);
    tr.mix(filtered(noise(1.2, rng, { attack: 0.9, decay: 0.2 }), 200, 1200), 0, 0.12);
    [62, 66, 69, 74].forEach((m, i) => tr.mix(musicBoxNote(m, 2.2), 0.5 + i * 0.16, 0.45));
    tr.mix(modes([[1175, 1.4, 0.1], [2349, 0.8, 0.04], [1762, 1, 0.05]], 2.4, rng), 1.15, 1);
    tr.room(0.35, 1.4);
    return tr.normalize(0.75).fadeEdges(0.01, 0.4);
  },
  'sfx.reveal': (rng) => {
    // The twist: the room drops away. A sub hit, a minor cluster of strings bowed in, a bell far off.
    const tr = new Track(5);
    tr.mix(glideThump(70, 30, 0.4, 1.4, 3), 0, 0.9);
    for (const [f, g] of [[146.8, 0.3], [174.6, 0.25], [220, 0.2], [233.1, 0.12]] as const) tr.mix(tone(f, 4.2, { attack: 1.2, decay: 2.2, harmonics: [[1, 1], [2, 0.35], [3, 0.15]] }), 0.2, g);
    tr.mix(modes([[587, 2.5, 0.08], [880, 1.8, 0.05], [1318, 1.2, 0.03]], 4, rng), 1.6, 1);
    tr.room(0.45, 1.8);
    return saturate(tr, 1.2).normalize(0.85).fadeEdges(0.01, 0.8);
  },
  // ------- voices: syllables of mumbled speech per bank (voice.<bank>.<n>)
  ...Object.fromEntries(
    Object.entries(VOICE_BANKS).flatMap(([bank, [f0, fs]]) =>
      Array.from({ length: SYLLABLES_PER_VOICE }, (_, i) => [`voice.${bank}.${i}`, (rng: Rng) => syllable(rng, f0 * (1 + (i % 3) * 0.04 - 0.04), fs)] as [string, AudioGen]),
    ),
  ),
  'sfx.paper': (rng) => {
    const tr = new Track(0.35);
    tr.mix(filtered(noise(0.3, rng, { attack: 0.03, decay: 0.12 }), 1500, 7000), 0, 0.6);
    return tr.normalize(0.5).fadeEdges(0.01, 0.05);
  },
  'sfx.paper_slide': (rng) => {
    const tr = new Track(0.25);
    tr.mix(filtered(noise(0.22, rng, { attack: 0.05, decay: 0.1 }), 800, 4000), 0, 0.5);
    return tr.normalize(0.4).fadeEdges(0.01, 0.05);
  },
  'sfx.page_turn': (rng) => {
    const tr = new Track(0.45);
    tr.mix(filtered(noise(0.4, rng, { attack: 0.08, decay: 0.15 }), 1000, 6000), 0, 0.6);
    return tr.normalize(0.5).fadeEdges(0.01, 0.05);
  },
  'sfx.typewriter_key': (rng) => {
    const tr = new Track(0.12);
    tr.mix(filtered(noise(0.03, rng, { decay: 0.008 }), 1500, 8000), 0, 0.8);
    tr.mix(tone(180, 0.06, { decay: 0.015 }), 0, 0.4);
    return tr.normalize(0.7).fadeEdges(0.0005, 0.02);
  },
  'sfx.typewriter_bell': () => {
    const tr = new Track(1);
    tr.mix(tone(2093, 0.9, { decay: 0.35, harmonics: [[1, 1], [2.76, 0.4], [5.4, 0.2]] }), 0, 0.6);
    return tr.normalize(0.6).fadeEdges(0.001, 0.1);
  },
  'sfx.terminal_key': (rng) => {
    const tr = new Track(0.08);
    tr.mix(filtered(noise(0.02, rng, { decay: 0.005 }), 2000, 9000), 0, 0.6);
    return tr.normalize(0.5).fadeEdges(0.0005, 0.01);
  },
  'sfx.terminal_print': (rng) => {
    const tr = new Track(1.4);
    for (let i = 0; i < 22; i++) tr.mix(filtered(noise(0.03, rng, { decay: 0.01 }), 1200, 5000), 0.05 + i * 0.055, 0.5);
    tr.mix(tone(120, 1.3, { wave: 'square', attack: 0.05, release: 0.1 }), 0, 0.03);
    return tr.normalize(0.5).fadeEdges(0.005, 0.05);
  },
  'sfx.tube_whoosh': (rng) => {
    const tr = new Track(1.2);
    const n = noise(1.1, rng, { attack: 0.35, decay: 0.5 });
    tr.mix(filtered(n, 300, 2500), 0, 0.8);
    tr.mix(tone(90, 0.15, { decay: 0.05 }), 1.0, 0.6);
    return tr.normalize(0.7).fadeEdges(0.005, 0.05);
  },
  'sfx.phone_ring': () => {
    const tr = new Track(2.2);
    for (const start of [0, 0.45]) {
      for (let k = 0; k < 16; k++) {
        tr.mix(tone(k % 2 ? 1150 : 1220, 0.025, { harmonics: [[1, 1], [2.1, 0.4]] }), start + k * 0.025, 0.4);
      }
    }
    return tr.normalize(0.6).fadeEdges(0.002, 0.05);
  },
  'sfx.phone_pickup': (rng) => {
    const tr = new Track(0.3);
    tr.mix(filtered(noise(0.1, rng, { decay: 0.03 }), 300, 3000), 0, 0.6);
    tr.mix(tone(260, 0.12, { decay: 0.04 }), 0.02, 0.5);
    return tr.normalize(0.6).fadeEdges(0.001, 0.03);
  },
  'sfx.bell_shift': () => {
    const tr = new Track(3);
    for (const [at, f] of [[0, 659], [0.5, 523]] as [number, number][]) {
      tr.mix(tone(f, 2.4, { decay: 0.9, harmonics: [[1, 1], [2, 0.5], [2.76, 0.3], [5.4, 0.15]] }), at, 0.5);
    }
    return tr.room(0.3, 1.8).normalize(0.6).fadeEdges(0.001, 0.3);
  },
  'sfx.clock_tick': (rng) => {
    const tr = new Track(0.1);
    tr.mix(filtered(noise(0.015, rng, { decay: 0.004 }), 2500, 9000), 0, 0.5);
    return tr.normalize(0.35).fadeEdges(0.0005, 0.01);
  },
  'sfx.door': (rng) => {
    const tr = new Track(0.9);
    tr.mix(tone(140, 0.5, { wave: 'saw', attack: 0.05, decay: 0.2, vibrato: 0.5, vibratoRate: 18 }), 0, 0.15);
    tr.mix(filtered(noise(0.15, rng, { decay: 0.04 }), 80, 900), 0.55, 0.8);
    return tr.normalize(0.6).fadeEdges(0.005, 0.05);
  },
  'sfx.footsteps': (rng) => {
    const tr = new Track(1.6);
    for (let i = 0; i < 4; i++) tr.mix(filtered(noise(0.06, rng, { decay: 0.02 }), 200, 1800), i * 0.38, 0.6);
    return tr.normalize(0.5).fadeEdges(0.002, 0.05);
  },
  'sfx.kiosk_beep': () => {
    const tr = new Track(0.25);
    tr.mix(tone(880, 0.08, { wave: 'square', release: 0.02 }), 0, 0.2);
    tr.mix(tone(1320, 0.1, { wave: 'square', release: 0.03 }), 0.09, 0.2);
    tr.lowpass(3000);
    return tr.normalize(0.4).fadeEdges(0.001, 0.02);
  },
  'sfx.pin': (rng) => {
    const tr = new Track(0.15);
    tr.mix(filtered(noise(0.02, rng, { decay: 0.006 }), 500, 3000), 0, 0.7);
    tr.mix(tone(1600, 0.05, { decay: 0.02 }), 0, 0.2);
    return tr.normalize(0.5).fadeEdges(0.0005, 0.02);
  },
  'sfx.string': (rng) => {
    const tr = new Track(0.4);
    tr.mix(filtered(noise(0.35, rng, { attack: 0.02, decay: 0.15 }), 2000, 8000), 0, 0.3);
    tr.mix(tone(330, 0.3, { wave: 'tri', decay: 0.1, pitchDrop: -3 }), 0, 0.15);
    return tr.normalize(0.4).fadeEdges(0.001, 0.05);
  },
  'sfx.confirm': () => {
    // Three soft music-box notes: the batch-of-three confirmation.
    const tr = new Track(2.4);
    [74, 78, 81].forEach((m, i) => tr.mix(musicBoxNote(m, 1.8), i * 0.22, 0.5));
    return tr.room(0.3, 1.2).normalize(0.6).fadeEdges(0.001, 0.3);
  },
  'sfx.wrong': () => {
    const tr = new Track(0.4);
    tr.mix(tone(150, 0.35, { wave: 'square', attack: 0.01, decay: 0.15 }), 0, 0.3);
    tr.lowpass(900);
    return tr.normalize(0.4).fadeEdges(0.002, 0.05);
  },
  'sfx.coin': () => {
    const tr = new Track(0.6);
    tr.mix(tone(2400, 0.5, { decay: 0.12, harmonics: [[1, 1], [2.7, 0.4]] }), 0, 0.4);
    tr.mix(tone(3100, 0.4, { decay: 0.1 }), 0.08, 0.3);
    return tr.normalize(0.5).fadeEdges(0.001, 0.05);
  },
  'sfx.drawer_open': (rng) => {
    const tr = new Track(0.6);
    tr.mix(filtered(noise(0.45, rng, { attack: 0.05, decay: 0.2 }), 150, 1200), 0, 0.6);
    tr.mix(tone(110, 0.1, { decay: 0.03 }), 0.45, 0.4);
    return tr.normalize(0.5).fadeEdges(0.002, 0.05);
  },
  'sfx.drawer_close': (rng) => {
    const tr = new Track(0.4);
    tr.mix(filtered(noise(0.2, rng, { attack: 0.02, decay: 0.08 }), 150, 1200), 0, 0.5);
    tr.mix(tone(90, 0.12, { decay: 0.04 }), 0.18, 0.7);
    return tr.normalize(0.55).fadeEdges(0.002, 0.05);
  },
  'sfx.keypad': () => {
    const tr = new Track(0.12);
    tr.mix(tone(1400, 0.08, { wave: 'square', release: 0.02 }), 0, 0.2);
    tr.lowpass(4000);
    return tr.normalize(0.35).fadeEdges(0.001, 0.01);
  },
  'sfx.uv_hum': (rng) => {
    const tr = new Track(2);
    tr.mix(tone(120, 2, { wave: 'saw', attack: 0.1, release: 0.1 }), 0, 0.1);
    tr.mix(filtered(noise(2, rng), 3000, 8000), 0, 0.02);
    tr.lowpass(1200);
    return tr.normalize(0.3).loopify(0.2);
  },
  'sfx.music_box_wind': (rng) => {
    const tr = new Track(1.2);
    for (let i = 0; i < 9; i++) tr.mix(filtered(noise(0.03, rng, { decay: 0.008 }), 1000, 5000), i * 0.12, 0.5);
    return tr.normalize(0.4).fadeEdges(0.002, 0.05);
  },
  'sfx.match': (rng) => {
    const tr = new Track(1);
    tr.mix(filtered(noise(0.12, rng, { decay: 0.04 }), 1500, 8000), 0, 0.8);
    tr.mix(filtered(noise(0.8, rng, { attack: 0.05, decay: 0.4 }), 200, 1500), 0.1, 0.3);
    return tr.normalize(0.5).fadeEdges(0.002, 0.1);
  },
  'sfx.cart': (rng) => {
    const tr = new Track(3);
    for (let i = 0; i < 12; i++) tr.mix(filtered(noise(0.08, rng, { decay: 0.03 }), 100, 900), i * 0.25, 0.4);
    tr.mix(filtered(noise(3, rng), 60, 300), 0, 0.2);
    return tr.normalize(0.5).fadeEdges(0.1, 0.4);
  },
  'sfx.gate': (rng) => {
    const tr = new Track(2);
    tr.mix(tone(95, 1.6, { wave: 'saw', attack: 0.2, decay: 0.8, vibrato: 1.2, vibratoRate: 9 }), 0, 0.2);
    tr.mix(filtered(noise(0.2, rng, { decay: 0.06 }), 100, 1200), 1.5, 0.8);
    tr.lowpass(1500);
    return tr.normalize(0.6).fadeEdges(0.01, 0.1);
  },
};

/** Unused helpers kept for future generators. */
export const _helpers = { scale };
