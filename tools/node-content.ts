/** fs-based content source for Node tools (tsx has no import.meta.glob). */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

export const ROOT = join(import.meta.dirname, '..');

function walk(dir: string, out: string[]): void {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (name.endsWith('.yaml')) out.push(p);
  }
}

export function nodeContentFiles(): Record<string, string> {
  const files: string[] = [];
  walk(join(ROOT, 'content'), files);
  const out: Record<string, string> = {};
  for (const f of files) out[relative(ROOT, f).split(sep).join('/')] = readFileSync(f, 'utf8');
  return out;
}
