import { test, expect, type Page } from '@playwright/test';
import { boot, waitForScene, shot, pageErrors } from './helpers';

type DeskApi = {
  testCallNext(): void;
  testStamp(s: string): void;
  testState(): string;
  testDismissDialogue(): void;
  currentCase(): { id: string; expected: string[]; docs: { id: string; type: string }[] } | null;
  testOpen(w: string): void;
  testCloseOverlay(): void;
  testMode(m: string): void;
  testThread(a: unknown, b: unknown): string;
};

async function desk(page: Page) {
  return page.evaluateHandle(() => window.__ledger!.game.scene.getScene('Desk') as unknown as DeskApi);
}

async function waitDeskState(page: Page, st: string) {
  await page.waitForFunction((s) => (window.__ledger!.game.scene.getScene('Desk') as unknown as { testState(): string }).testState() === s, st, { timeout: 20000 });
}

test('day 1 shift: intro, petitioners, stamps, report', async ({ page }) => {
  await boot(page);
  await waitForScene(page, 'Title');
  await page.evaluate(() => {
    window.__ledger!.newDebugSession('DESKTEST');
    window.__ledger!.goto('Desk');
  });
  await waitForScene(page, 'Desk');
  await page.waitForTimeout(1500);
  await shot(page, '10-desk-intro');
  const d = await desk(page);
  // Skip through Oske's intro.
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press('Space');
    await page.waitForTimeout(80);
  }
  await d.evaluate((x) => x.testDismissDialogue());
  await waitDeskState(page, 'idle');
  await d.evaluate((x) => x.testCallNext());
  await waitDeskState(page, 'serving');
  await page.waitForTimeout(900);
  await shot(page, '11-desk-first-case');
  await d.evaluate((x) => x.testOpen('terminal'));
  await page.waitForTimeout(500);
  await shot(page, '12-desk-terminal');
  await d.evaluate((x) => x.testCloseOverlay());
  await d.evaluate((x) => x.testOpen('rulebook'));
  await page.waitForTimeout(400);
  await shot(page, '13-desk-rulebook');
  await d.evaluate((x) => x.testCloseOverlay());
  // Process four cases with the expected stamp.
  for (let i = 0; i < 4; i++) {
    if (i > 0) {
      await waitDeskState(page, 'idle');
      await d.evaluate((x) => x.testCallNext());
      await waitDeskState(page, 'serving');
    }
    if (i === 1) {
      // The red thread between the two names.
      await d.evaluate((x) => x.testMode('thread'));
      const c = await d.evaluate((x) => x.currentCase());
      await d.evaluate((x, [a, b]) => x.testThread({ kind: 'field', docId: a, field: 'name' }, { kind: 'field', docId: b, field: 'name' }), [c!.docs[0]!.id, c!.docs[1]!.id]);
      await page.waitForTimeout(300);
      await shot(page, '14-desk-thread');
      await d.evaluate((x) => x.testMode('none'));
    }
    const exp = await d.evaluate((x) => x.currentCase()!.expected[0]!);
    await d.evaluate((x, s) => x.testStamp(s), exp);
    await page.waitForTimeout(300);
    if (i === 0) await shot(page, '15-desk-stamped');
  }
  // Ring the bell: jump the clock to five.
  await waitDeskState(page, 'idle');
  await page.evaluate(() => (window.__ledger!.services.session as unknown as { shift: { tick(n: number): void } }).shift.tick(600));
  for (let i = 0; i < 40; i++) {
    const st = await d.evaluate((x) => x.testState());
    if (st === 'report') break;
    await d.evaluate((x) => x.testDismissDialogue());
    await page.waitForTimeout(250);
  }
  await waitDeskState(page, 'report');
  await page.waitForTimeout(600);
  await shot(page, '16-desk-report');
  expect(pageErrors(page)).toEqual([]);
});
