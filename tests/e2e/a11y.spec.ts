import { test, expect } from '@playwright/test';
import { boot, waitForScene, shot, pageErrors } from './helpers';

test('accessibility settings: large text, readable font, high contrast, patterns, keyboard stamping', async ({ page }) => {
  await boot(page);
  await waitForScene(page, 'Title');
  await page.evaluate(() => {
    window.__ledger!.services.updateSettings({ textScale: 1.3, readableFont: true, highContrast: true, colorblindPatterns: true, reducedMotion: true, timer: 'off' });
    window.__ledger!.newDebugSession('A11Y');
    window.__ledger!.goto('Desk');
  });
  await waitForScene(page, 'Desk');
  await page.waitForTimeout(800);
  type Desk = { testDismissDialogue(): void; testState(): string; currentCase(): { expected: string[] } | null };
  for (let i = 0; i < 10; i++) {
    await page.evaluate(() => (window.__ledger!.game.scene.getScene('Desk') as unknown as Desk).testDismissDialogue());
    await page.waitForTimeout(80);
  }
  await page.keyboard.press('Space');
  await page.waitForTimeout(1500);
  await shot(page, '90-a11y-desk');
  const exp = await page.evaluate(() => (window.__ledger!.game.scene.getScene('Desk') as unknown as Desk).currentCase()!.expected[0]);
  const key = { APPROVE: '1', AMEND: '2', REJECT: '3', REFER: '4' }[exp as 'APPROVE'];
  await page.keyboard.press(key);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(800);
  const processed = await page.evaluate(() => {
    const sh = (window.__ledger!.services.session as unknown as { shift: { processed: number; correctCount: number } }).shift;
    return { processed: sh.processed, correctCount: sh.correctCount };
  });
  expect(processed.processed).toBe(1);
  expect(processed.correctCount).toBe(1);
  await page.evaluate(() => window.__ledger!.services.updateSettings({ textScale: 1, readableFont: false, highContrast: false, colorblindPatterns: false, reducedMotion: false, timer: 'normal' }));
  expect(pageErrors(page)).toEqual([]);
});
