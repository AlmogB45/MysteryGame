import { test, expect, type Page } from '@playwright/test';
import { boot, waitForScene, shot, pageErrors } from './helpers';

type Desk = { testDismissDialogue(): void; tools: { tick(c: number): void; collect(): void } };

async function deskAt(page: Page, day: number, seed: string, minute: number) {
  await page.evaluate(
    ({ day, seed }) => {
      window.__ledger!.newDebugSession(seed);
      const s = window.__ledger!.services.session! as unknown as { debugJumpToDay(d: number, sc: string): void };
      s.debugJumpToDay(day, 'Desk');
      window.__ledger!.goto('Desk');
    },
    { day, seed },
  );
  await waitForScene(page, 'Desk');
  await page.waitForTimeout(800);
  for (let i = 0; i < 10; i++) {
    await page.evaluate(() => (window.__ledger!.game.scene.getScene('Desk') as unknown as Desk).testDismissDialogue());
    await page.waitForTimeout(100);
  }
  await page.evaluate((m) => {
    const s = window.__ledger!.services.session! as unknown as { shift: { tick(n: number): void; clock: number } };
    s.shift.tick(m - s.shift.clock);
    const d = window.__ledger!.game.scene.getScene('Desk') as unknown as Desk;
    d.tools.tick(s.shift.clock);
    d.tools.collect();
  }, minute);
  await page.waitForTimeout(1500);
}

test('day 19: the seed requisition, in colour', async ({ page }) => {
  await boot(page);
  await waitForScene(page, 'Title');
  await deskAt(page, 19, 'SEEDE2E', 640);
  await shot(page, '60-day19-seed-requisition');
  expect(pageErrors(page)).toEqual([]);
});

test('day 20: the Memorial Wall on Remembrance night', async ({ page }) => {
  await boot(page);
  await waitForScene(page, 'Title');
  await page.evaluate(() => {
    window.__ledger!.newDebugSession('WALLE2E');
    const s = window.__ledger!.services.session! as unknown as { debugJumpToDay(d: number, sc: string): void };
    s.debugJumpToDay(20, 'Evening');
    window.__ledger!.goto('Wall');
  });
  await waitForScene(page, 'Wall');
  await page.waitForTimeout(2500);
  await shot(page, '61-wall');
  await page.evaluate(() => {
    const w = window.__ledger!.game.scene.getScene('Wall') as unknown as { showPanel(n: number): void; stretch: number };
    w.showPanel(7);
  });
  await page.waitForTimeout(500);
  await shot(page, '62-wall-panel7');
  expect(pageErrors(page)).toEqual([]);
});

test('day 30: the plaque photograph', async ({ page }) => {
  await boot(page);
  await waitForScene(page, 'Title');
  await deskAt(page, 30, 'PLAQUEE2E', 640);
  for (let i = 0; i < 6; i++) {
    await page.evaluate(() => (window.__ledger!.game.scene.getScene('Desk') as unknown as Desk).testDismissDialogue());
    await page.waitForTimeout(150);
  }
  await shot(page, '63-day30-plaque');
  expect(pageErrors(page)).toEqual([]);
});
