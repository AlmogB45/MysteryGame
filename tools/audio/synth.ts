/**
 * Offline synthesis for placeholder audio. Mono, 22.05 kHz, 16-bit WAV.
 * Deliberately simple: oscillators, envelopes, one-pole filters, a feedback-delay "room".
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { Rng } from '../../src/sim/rng/rng';

export const SR = 22050;

export class Track {
  readonly buf: Float32Array;
  constructor(readonly seconds: number) {
    this.buf = new Float32Array(Math.ceil(seconds * SR));
  }
  get length(): number {
    return this.buf.length;
  }
  add(i: number, v: number): void {
    if (i >= 0 && i < this.buf.length) this.buf[i] = (this.buf[i] as number) + v;
  }
  /** Mix another buffer in at a time offset (seconds). */
  mix(src: Float32Array, at: number, gain = 1, wrap = false): void {
    const off = Math.floor(at * SR);
    for (let i = 0; i < src.length; i++) {
      let j = off + i;
      if (wrap) j %= this.buf.length;
      this.add(j, (src[i] as number) * gain);
    }
  }
  gain(g: number): this {
    for (let i = 0; i < this.buf.length; i++) this.buf[i] = (this.buf[i] as number) * g;
    return this;
  }
  normalize(peak = 0.85): this {
    let m = 0;
    for (const v of this.buf) m = Math.max(m, Math.abs(v));
    if (m > 0) this.gain(peak / m);
    return this;
  }
  /** Short fades to avoid clicks (or a crossfade-friendly loop seam). */
  fadeEdges(inSec = 0.01, outSec = 0.02): this {
    const fi = Math.floor(inSec * SR),
      fo = Math.floor(outSec * SR);
    for (let i = 0; i < fi && i < this.buf.length; i++) this.buf[i] = (this.buf[i] as number) * (i / fi);
    for (let i = 0; i < fo && i < this.buf.length; i++) {
      const k = this.buf.length - 1 - i;
      this.buf[k] = (this.buf[k] as number) * (i / fo);
    }
    return this;
  }
  lowpass(cutoff: number): this {
    lowpassInPlace(this.buf, cutoff);
    return this;
  }
  highpass(cutoff: number): this {
    highpassInPlace(this.buf, cutoff);
    return this;
  }
  /** Simple room: a few feedback delays. */
  room(mixAmt = 0.25, size = 1): this {
    const delays = [0.029, 0.037, 0.041, 0.053].map((d) => Math.floor(d * size * SR));
    const out = new Float32Array(this.buf.length);
    for (const d of delays) {
      const line = new Float32Array(this.buf.length);
      for (let i = 0; i < this.buf.length; i++) {
        const fb = i >= d ? (line[i - d] as number) * 0.62 : 0;
        line[i] = (this.buf[i] as number) + fb;
        out[i] = (out[i] as number) + (i >= d ? (line[i - d] as number) : 0);
      }
    }
    lowpassInPlace(out, 3500);
    for (let i = 0; i < this.buf.length; i++)
      this.buf[i] = (this.buf[i] as number) * (1 - mixAmt) + ((out[i] as number) / delays.length) * mixAmt;
    return this;
  }
  /** Make the end flow into the start: crossfade tail over head (for loops). */
  loopify(xfadeSec = 0.5): Track {
    const n = Math.floor(xfadeSec * SR);
    const len = this.buf.length;
    for (let i = 0; i < n; i++) {
      const t = i / n;
      const tail = this.buf[len - n + i] as number;
      this.buf[i] = (this.buf[i] as number) * t + tail * (1 - t);
    }
    const trimmed = this.buf.slice(0, len - n);
    const t2 = new Track(trimmed.length / SR);
    t2.buf.set(trimmed.subarray(0, t2.buf.length));
    return t2;
  }
  writeWav(path: string): void {
    writeWav(path, this.buf);
  }
}

export function lowpassInPlace(buf: Float32Array, cutoff: number): void {
  const rc = 1 / (2 * Math.PI * cutoff);
  const a = 1 / SR / (rc + 1 / SR);
  let y = 0;
  for (let i = 0; i < buf.length; i++) {
    y += a * ((buf[i] as number) - y);
    buf[i] = y;
  }
}

export function highpassInPlace(buf: Float32Array, cutoff: number): void {
  const rc = 1 / (2 * Math.PI * cutoff);
  const a = rc / (rc + 1 / SR);
  let prevX = 0,
    prevY = 0;
  for (let i = 0; i < buf.length; i++) {
    const x = buf[i] as number;
    const y = a * (prevY + x - prevX);
    buf[i] = y;
    prevX = x;
    prevY = y;
  }
}

export const midiToHz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

type Wave = 'sine' | 'tri' | 'square' | 'saw';
function osc(wave: Wave, phase: number): number {
  const p = phase - Math.floor(phase);
  switch (wave) {
    case 'sine':
      return Math.sin(2 * Math.PI * p);
    case 'tri':
      return 4 * Math.abs(p - 0.5) - 1;
    case 'square':
      return p < 0.5 ? 1 : -1;
    case 'saw':
      return 2 * p - 1;
  }
}

export interface ToneOpts {
  wave?: Wave;
  attack?: number;
  decay?: number; // exponential decay time constant (s); 0 = sustain
  release?: number;
  vibrato?: number; // depth in semitones
  vibratoRate?: number;
  detune?: number; // cents
  harmonics?: [number, number][]; // [multiple, gain]
  pitchDrop?: number; // semitones over duration
}

/** A single synthesized note. */
export function tone(freq: number, dur: number, o: ToneOpts = {}): Float32Array {
  const n = Math.floor(dur * SR);
  const out = new Float32Array(n);
  const wave = o.wave ?? 'sine';
  const atk = o.attack ?? 0.005;
  const rel = o.release ?? 0.05;
  const harm = o.harmonics ?? [[1, 1]];
  const det = Math.pow(2, (o.detune ?? 0) / 1200);
  const phases = harm.map(() => 0);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    let env = t < atk ? t / atk : 1;
    if (o.decay && o.decay > 0) env *= Math.exp(-(t - Math.min(t, atk)) / o.decay);
    if (t > dur - rel) env *= Math.max(0, (dur - t) / rel);
    const vib = o.vibrato ? Math.pow(2, (o.vibrato * Math.sin(2 * Math.PI * (o.vibratoRate ?? 5) * t)) / 12) : 1;
    const drop = o.pitchDrop ? Math.pow(2, (-o.pitchDrop * (t / dur)) / 12) : 1;
    let v = 0;
    harm.forEach(([mult, g], k) => {
      phases[k] = (phases[k] as number) + (freq * det * vib * drop * mult) / SR;
      v += osc(wave, phases[k] as number) * g;
    });
    out[i] = v * env;
  }
  return out;
}

export function noise(dur: number, rng: Rng, o: { attack?: number; decay?: number; release?: number } = {}): Float32Array {
  const n = Math.floor(dur * SR);
  const out = new Float32Array(n);
  const atk = o.attack ?? 0.002;
  const rel = o.release ?? 0.02;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    let env = t < atk ? t / atk : 1;
    if (o.decay) env *= Math.exp(-t / o.decay);
    if (t > dur - rel) env *= Math.max(0, (dur - t) / rel);
    out[i] = (rng.next() * 2 - 1) * env;
  }
  return out;
}

export function filtered(buf: Float32Array, lo?: number, hi?: number): Float32Array {
  const b = new Float32Array(buf);
  if (hi) lowpassInPlace(b, hi);
  if (lo) highpassInPlace(b, lo);
  return b;
}

export function scale(buf: Float32Array, g: number): Float32Array {
  const b = new Float32Array(buf.length);
  for (let i = 0; i < buf.length; i++) b[i] = (buf[i] as number) * g;
  return b;
}

/** The music-box timbre: bright partials with a bell decay. */
export function musicBoxNote(midi: number, dur: number, detuneCents = 0): Float32Array {
  return tone(midiToHz(midi), dur, {
    wave: 'sine',
    attack: 0.002,
    decay: 0.9,
    release: 0.08,
    detune: detuneCents,
    harmonics: [
      [1, 1],
      [2, 0.25],
      [3.01, 0.12],
      [5.4, 0.05],
    ],
  });
}

export function writeWav(path: string, samples: Float32Array, sampleRate = SR): void {
  const n = samples.length;
  const buf = Buffer.alloc(44 + n * 2);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + n * 2, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20); // PCM
  buf.writeUInt16LE(1, 22); // mono
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) {
    const v = Math.max(-1, Math.min(1, samples[i] as number));
    buf.writeInt16LE(Math.round(v * 32767), 44 + i * 2);
  }
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, buf);
}

export function readWavInfo(buf: Buffer): { sampleRate: number; channels: number; bits: number; seconds: number } | null {
  if (buf.length < 44 || buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WAVE') return null;
  // Walk chunks to find fmt and data.
  let off = 12;
  let sampleRate = 0,
    channels = 0,
    bits = 0,
    dataLen = 0;
  while (off + 8 <= buf.length) {
    const id = buf.toString('ascii', off, off + 4);
    const size = buf.readUInt32LE(off + 4);
    if (id === 'fmt ') {
      channels = buf.readUInt16LE(off + 10);
      sampleRate = buf.readUInt32LE(off + 12);
      bits = buf.readUInt16LE(off + 22);
    } else if (id === 'data') {
      dataLen = size;
    }
    off += 8 + size + (size % 2);
  }
  if (!sampleRate) return null;
  return { sampleRate, channels, bits, seconds: dataLen / (sampleRate * channels * (bits / 8)) };
}
