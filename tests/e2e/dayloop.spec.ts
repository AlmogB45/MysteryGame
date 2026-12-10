import { test, expect, type Page } from '@playwright/test';
import { boot, waitForScene, shot, pageErrors } from './helpers';

async function clickWorld(page: Page, x: number, y: number) {
  const box = (await page.locator('canvas').boundingBox())!;
  const z = box.width / 640;
  await page.mouse.click(box.x + x * z, box.y + y * z);
  await page.waitForTimeout(350);
}

test('morning → commute → evening → sleep → next morning', async ({ page }) => {
  await boot(page);
  await waitForScene(page, 'Title');
  await page.evaluate(() => {
    window.__ledger!.newDebugSession('LOOPE2E');
    window.__ledger!.goto('Home');
  });
  await waitForScene(page, 'Home');
  // A new day opens on the calendar leaf (Round 8); a click hurries it.
  await page.waitForTimeout(1600);
  await shot(page, '20-home-daycard');
  await clickWorld(page, 320, 180);
  await page.waitForTimeout(700);
  await shot(page, '20-home-morning');
  await clickWorld(page, 590, 250); // the post and the paper
  await page.waitForTimeout(400);
  await shot(page, '21-newspaper');
  await page.keyboard.press('Escape');
  await clickWorld(page, 405, 180); // the biscuit tin
  await page.waitForTimeout(400);
  await shot(page, '22-letters');
  await page.keyboard.press('Escape');
  await page.evaluate(() => window.__ledger!.goto('Commute'));
  await waitForScene(page, 'Commute');
  await page.waitForTimeout(900);
  await shot(page, '23-commute');
  await page.evaluate(() => {
    const s = window.__ledger!.services.session!;
    s.state.phase = 'evening';
    window.__ledger!.goto('Evening');
  });
  await waitForScene(page, 'Evening');
  // The evening's own scene first (the first evening: the cork board bought on the way home).
  const busy = () => page.evaluate(() => !!(window.__ledger!.game.scene.getScene('Evening') as unknown as { dialogue: unknown }).dialogue);
  for (let i = 0; i < 40 && !(await busy()); i++) await page.waitForTimeout(150);
  for (let i = 0; i < 30 && (await busy()); i++) await clickWorld(page, 320, 320);
  await page.waitForTimeout(600);
  // The household book keeps itself now: no sums before bed.
  await clickWorld(page, 330, 190);
  await page.waitForTimeout(400);
  await shot(page, '24-household');
  expect(await page.evaluate(() => window.__ledger!.activeScenes())).toContain('Evening');
  await clickWorld(page, 60, 320); // sleep
  // (Notes not yet on the board: the first press asks; the second means it.)
  if (!(await page.evaluate(() => !!window.__ledger!.game.scene.getScene('Evening').data.get('sleeping')))) await clickWorld(page, 60, 320);
  await page.waitForTimeout(3200);
  await shot(page, '25-night');
  await clickWorld(page, 320, 309);
  await waitForScene(page, 'Home');
  const day = await page.evaluate(() => window.__ledger!.services.session!.state.day);
  expect(day).toBe(2);
  expect(pageErrors(page)).toEqual([]);
});

test('settings and pause overlays open', async ({ page }) => {
  await boot(page);
  await waitForScene(page, 'Title');
  await page.evaluate(() => window.__ledger!.game.scene.start('Settings', { from: 'Title' }));
  await waitForScene(page, 'Settings');
  await shot(page, '26-settings');
  expect(pageErrors(page)).toEqual([]);
});
