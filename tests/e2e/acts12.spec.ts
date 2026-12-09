import { test, expect, type Page } from '@playwright/test';
import { boot, waitForScene, shot, pageErrors } from './helpers';

async function toDesk(page: Page, day: number, seed: string) {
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
  await page.waitForTimeout(900);
  for (let i = 0; i < 12; i++) {
    await page.evaluate(() => (window.__ledger!.game.scene.getScene('Desk') as unknown as { testDismissDialogue(): void }).testDismissDialogue());
    await page.waitForTimeout(120);
  }
}

test('day 4: the Rook certificate under the magnifier', async ({ page }) => {
  await boot(page);
  await waitForScene(page, 'Title');
  await toDesk(page, 4, 'ROOKE2E');
  type Desk = { testCallNext(): void; testState(): string; currentCase(): { id: string; expected: string[] } | null; testStamp(s: string): void; tools: { set(m: string): void } };
  const state = () => page.evaluate(() => (window.__ledger!.game.scene.getScene('Desk') as unknown as Desk).testState());
  for (let i = 0; i < 4; i++) {
    for (let k = 0; k < 40 && (await state()) !== 'idle'; k++) await page.waitForTimeout(250);
    await page.evaluate(() => (window.__ledger!.game.scene.getScene('Desk') as unknown as Desk).testCallNext());
    for (let k = 0; k < 20 && (await state()) !== 'serving'; k++) await page.waitForTimeout(150);
    const id = await page.evaluate(() => (window.__ledger!.game.scene.getScene('Desk') as unknown as Desk).currentCase()?.id);
    if (id === 'd4.rook') break;
    await page.evaluate(() => {
      const d = window.__ledger!.game.scene.getScene('Desk') as unknown as Desk;
      d.testStamp(d.currentCase()!.expected[0]!);
    });
    await page.waitForTimeout(2600);
  }
  await page.evaluate(() => (window.__ledger!.game.scene.getScene('Desk') as unknown as Desk).tools.set('lamp'));
  const box = (await page.locator('canvas').boundingBox())!;
  const z = box.width / 640;
  await page.mouse.move(box.x + 360 * z, box.y + 220 * z);
  await page.waitForTimeout(400);
  await shot(page, '50-day4-rook-magnifier');
  expect(pageErrors(page)).toEqual([]);
});

test('day 12: Pim gone, the blotter and the transfer memo on the desk', async ({ page }) => {
  await boot(page);
  await waitForScene(page, 'Title');
  await toDesk(page, 12, 'PIME2E');
  await shot(page, '51-day12-desk');
  expect(pageErrors(page)).toEqual([]);
});
