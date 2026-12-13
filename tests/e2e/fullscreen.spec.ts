import { test, expect, type Page } from '@playwright/test';
import { pageErrors } from './helpers';

/**
 * Fullscreen mode (Round 12, src/app/fullscreen.ts): the title's button really goes full screen where the
 * browser can (here Chromium); on an iPhone in Safari, which can't, it shows how (Add to Home Screen); from
 * the home screen it says the game is already full screen. The pause menu has the same button.
 */
async function toTitle(page: Page): Promise<void> {
  await page.addInitScript(() => localStorage.setItem('ledger.settings', JSON.stringify({ tutorials: false })));
  await page.goto('/');
  await page.waitForFunction(() => window.__ledger?.activeScenes().includes('Title'), undefined, { timeout: 60000 });
  await page.waitForTimeout(600);
}

/** The text of every visible Text in a scene. */
const texts = (page: Page, scene: string) =>
  page.evaluate((sc) => {
    const s = window.__ledger!.game.scene.getScene(sc) as unknown as Phaser.Scene;
    const out: string[] = [];
    const stack: Phaser.GameObjects.GameObject[] = [...s.children.list];
    while (stack.length) {
      const o = stack.pop()!;
      if (o instanceof Phaser.GameObjects.Container) stack.push(...o.list);
      if (o instanceof Phaser.GameObjects.Text && o.visible) out.push(o.text);
    }
    return out;
  }, scene);

async function click(page: Page, x: number, y: number): Promise<void> {
  const box = (await page.locator('canvas').boundingBox())!;
  await page.mouse.click(box.x + (x * box.width) / 640, box.y + (y * box.height) / 360);
  await page.waitForTimeout(500);
}

test('the title’s Full screen button goes full screen and back', async ({ page }) => {
  await toTitle(page);
  expect(await texts(page, 'Title')).toContain('FULL SCREEN');
  await click(page, 584, 16);
  expect(await page.evaluate(() => !!document.fullscreenElement)).toBe(true);
  expect(await texts(page, 'Title')).toContain('LEAVE FULL SCREEN');
  await click(page, 584, 16);
  expect(await page.evaluate(() => !!document.fullscreenElement)).toBe(false);
  expect(await texts(page, 'Title')).toContain('FULL SCREEN');
  expect(pageErrors(page)).toEqual([]);
});

test('an iPhone in Safari (no fullscreen for pages) is shown how: Add to Home Screen', async ({ page }) => {
  // What iPhone Safari is like: an iPhone, and no Fullscreen API.
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'userAgent', { get: () => 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' });
    Object.defineProperty(Document.prototype, 'fullscreenEnabled', { get: () => false });
    Object.defineProperty(Document.prototype, 'webkitFullscreenEnabled', { get: () => false });
  });
  await toTitle(page);
  await click(page, 584, 16);
  const shown = await texts(page, 'Title');
  expect(shown).toContain('FULL SCREEN ON AN IPHONE');
  expect(shown.some((s) => /Add to Home Screen/.test(s))).toBe(true);
  expect(await page.evaluate(() => !!document.fullscreenElement)).toBe(false);
  expect(pageErrors(page)).toEqual([]);
});

test('opened from the home screen it is already full screen: no button on the title, the pause menu says so', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'standalone', { get: () => true }));
  await toTitle(page);
  // Already full screen: no button on the title.
  const title = await texts(page, 'Title');
  expect(title).not.toContain('FULL SCREEN');
  expect(title).not.toContain('LEAVE FULL SCREEN');
  await page.evaluate(() => {
    window.__ledger!.newDebugSession('FS1');
    (window.__ledger!.services.session! as unknown as { debugJumpToDay(d: number, s: string): void }).debugJumpToDay(2, 'Home');
    window.__ledger!.goto('Home');
  });
  await page.waitForFunction(() => window.__ledger!.activeScenes().includes('Home'));
  // (A morning's own scene may be talking; the menu is opened directly.)
  await page.evaluate(() => (window.__ledger!.game.scene.getScene('Home') as unknown as Phaser.Scene).scene.launch('Pause', { from: 'Home' }));
  await page.waitForFunction(() => window.__ledger!.activeScenes().includes('Pause'));
  await page.waitForTimeout(400);
  expect(await texts(page, 'Pause')).toContain('Full screen (app)');
  expect(pageErrors(page)).toEqual([]);
});
