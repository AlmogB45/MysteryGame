import type { Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';

export const SHOT_DIR = 'screenshots';

export async function boot(page: Page, query = ''): Promise<void> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  (page as Page & { __errors?: string[] }).__errors = errors;
  // Coach marks are tested on their own (tutorial.spec.ts); elsewhere they would sit over the screenshots.
  if (!query.includes('tutorials')) await page.addInitScript(() => localStorage.setItem('ledger.settings', JSON.stringify({ tutorials: false })));
  await page.goto('/' + query.replace(/[?&]tutorials\b/, ''));
  await page.waitForFunction(() => !!window.__ledger, undefined, { timeout: 60000 });
}

export async function waitForScene(page: Page, key: string, timeout = 30000): Promise<void> {
  await page.waitForFunction((k) => window.__ledger?.activeScenes().includes(k), key, { timeout });
  await page.waitForTimeout(400);
}

export async function shot(page: Page, name: string): Promise<void> {
  mkdirSync(SHOT_DIR, { recursive: true });
  await page.locator('canvas').screenshot({ path: `${SHOT_DIR}/${name}.png` });
}

export function pageErrors(page: Page): string[] {
  return (page as Page & { __errors?: string[] }).__errors ?? [];
}
