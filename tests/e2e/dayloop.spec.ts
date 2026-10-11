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
  await page.waitForTimeout(1200);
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
  await page.waitForTimeout(1000);
  await clickWorld(page, 330, 190); // household book
  await page.waitForTimeout(400);
  await shot(page, '24-budget');
  await clickWorld(page, 410, 294); // Done
  await clickWorld(page, 60, 320); // sleep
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
