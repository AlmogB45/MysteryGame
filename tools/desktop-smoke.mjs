// Boots the desktop build headlessly-ish and fails if the game doesn't start. Used by `npm run desktop:smoke`.
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const electron = require('electron');
const r = spawnSync(electron, ['.'], { env: { ...process.env, LEDGER_SMOKE: '1' }, encoding: 'utf8' });
const line = (r.stdout || '').split('
').find((l) => l.includes('booted'));
console.log(line ?? r.stdout);
process.exit(r.status ?? 1);
