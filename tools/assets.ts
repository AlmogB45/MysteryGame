/**
 * Asset swap workflow (see docs/ART_AUDIO.md §3).
 *   npm run assets:status
 *   npm run assets:swap -- <key> <file>        validate + install a final asset
 *   npm run assets:swap -- --dir <folder>      bulk: match files by manifest file name
 *   npm run assets:revert -- <key> [--delete]  back to the generated placeholder
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, unlinkSync } from 'node:fs';
import { basename, dirname, extname, join, relative, resolve, sep } from 'node:path';
import type { ManifestEntry } from '../src/assets/manifest';
import { readPngSize } from './art/raster';
import { readWavInfo } from './audio/synth';
import { loadManifest, saveManifest, mergeDefs } from './gen-assets';
import { ROOT } from './node-content';

export interface ValidationResult {
  ok: boolean;
  problems: string[];
  ext: string;
}

/** Validate a candidate final file against its manifest entry. Pure (reads the file only). */
export function validateAssetFile(entry: ManifestEntry, buf: Buffer, fileName: string): ValidationResult {
  const ext = extname(fileName).toLowerCase();
  const problems: string[] = [];
  if (entry.kind === 'image' || entry.kind === 'spritesheet') {
    if (ext !== '.png') problems.push(`expected a .png, got ${ext || 'no extension'}`);
    const size = readPngSize(buf);
    if (!size) problems.push('not a valid PNG file');
    else {
      if (size.width !== entry.width || size.height !== entry.height)
        problems.push(`size is ${size.width}×${size.height}, manifest requires ${entry.width}×${entry.height}`);
      if (entry.kind === 'spritesheet' && entry.frameWidth && entry.frameHeight) {
        if (size.width % entry.frameWidth !== 0 || size.height % entry.frameHeight !== 0)
          problems.push(`not divisible into ${entry.frameWidth}×${entry.frameHeight} frames`);
      }
    }
  } else if (entry.kind === 'audio') {
    if (!['.wav', '.ogg', '.mp3'].includes(ext)) problems.push(`expected .wav, .ogg or .mp3, got ${ext || 'no extension'}`);
    if (ext === '.wav') {
      const info = readWavInfo(buf);
      if (!info) problems.push('not a valid WAV file');
      else if (info.channels > 2) problems.push(`WAV has ${info.channels} channels (max 2)`);
      else if (info.sampleRate < 11025) problems.push(`WAV sample rate ${info.sampleRate} Hz is too low (min 11025)`);
    }
    if (ext === '.ogg' && buf.toString('ascii', 0, 4) !== 'OggS') problems.push('not a valid OGG file');
    if (ext === '.mp3' && !(buf.toString('ascii', 0, 3) === 'ID3' || ((buf[0] as number) === 0xff && ((buf[1] as number) & 0xe0) === 0xe0)))
      problems.push('not a valid MP3 file');
  }
  return { ok: problems.length === 0, problems, ext };
}

function finalPathFor(entry: ManifestEntry, ext: string): string {
  if (entry.kind !== 'audio') return entry.file;
  return entry.file.replace(/\.[a-z0-9]+$/i, ext);
}

function swap(key: string, file: string): boolean {
  const m = loadManifest();
  const entry = m.entries.find((e) => e.key === key);
  if (!entry) {
    console.error(`✗ Unknown key "${key}". Run npm run assets:status to list keys.`);
    return false;
  }
  const src = resolve(file);
  if (!existsSync(src)) {
    console.error(`✗ ${file} does not exist.`);
    return false;
  }
  const res = validateAssetFile(entry, readFileSync(src), src);
  if (!res.ok) {
    console.error(`✗ ${key} ← ${file}`);
    for (const p of res.problems) console.error(`    ${p}`);
    console.error('  Nothing changed.');
    return false;
  }
  const rel = finalPathFor(entry, res.ext);
  const dest = join(ROOT, 'assets', 'final', rel);
  mkdirSync(dirname(dest), { recursive: true });
  copyFileSync(src, dest);
  entry.status = 'final';
  entry.finalFile = rel;
  saveManifest(m);
  console.log(`✓ ${key} is now FINAL (assets/final/${rel}).`);
  return true;
}

function bulk(dir: string): void {
  const m = loadManifest();
  const files: string[] = [];
  const walk = (d: string) => {
    for (const n of readdirSync(d)) {
      const p = join(d, n);
      if (statSync(p).isDirectory()) walk(p);
      else files.push(p);
    }
  };
  walk(resolve(dir));
  let ok = 0,
    bad = 0,
    unmatched = 0;
  for (const f of files) {
    const stem = basename(f, extname(f));
    const entry = m.entries.find((e) => basename(e.file, extname(e.file)) === stem);
    if (!entry) {
      unmatched++;
      console.warn(`  ? ${relative(ROOT, f).split(sep).join('/')} matches no manifest file name`);
      continue;
    }
    if (swap(entry.key, f)) ok++;
    else bad++;
  }
  console.log(`Bulk swap: ${ok} installed, ${bad} rejected, ${unmatched} unmatched.`);
}

function revert(key: string, del: boolean): void {
  const m = loadManifest();
  const entry = m.entries.find((e) => e.key === key);
  if (!entry) {
    console.error(`✗ Unknown key "${key}".`);
    process.exitCode = 1;
    return;
  }
  if (del && entry.finalFile) {
    const p = join(ROOT, 'assets', 'final', entry.finalFile);
    if (existsSync(p)) unlinkSync(p);
  }
  entry.status = 'placeholder';
  delete entry.finalFile;
  saveManifest(m);
  console.log(`✓ ${key} reverted to placeholder${del ? ' (final file deleted)' : ''}.`);
}

function status(): void {
  const m = loadManifest();
  mergeDefs(m);
  const rows = m.entries.map((e) => {
    const size = e.kind === 'audio' ? `${e.audio?.category ?? ''}${e.audio?.loop ? ' loop' : ''}` : `${e.width}×${e.height}${e.frameWidth ? ` (${e.frameWidth}×${e.frameHeight} frames)` : ''}`;
    return [e.status === 'final' ? 'FINAL' : 'placeholder', e.key, e.kind, size, e.file];
  });
  const widths = [11, 28, 11, 26];
  for (const r of rows) console.log(r.map((c, i) => (i < widths.length ? String(c).padEnd(widths[i] as number) : c)).join(' '));
  const finals = m.entries.filter((e) => e.status === 'final').length;
  console.log(`\n${m.entries.length} assets: ${finals} final, ${m.entries.length - finals} placeholder.`);
}

function main() {
  const [cmd, ...args] = process.argv.slice(2);
  if (cmd === 'status') return status();
  if (cmd === 'swap') {
    const dirIdx = args.indexOf('--dir');
    if (dirIdx >= 0 && args[dirIdx + 1]) return bulk(args[dirIdx + 1] as string);
    const [key, file] = args;
    if (!key || !file) {
      console.error('Usage: npm run assets:swap -- <key> <file>   |   npm run assets:swap -- --dir <folder>');
      process.exitCode = 1;
      return;
    }
    if (!swap(key, file)) process.exitCode = 1;
    return;
  }
  if (cmd === 'revert') {
    const key = args.find((a) => !a.startsWith('--'));
    if (!key) {
      console.error('Usage: npm run assets:revert -- <key> [--delete]');
      process.exitCode = 1;
      return;
    }
    return revert(key, args.includes('--delete'));
  }
  console.error('Commands: status | swap | revert');
  process.exitCode = 1;
}

if (process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('tools/assets.ts')) main();
