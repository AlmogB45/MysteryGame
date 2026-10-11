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
  // Round 2: layered stamps — a deep thunk, the desk's wooden resonance, the paper's crunch.
  'sfx.stamp_record': (rng) => {
    const tr = new Track(0.6);
    tr.mix(tone(55, 0.4, { wave: 'sine', decay: 0.09, pitchDrop: 10 }), 0, 1);
    tr.mix(tone(110, 0.25, { wave: 'sine', decay: 0.05, pitchDrop: 6 }), 0.002, 0.35);
    tr.mix(filtered(noise(0.5, rng, { decay: 0.16 }), 90, 420), 0.004, 0.55); // wood
    tr.mix(filtered(noise(0.07, rng, { decay: 0.02 }), 1800, 6500), 0, 0.45); // paper
    return tr.room(0.18, 0.6).normalize(0.95).fadeEdges(0.001, 0.08);
  },
  'sfx.stamp_contest': (rng) => {
    const tr = new Track(0.6);
    tr.mix(tone(62, 0.35, { wave: 'sine', decay: 0.07, pitchDrop: 12 }), 0, 1);
    tr.mix(tone(180, 0.12, { wave: 'square', decay: 0.03, pitchDrop: 10 }), 0, 0.22); // a harsher edge
    tr.mix(filtered(noise(0.45, rng, { decay: 0.12 }), 110, 520), 0.003, 0.6);
    tr.mix(filtered(noise(0.1, rng, { decay: 0.03 }), 2200, 8000), 0, 0.7);
    return tr.room(0.15, 0.5).normalize(0.98).fadeEdges(0.001, 0.08);
  },
  'sfx.stamp_heron': (rng) => {
    // Heavier, wetter, with a ring that lingers: the stamp he was never meant to hold.
    const tr = new Track(1.4);
    tr.mix(tone(46, 0.6, { wave: 'sine', decay: 0.18, pitchDrop: 6 }), 0, 1);
    tr.mix(filtered(noise(0.6, rng, { decay: 0.2 }), 70, 300), 0.005, 0.6);
    tr.mix(filtered(noise(0.25, rng, { attack: 0.02, decay: 0.12 }), 400, 1600), 0.02, 0.35); // wet
    tr.mix(tone(587, 1.2, { wave: 'sine', decay: 0.9 }), 0.03, 0.12);
    tr.mix(tone(880, 1.0, { wave: 'sine', decay: 0.7 }), 0.03, 0.06);
    return tr.room(0.35, 1.2).normalize(0.95).fadeEdges(0.001, 0.2);
  },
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
