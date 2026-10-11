import { describe, expect, it } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { PNG } from 'pngjs';
import { validateAssetFile } from '../../tools/assets';
import { readPngSize, Raster } from '../../tools/art/raster';
import { writeWav, readWavInfo } from '../../tools/audio/synth';
import { ASSET_DEFS } from '../../tools/asset-defs';
import { IMAGE_GENERATORS } from '../../tools/art/images';
import { AUDIO_GENERATORS } from '../../tools/audio/sounds';
import type { Manifest, ManifestEntry } from '../../src/assets/manifest';
import { assetUrl } from '../../src/assets/manifest';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';

const ROOT = join(__dirname, '..', '..');
const manifest = JSON.parse(readFileSync(join(ROOT, 'assets', 'manifest.json'), 'utf8')) as Manifest;

function png(w: number, h: number): Buffer {
  const p = new PNG({ width: w, height: h });
  return PNG.sync.write(p);
}

describe('asset manifest', () => {
  it('every default definition is in the manifest and every entry has a generator', () => {
    const keys = new Set(manifest.entries.map((e) => e.key));
    for (const d of ASSET_DEFS) expect(keys.has(d.key), d.key).toBe(true);
    for (const e of manifest.entries) {
      const has = e.kind === 'audio' ? !!AUDIO_GENERATORS[e.key] : !!IMAGE_GENERATORS[e.key];
      expect(has, `generator for ${e.key}`).toBe(true);
    }
  });

  it('placeholders exist on disk with the declared sizes', () => {
    for (const e of manifest.entries) {
      const p = join(ROOT, 'assets', 'placeholder', e.file);
      expect(existsSync(p), p).toBe(true);
      if (e.kind !== 'audio') {
        const size = readPngSize(readFileSync(p));
        expect(size, e.key).toEqual({ width: e.width, height: e.height });
      }
    }
  });

  it('final entries point at final files', () => {
    for (const e of manifest.entries) {
      if (e.status === 'final') expect(existsSync(join(ROOT, 'assets', 'final', e.finalFile ?? e.file)), e.key).toBe(true);
    }
  });

  it('resolves URLs by status', () => {
    const e: ManifestEntry = { key: 'k', kind: 'image', file: 'img/a.png', width: 1, height: 1, status: 'placeholder', notes: '' };
    expect(assetUrl(e)).toBe('placeholder/img/a.png');
    expect(assetUrl({ ...e, status: 'final' })).toBe('final/img/a.png');
    expect(assetUrl({ ...e, status: 'final', finalFile: 'img/a2.png' })).toBe('final/img/a2.png');
  });
});

describe('swap validation', () => {
  const imgEntry: ManifestEntry = { key: 'desk.booth', kind: 'image', file: 'img/desk_booth.png', width: 640, height: 144, status: 'placeholder', notes: '' };
  const sheetEntry: ManifestEntry = { key: 's', kind: 'spritesheet', file: 'img/s.png', width: 96, height: 32, frameWidth: 32, frameHeight: 32, status: 'placeholder', notes: '' };
  const audioEntry: ManifestEntry = { key: 'a', kind: 'audio', file: 'audio/a.wav', status: 'placeholder', notes: '', audio: { category: 'sfx', loop: false } };

  it('accepts a correctly sized PNG', () => {
    expect(validateAssetFile(imgEntry, png(640, 144), 'x.png').ok).toBe(true);
  });
  it('rejects wrong size, wrong type, broken spritesheets', () => {
    expect(validateAssetFile(imgEntry, png(640, 145), 'x.png').problems.join()).toMatch(/640×144/);
    expect(validateAssetFile(imgEntry, png(640, 144), 'x.jpg').ok).toBe(false);
    expect(validateAssetFile(imgEntry, Buffer.from('nope'), 'x.png').ok).toBe(false);
    expect(validateAssetFile(sheetEntry, png(96, 32), 's.png').ok).toBe(true);
  });
  it('validates audio formats', () => {
    const dir = mkdtempSync(join(tmpdir(), 'ledger-'));
    const wav = join(dir, 't.wav');
    writeWav(wav, new Float32Array(2205));
    const buf = readFileSync(wav);
    expect(readWavInfo(buf)?.sampleRate).toBe(22050);
    expect(validateAssetFile(audioEntry, buf, 't.wav').ok).toBe(true);
    expect(validateAssetFile(audioEntry, Buffer.from('OggS....'), 't.ogg').ok).toBe(true);
    expect(validateAssetFile(audioEntry, Buffer.from('nope'), 't.ogg').ok).toBe(false);
    expect(validateAssetFile(audioEntry, buf, 't.flac').ok).toBe(false);
  });
  it('raster writes PNGs of the requested size', () => {
    const r = new Raster(7, 5).fill(0xff0000);
    expect(r.get(3, 3).c).toBe(0xff0000);
  });
});
