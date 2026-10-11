/**
 * Generates placeholder art + audio for every manifest entry into assets/placeholder/.
 * Merges tools/asset-defs.ts into assets/manifest.json first (new keys added as placeholders;
 * existing entries keep their status and sizes). Never writes into assets/final/.
 *   npm run assets:gen            all assets
 *   npm run assets:gen -- bg.title desk.booth   only these keys
 */
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { Rng } from '../src/sim/rng/rng';
import type { Manifest, ManifestEntry } from '../src/assets/manifest';
import { ASSET_DEFS } from './asset-defs';
import { IMAGE_GENERATORS, fallbackImage } from './art/images';
import { AUDIO_GENERATORS } from './audio/sounds';
import { Track } from './audio/synth';
import { ROOT } from './node-content';

const MANIFEST = join(ROOT, 'assets', 'manifest.json');

export function loadManifest(): Manifest {
  if (!existsSync(MANIFEST)) return { version: 1, entries: [] };
  return JSON.parse(readFileSync(MANIFEST, 'utf8')) as Manifest;
}

export function saveManifest(m: Manifest): void {
  m.entries.sort((a, b) => a.key.localeCompare(b.key));
  writeFileSync(MANIFEST, JSON.stringify(m, null, 2) + '\n');
}

export function mergeDefs(m: Manifest): { added: string[] } {
  const byKey = new Map(m.entries.map((e) => [e.key, e]));
  const added: string[] = [];
  for (const def of ASSET_DEFS) {
    const existing = byKey.get(def.key);
    if (!existing) {
      const entry: ManifestEntry = { ...def, status: 'placeholder' };
      m.entries.push(entry);
      byKey.set(def.key, entry);
      added.push(def.key);
    } else {
      // Keep status and sizes; refresh descriptive fields.
      existing.notes = def.notes;
      existing.kind = def.kind;
      if (def.audio) existing.audio = def.audio;
    }
  }
  return { added };
}

function main() {
  const only = process.argv.slice(2).filter((a) => !a.startsWith('--'));
  const m = loadManifest();
  const { added } = mergeDefs(m);
  saveManifest(m);
  if (added.length) console.log(`Manifest: added ${added.length} new entries.`);

  let images = 0,
    sounds = 0;
  const t0 = Date.now();
  for (const e of m.entries) {
    if (only.length && !only.includes(e.key)) continue;
    const out = join(ROOT, 'assets', 'placeholder', e.file);
    const rng = new Rng(`asset/${e.key}`);
    if (e.kind === 'audio') {
      const gen = AUDIO_GENERATORS[e.key];
      const track = gen ? gen(rng) : new Track(0.1);
      track.writeWav(out);
      sounds++;
    } else {
      const w = e.width ?? 16,
        h = e.height ?? 16;
      const gen = IMAGE_GENERATORS[e.key] ?? fallbackImage;
      const r = gen(w, h, rng);
      if (r.w !== w || r.h !== h) throw new Error(`${e.key}: generator drew ${r.w}×${r.h}, manifest wants ${w}×${h}`);
      r.writePng(out);
      images++;
      if (!IMAGE_GENERATORS[e.key]) console.warn(`  (no generator for ${e.key}; wrote neutral placeholder)`);
    }
  }
  mkdirSync(join(ROOT, 'assets', 'final'), { recursive: true });
  console.log(`Generated ${images} images and ${sounds} sounds in ${((Date.now() - t0) / 1000).toFixed(1)}s.`);
}

if (process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('tools/gen-assets.ts')) main();
