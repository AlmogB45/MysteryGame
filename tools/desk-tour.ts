/**
 * Desk tour: opens the Desk on a list of days in a real browser and screenshots it in its usual states
 * (first petitioner, the Handbook, the terminal, the lamp, the drawer, the contest card), for looking at
 * by eye. Pair with `npm run audit:ui`, which flags text faults automatically.
 *
 *   npm run dev   (in another terminal; or pass a URL)
 *   npx tsx tools/desk-tour.ts [url] [--days 1,5,12] [--out dir] [--scale 2]
 */
import { chromium, type Page } from 'playwright';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const args = process.argv.slice(2);
const opt = (n: string, d: string) => {
  const i = args.indexOf(n);
  return i >= 0 && args[i + 1] ? (args[i + 1] as string) : d;
};
const url = args.find((a) => a.startsWith('http')) ?? 'http://localhost:5173';
const days = opt('--days', '1,4,9,13,17,20,25,29,33,37')
  .split(',')
  .map(Number);
const out = opt('--out', join('screenshots', 'tour'));
const scale = Number(opt('--scale', '2'));
const scenes = opt('--scenes', 'Desk').split(',');


async function settle(page: Page, ms = 600): Promise<void> {
  await page.waitForTimeout(ms);
}

async function deskCall(page: Page, fn: string, ...a: unknown[]): Promise<unknown> {
  return page.evaluate(
    ([f, args]) => {
      const d = window.__ledger!.game.scene.getScene('Desk') as unknown as Record<string, (...x: unknown[]) => unknown>;
      return d[f as string]?.(...(args as unknown[]));
    },
    [fn, a] as const,
  );
}

async function main(): Promise<void> {
  mkdirSync(out, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 640 * scale, height: 360 * scale }, deviceScaleFactor: 1 });
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript(() => localStorage.setItem('ledger.settings', JSON.stringify({ tutorials: false })));
  await page.goto(url);
  await page.waitForFunction(() => !!window.__ledger, undefined, { timeout: 60000 });
  await page.waitForFunction(() => window.__ledger!.activeScenes().includes('Title'), undefined, { timeout: 60000 });
  const shot = (n: string) => page.locator('canvas').screenshot({ path: join(out, `${n}.png`) });
  for (const day of days) {
    for (const scene of scenes) {
      await page.evaluate(
        ([d, sc]) => {
          window.__ledger!.newDebugSession('TOUR' + d);
          (window.__ledger!.services.session! as unknown as { debugJumpToDay(d: number, sc: string): void }).debugJumpToDay(d as number, sc as string);
          window.__ledger!.goto(sc as string);
        },
        [day, scene] as const,
      );
      await page.waitForFunction((k) => window.__ledger!.activeScenes().includes(k), scene, { timeout: 30000 }).catch(() => undefined);
      await settle(page, 1500);
      const tag = `d${String(day).padStart(2, '0')}-${scene.toLowerCase()}`;
      if (scene !== 'Desk') {
        await shot(tag);
        continue;
      }
      for (let i = 0; i < 6; i++) {
        await deskCall(page, 'testDismissDialogue');
        await settle(page, 150);
      }
      await deskCall(page, 'testCallNext');
      await settle(page, 2600);
      for (let i = 0; i < 4; i++) {
        await deskCall(page, 'testDismissDialogue');
        await settle(page, 120);
      }
      await shot(`${tag}-1-case`);
      await deskCall(page, 'testCompare', true);
      await settle(page, 400);
      await shot(`${tag}-2-compare`);
      await deskCall(page, 'testCompare', false);
      await deskCall(page, 'testOpen', 'rulebook');
      await settle(page, 700);
      await shot(`${tag}-3-handbook`);
      await deskCall(page, 'testCloseOverlay');
      await deskCall(page, 'testOpen', 'terminal');
      await settle(page, 700);
      await shot(`${tag}-4-terminal`);
      await deskCall(page, 'testCloseOverlay');
      await settle(page, 300);
    }
  }
  console.log(errors.length ? `page errors:\n${errors.join('\n')}` : 'no page errors');
  await browser.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
