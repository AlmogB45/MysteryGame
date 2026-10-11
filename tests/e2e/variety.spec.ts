import { test, expect } from '@playwright/test';
import { boot, waitForScene, shot, pageErrors } from './helpers';

test('an evening surprise, and the Clerk’s Handbook', async ({ page }) => {
  test.setTimeout(240000);
  await boot(page);
  await waitForScene(page, 'Title');
  await page.evaluate(() => window.__ledger!.newDebugSession('VARIETY'));
  let found = 0;
  for (let d = 2; d <= 30 && !found; d++) {
    await page.evaluate((day) => {
      const s = window.__ledger!.services.session! as unknown as { debugJumpToDay(d: number, sc: string): void };
      s.debugJumpToDay(day, 'Evening');
      window.__ledger!.goto('Evening');
    }, d);
    await waitForScene(page, 'Evening');
    await page.waitForTimeout(700);
    const id = await page.evaluate((day) => (window.__ledger!.services.session! as unknown as { state: { flags: Record<string, unknown> } }).state.flags[`surprise:${day}:evening`], d);
    if (id) found = d;
  }
  expect(found).toBeGreaterThan(0);
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press('Space');
    await page.waitForTimeout(200);
  }
  await page.waitForTimeout(3200);
  await shot(page, '50-evening-surprise');
  await page.evaluate(() => {
    window.__ledger!.game.scene.getScene('Evening')!.scene.launch('Handbook', { from: 'Evening', page: 'desk.inspect' });
  });
  await waitForScene(page, 'Handbook');
  await page.waitForTimeout(500);
  await shot(page, '51-handbook');
  expect(pageErrors(page)).toEqual([]);
});
