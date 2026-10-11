import { test, expect } from '@playwright/test';
import { boot, waitForScene, shot, pageErrors } from './helpers';

test('the Murmur kiosk: front page, search, profile, tombstones', async ({ page }) => {
  await boot(page);
  await waitForScene(page, 'Title');
  await page.evaluate(() => {
    window.__ledger!.newDebugSession('MURMUR');
    const s = window.__ledger!.services.session!;
    s.state.day = 13;
    s.state.phase = 'evening';
    window.__ledger!.goto('Evening');
  });
  await waitForScene(page, 'Evening');
  await page.evaluate(() => window.__ledger!.game.scene.start('Murmur', { from: 'Evening', minute: 1300 }));
  await waitForScene(page, 'Murmur');
  await page.waitForTimeout(600);
  await shot(page, '30-murmur-front');
  const n = await page.evaluate(() => (window.__ledger!.game.scene.getScene('Murmur') as unknown as { testSearch(q: string): number }).testSearch('#rise'));
  expect(n).toBeGreaterThan(0);
  await page.waitForTimeout(400);
  await shot(page, '31-murmur-search');
  await page.evaluate(() => (window.__ledger!.game.scene.getScene('Murmur') as unknown as { testProfile(h: string): void }).testProfile('aldercott'));
  await page.waitForTimeout(400);
  await shot(page, '32-murmur-profile-tombstone');
  expect(pageErrors(page)).toEqual([]);
});
