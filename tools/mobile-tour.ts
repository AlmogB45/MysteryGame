/**
 * Mobile tour: opens the game in WebKit (Safari's engine) as an iPhone and an iPad, in landscape, with touch,
 * and screenshots the whole screen (not just the canvas) in the main scenes, for looking at by eye.
 *
 *   npm run dev   (in another terminal; or pass a URL)
 *   npx tsx tools/mobile-tour.ts [url] [--devices "iPhone 14 Pro Max landscape,iPad Pro 11 landscape"] [--days 1,11,33]
 */
import { webkit, devices, type Page } from 'playwright';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const args = process.argv.slice(2);
const opt = (n: string, d: string) => {
  const i = args.indexOf(n);
  return i >= 0 && args[i + 1] ? (args[i + 1] as string) : d;
};
const url = args.find((a) => a.startsWith('http')) ?? 'http://localhost:5173';
const devs = opt('--devices', 'iPhone 14 Pro Max landscape,iPad Pro 11 landscape').split(',');
const days = opt('--days', '1,12').split(',').map(Number);
const scenes = opt('--scenes', 'Home,Desk,Evening,Pinboard').split(',');
const out = opt('--out', join('screenshots', 'mobile'));

async function main(): Promise<void> {
  mkdirSync(out, { recursive: true });
  const browser = await webkit.launch();
  for (const name of devs) {
    const dev = devices[name];
    if (!dev) throw new Error(`no device "${name}"`);
    const ctx = await browser.newContext({ ...dev });
    const page: Page = await ctx.newPage();
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    await page.addInitScript(() => localStorage.setItem('ledger.settings', JSON.stringify({ tutorials: false })));
    await page.goto(url);
    await page.waitForFunction(() => !!window.__ledger, undefined, { timeout: 60000 });
    await page.waitForFunction(() => window.__ledger!.activeScenes().includes('Title'), undefined, { timeout: 60000 });
    await page.waitForTimeout(800);
    const tag = name.replace(/\s+/g, '-');
    const shot = (n: string) => page.screenshot({ path: join(out, `${tag}-${n}.png`) });
    await shot('title');
    const info = await page.evaluate(() => {
      const c = document.querySelector('canvas')!;
      return { win: [innerWidth, innerHeight, devicePixelRatio], canvas: [c.width, c.height], css: [c.style.width, c.style.height] };
    });
    console.log(name, JSON.stringify(info));
    for (const day of days) {
      for (const scene of scenes) {
        await page.evaluate(
          ([d, sc]) => {
            window.__ledger!.newDebugSession('MOBILE' + d);
            (window.__ledger!.services.session! as unknown as { debugJumpToDay(d: number, sc: string): void }).debugJumpToDay(d as number, sc as string);
            window.__ledger!.goto(sc as string);
          },
          [day, scene] as const,
        );
        await page.waitForTimeout(2500);
        await shot(`d${day}-${scene}`);
      }
    }
    if (errors.length) console.log('  errors:', errors.slice(0, 5));
    await ctx.close();
  }
  await browser.close();
}

void main();
