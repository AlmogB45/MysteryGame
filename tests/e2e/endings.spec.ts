import { test, expect, type Page } from '@playwright/test';
import { boot, waitForScene, shot, pageErrors } from './helpers';

async function session(page: Page, day: number) {
  await page.evaluate((d) => {
    window.__ledger!.newDebugSession('ENDE2E');
    const s = window.__ledger!.services.session! as unknown as {
      debugJumpToDay(d: number, sc: string): void;
      state: { allies: string[]; flags: Record<string, unknown>; act5: { heronStamp: boolean }; knowledge: string[] };
      unlock(t: string[]): void;
    };
    s.debugJumpToDay(d, 'Evening');
    s.unlock(['typewriter', 'pinboard']);
    s.state.flags.metFisk = true;
    s.state.flags.protectedPim = true;
    s.state.flags.pimFound = true;
    s.state.knowledge.push('name.nell.heron', 'office.heron');
  }, day);
}

test('Act V: the plan board and the typewriter', async ({ page }) => {
  await boot(page);
  await waitForScene(page, 'Title');
  await session(page, 33);
  await page.evaluate(() => {
    window.__ledger!.goto('Evening');
  });
  await waitForScene(page, 'Evening');
  await page.evaluate(() => window.__ledger!.game.scene.start('Plan', { from: 'Evening' }));
  await waitForScene(page, 'Plan');
  await page.waitForTimeout(500);
  await shot(page, '70-plan');
  await page.evaluate(() => window.__ledger!.goto('Forgery'));
  await waitForScene(page, 'Forgery');
  await page.waitForTimeout(800);
  await shot(page, '71-forgery');
  expect(pageErrors(page)).toEqual([]);
});

test('the reunion, the epilogue and the credits', async ({ page }) => {
  test.setTimeout(180000);
  await boot(page);
  await waitForScene(page, 'Title');
  await session(page, 36);
  await page.evaluate(() => {
    const s = window.__ledger!.services.session! as unknown as { state: { allies: string[] } };
    s.state.allies.push('oske');
    window.__ledger!.goto('Reunion');
  });
  await waitForScene(page, 'Reunion');
  await page.waitForTimeout(5500);
  await shot(page, '72-reunion-seed-room');
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press('Space');
    await page.waitForTimeout(150);
  }
  await page.waitForTimeout(3000);
  await shot(page, '73-reunion-orchard-square');
  await page.evaluate(() => window.__ledger!.goto('Epilogue'));
  await waitForScene(page, 'Epilogue');
  await page.waitForTimeout(2600);
  await shot(page, '74-epilogue-wall');
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press('Space');
    await page.waitForTimeout(120);
  }
  await page.waitForTimeout(2500);
  await shot(page, '75-epilogue-headstone-returned');
  await page.waitForTimeout(5500);
  await shot(page, '76-epilogue-new-map');
  await page.evaluate(() => window.__ledger!.goto('Credits'));
  await waitForScene(page, 'Credits');
  await page.waitForTimeout(9000);
  await shot(page, '77-credits');
  expect(pageErrors(page)).toEqual([]);
});
