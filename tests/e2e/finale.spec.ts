import { test, expect } from '@playwright/test';
import { boot, waitForScene, shot, pageErrors } from './helpers';

test('the first evening of Act V opens the plan (a player could sleep through it)', async ({ page }) => {
  test.setTimeout(90000);
  await boot(page);
  await waitForScene(page, 'Title');
  await page.evaluate(() => {
    window.__ledger!.newDebugSession('PLANOPEN');
    const s = window.__ledger!.services.session! as unknown as { debugJumpToDay(d: number, sc: string): void };
    s.debugJumpToDay(32, 'Evening');
    window.__ledger!.goto('Evening');
  });
  await waitForScene(page, 'Evening');
  for (let i = 0; i < 40; i++) {
    const scenes = await page.evaluate(() => window.__ledger!.activeScenes());
    if (scenes.includes('Plan')) break;
    // Through the beat, a surprise card ("All right") and a memory, as a player would.
    await page.mouse.click(640, 400);
    await page.mouse.click(640, 291);
    await page.waitForTimeout(500);
  }
  await waitForScene(page, 'Plan', 20000);
  expect(pageErrors(page)).toEqual([]);
});

test('four bells: the fallback route plays through to the reunion', async ({ page }) => {
  test.setTimeout(180000);
  await boot(page);
  await waitForScene(page, 'Title');
  await page.evaluate(() => {
    window.__ledger!.newDebugSession('FINALE');
    const s = window.__ledger!.services.session! as unknown as { debugJumpToDay(d: number, sc: string): void };
    s.debugJumpToDay(36, 'Home');
    window.__ledger!.goto('Infiltration');
  });
  await waitForScene(page, 'Infiltration');
  for (let i = 0; i < 60; i++) {
    const scenes = await page.evaluate(() => window.__ledger!.activeScenes());
    if (scenes.includes('Reunion')) break;
    if (i === 8) await shot(page, '80-four-bells');
    await page.keyboard.press('Space');
    await page.waitForTimeout(500);
  }
  await waitForScene(page, 'Reunion', 60000);
  expect(pageErrors(page)).toEqual([]);
});

test('the epilogue desk: the Reunion Registry', async ({ page }) => {
  await boot(page);
  await waitForScene(page, 'Title');
  await page.evaluate(() => {
    window.__ledger!.newDebugSession('EPIDESK');
    const s = window.__ledger!.services.session! as unknown as { beginEpilogue(): void };
    s.beginEpilogue();
    window.__ledger!.goto('Desk');
  });
  await waitForScene(page, 'Desk');
  await page.waitForTimeout(800);
  type Desk = { testDismissDialogue(): void; testCallNext(): void; currentCase(): { id: string; expected: string[] } | null };
  for (let i = 0; i < 10; i++) {
    await page.evaluate(() => (window.__ledger!.game.scene.getScene('Desk') as unknown as Desk).testDismissDialogue());
    await page.waitForTimeout(100);
  }
  await page.evaluate(() => (window.__ledger!.game.scene.getScene('Desk') as unknown as Desk).testCallNext());
  await page.waitForTimeout(1500);
  const c = await page.evaluate(() => (window.__ledger!.game.scene.getScene('Desk') as unknown as Desk).currentCase());
  expect(c?.id).toBe('epi.family');
  expect(c?.expected).toEqual(['APPROVE']);
  await shot(page, '81-epilogue-registry');
  expect(pageErrors(page)).toEqual([]);
});
