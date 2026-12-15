import { test, expect, type Page } from '@playwright/test';
import { boot, waitForScene, shot, pageErrors } from './helpers';

/**
 * Round 17 (docs/ROUND17.md), with the real mouse and keys: the pen's circle and its short slip card; notices pinned
 * on the office wall; the loupe in the hand; a gun at the window, the shutter (S) and the alarm (A).
 */
type Desk = {
  testDismissDialogue(): void;
  testCallNext(): void;
  testState(): string;
  testAnchor(r: { kind: string; docId?: string; field?: string }): { x: number; y: number } | null;
  testDocs(): { id: string; type: string; values: Record<string, string> }[];
  testDeskDocs(): { id: string; type: string }[];
  testQueueGenerated(form: string, outcome: string, error: string | null, seed?: string): string;
  testSlipNow(): { field: string; value: string | null; source: string | null } | null;
  testSlipCard(): Record<string, { x: number; y: number }> | null;
  testHeld(): string | null;
  testWall(): string[];
  testPinToWall(id: string): boolean;
  testToolMode(): string | null;
  testIncident(): string | null;
  devSolve(): string;
  shift: { forcedIncident: string | null };
  sim: { state: { meters: { fatigue: number } } };
};
const desk = (page: Page) => page.evaluateHandle(() => window.__ledger!.game.scene.getScene('Desk') as unknown as Desk);

async function point(page: Page, x: number, y: number): Promise<{ x: number; y: number }> {
  const box = (await page.locator('canvas').boundingBox())!;
  return { x: box.x + (x * box.width) / 640, y: box.y + (y * box.height) / 360 };
}
async function click(page: Page, x: number, y: number): Promise<void> {
  const p = await point(page, x, y);
  await page.mouse.move(p.x, p.y, { steps: 3 });
  await page.mouse.click(p.x, p.y);
  await page.waitForTimeout(220);
}
async function atDesk(page: Page, day: number, seed: string): Promise<void> {
  await boot(page);
  await waitForScene(page, 'Title');
  await page.evaluate(
    ([d, s]) => {
      window.__ledger!.newDebugSession(s as string);
      (window.__ledger!.services.session! as unknown as { debugJumpToDay(d: number, sc: string): void }).debugJumpToDay(d as number, 'Desk');
      window.__ledger!.goto('Desk');
    },
    [day, seed] as const,
  );
  await waitForScene(page, 'Desk');
  await page.waitForTimeout(1500);
  const d = await desk(page);
  await d.evaluate((x) => x.testDismissDialogue());
}

test('the pen: the circle is on the paper and the slip is a short card beside it; the stamp waits on the rack', async ({ page }) => {
  await atDesk(page, 5, 'R17PEN');
  const d = await desk(page);
  await d.evaluate((x) => x.testQueueGenerated('RP', 'AMEND', 'permit-name', 'pen17'));
  await d.evaluate((x) => x.testCallNext());
  await page.waitForTimeout(3500);
  const docs = await d.evaluate((x) => x.testDocs());
  const permit = docs.find((x) => x.type.startsWith('permit_'))!;
  const book = docs.find((x) => x.type === 'id_booklet')!;
  await page.keyboard.press('p');
  const a = (await d.evaluate((x, id) => x.testAnchor({ kind: 'field', docId: id, field: 'name' }), permit.id))!;
  await click(page, a.x, a.y);
  await page.waitForTimeout(500);
  const rows = (await d.evaluate((x) => x.testSlipCard()))!;
  expect(rows).not.toBeNull();
  // A handful of proofs, the booklet among them; the long list is behind "more…".
  const sources = Object.keys(rows).filter((k) => k.startsWith('source:'));
  expect(sources.length).toBeLessThanOrEqual(5);
  expect(sources).toContain(`source:${book.id}`);
  expect(Object.keys(rows)).toContain('more:source');
  await shot(page, '100-round17-slip-card');
  await click(page, rows[`source:${book.id}`]!.x, rows[`source:${book.id}`]!.y);
  const value = `value:${book.values.name}`;
  const rows2 = (await d.evaluate((x) => x.testSlipCard()))!;
  await click(page, rows2[value]!.x, rows2[value]!.y);
  await page.waitForTimeout(900);
  expect(await d.evaluate((x) => x.testSlipNow())).toMatchObject({ field: `${permit.id}.name`, value: book.values.name, source: book.id });
  // The card has gone; CONTESTED glints on the rack but is not put in the hand.
  expect(await d.evaluate((x) => x.testSlipCard())).toBeNull();
  expect(await d.evaluate((x) => x.testHeld())).toBeNull();
  expect(pageErrors(page)).toEqual([]);
});

test('notices are papers: pinned on the office wall, read there large, taken down again', async ({ page }) => {
  await atDesk(page, 8, 'R17WALL');
  const d = await desk(page);
  await d.evaluate((x) => x.testCallNext());
  await page.waitForTimeout(2500);
  const notices = (await d.evaluate((x) => x.testDeskDocs())).filter((x) => x.type === 'notice');
  expect(notices.map((n) => n.id)).toContain('notice-notice.fennick');
  expect(await d.evaluate((x) => x.testPinToWall('notice-notice.fennick'))).toBe(true);
  await page.waitForTimeout(500);
  expect(await d.evaluate((x) => x.testWall())).toEqual(['notice-notice.fennick']);
  // Click the strip on the wall: the wall close up.
  await click(page, 450, 112);
  await page.waitForTimeout(400);
  await shot(page, '101-round17-office-wall');
  // TAKE DOWN: back on the desk.
  await click(page, 83 + 150 - 28, 48 + 132 - 16 + 6);
  await page.waitForTimeout(400);
  expect(await d.evaluate((x) => x.testWall())).toEqual([]);
  expect(pageErrors(page)).toEqual([]);
});

test('the loupe is taken up with M and put down again', async ({ page }) => {
  await atDesk(page, 12, 'R17LOUPE');
  const d = await desk(page);
  await d.evaluate((x) => x.testCallNext());
  await page.waitForTimeout(2500);
  await page.keyboard.press('m');
  expect(await d.evaluate((x) => x.testToolMode())).toBe('loupe');
  await page.keyboard.press('m');
  expect(await d.evaluate((x) => x.testToolMode())).toBeNull();
});

test('a gun at the window: the shutter (S), then the alarm (A); the constables walk him out', async ({ page }) => {
  await atDesk(page, 12, 'R17GUN');
  const d = await desk(page);
  await d.evaluate((x) => x.testCallNext());
  await page.waitForTimeout(3500);
  const before = await d.evaluate((x) => x.sim.state.meters.fatigue);
  await d.evaluate((x) => {
    x.shift.forcedIncident = 'gun';
    x.devSolve();
  });
  await expect.poll(() => d.evaluate((x) => x.testIncident()), { timeout: 5000 }).toBe('gun');
  await page.waitForTimeout(300);
  await shot(page, '102-round17-gun');
  await page.keyboard.press('s');
  await page.waitForTimeout(600);
  await shot(page, '103-round17-shutter');
  await page.keyboard.press('a');
  await expect.poll(() => d.evaluate((x) => x.testIncident()), { timeout: 10000 }).toBeNull();
  await expect.poll(() => d.evaluate((x) => x.testState()), { timeout: 8000 }).toBe('idle');
  expect(await d.evaluate((x) => x.sim.state.meters.fatigue)).toBeGreaterThan(before);
  expect(pageErrors(page)).toEqual([]);
});
