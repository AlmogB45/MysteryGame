import { test, expect, type Page } from '@playwright/test';
import { boot, waitForScene, shot, pageErrors } from './helpers';

/**
 * Round 9 (docs/ROUND9.md), with the real mouse and keyboard: the Customs House after hours (walk on the
 * plan, go into a room, light the lamp, open Pim's drawer by its three wheels); the power cut's dark desk
 * and its printed Closed List; and a misrouted blank dragged into his coat while Mr Fell's hatch is shut.
 */
async function point(page: Page, x: number, y: number): Promise<{ x: number; y: number }> {
  const box = (await page.locator('canvas').boundingBox())!;
  return { x: box.x + (x * box.width) / 640, y: box.y + (y * box.height) / 360 };
}
async function click(page: Page, x: number, y: number): Promise<void> {
  const p = await point(page, x, y);
  await page.mouse.move(p.x, p.y, { steps: 3 });
  await page.mouse.click(p.x, p.y);
  await page.waitForTimeout(250);
}

type Night = {
  testRun(): { room: string; lamp: boolean; over: boolean; caught: string | null; porter: { room: string; left: number }; minute: number };
  testView(): string;
  testLockOpen(): boolean;
  testEnding(): boolean;
};
const night = (page: Page) => page.evaluateHandle(() => window.__ledger!.game.scene.getScene('AfterHours') as unknown as Night);

test('after hours: walk the plan, go in, light the lamp, open Pim’s drawer by its wheels', async ({ page }) => {
  await boot(page);
  await waitForScene(page, 'Title');
  await page.evaluate(() => {
    window.__ledger!.newDebugSession('ROUND9N');
    const s = window.__ledger!.services.session! as unknown as { debugJumpToDay(d: number, sc: string): void; state: { flags: Record<string, unknown> } };
    s.debugJumpToDay(12, 'Evening');
    // The first night's words (Round 14) are their own beat; this test walks the plan.
    s.state.flags.nightFirst = true;
    window.__ledger!.goto('Evening');
  });
  await waitForScene(page, 'Evening');
  // The evening's door to the Customs House now says "after hours".
  await page.evaluate(() => (window.__ledger!.game.scene.getScene('Evening') as unknown as { goto(k: string): void }).goto('AfterHours'));
  await waitForScene(page, 'AfterHours');
  const n = await night(page);
  // Keep Arno at his tea for this test (the round itself is proved in tests/unit/round9.test.ts).
  await n.evaluate((x) => {
    const r = x.testRun();
    r.porter.room = 'lodge';
    r.porter.left = 999;
  });
  expect(await n.evaluate((x) => x.testView())).toBe('plan');
  await shot(page, '96-round9-plan');
  // Click the Clerks' Room on the plan: he walks there (one minute).
  const m0 = await n.evaluate((x) => x.testRun().minute);
  await click(page, 448, 178);
  expect(await n.evaluate((x) => x.testRun().room)).toBe('clerks');
  expect(await n.evaluate((x) => x.testRun().minute)).toBeGreaterThan(m0);
  // LOOK (ENTER): into the room.
  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  expect(await n.evaluate((x) => x.testView())).toBe('room');
  // The lamp (L).
  await page.keyboard.press('l');
  await page.waitForTimeout(200);
  expect(await n.evaluate((x) => x.testRun().lamp)).toBe(true);
  // Pim's drawer: its lock comes up; the three wheels take digits from the keyboard.
  await click(page, 470, 228);
  expect(await n.evaluate((x) => x.testLockOpen())).toBe(true);
  await shot(page, '97-round9-lock');
  const code = await page.evaluate(() => (window.__ledger!.services.session! as unknown as { text(s: string): string }).text('{@pimCapsule}'));
  for (const d of code) await page.keyboard.press(d);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(500);
  expect(await n.evaluate((x) => x.testLockOpen())).toBe(false);
  const flags = await page.evaluate(() => (window.__ledger!.services.session! as unknown as { state: { flags: Record<string, unknown>; notebook: { id: string }[] } }).state);
  expect(flags.flags.nightPimDrawer).toBe(true);
  expect(flags.notebook.some((x) => x.id === 'night:clerks.pim-drawer')).toBe(true);
  await shot(page, '98-round9-drawer');
  // GO HOME: out by the quay door, and the night's card.
  await click(page, 605, 323);
  await page.waitForTimeout(1800);
  expect(await n.evaluate((x) => x.testEnding())).toBe(true);
  expect(pageErrors(page)).toEqual([]);
});

type Desk = {
  testDismissDialogue(): void;
  testCoach(a: 'next' | 'dismiss'): void;
  testCallNext(): void;
  testState(): string;
  testDocs(): { id: string; type: string; values: Record<string, string>; body?: string }[];
  testDeskDocs(): { id: string; type: string; body?: string }[];
  testAnchor(r: { kind: string; docId?: string; field?: string }): { x: number; y: number } | null;
  shift: { dark(): boolean; fellAtHatch(): string; tick(n: number): void; clock: number };
};
const desk = (page: Page) => page.evaluateHandle(() => window.__ledger!.game.scene.getScene('Desk') as unknown as Desk);

async function toDesk(page: Page, day: number, seed: string): Promise<void> {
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
  const d = await desk(page);
  await d.evaluate(async (x) => {
    const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
    for (let t = 0; t < 80 && x.testState() !== 'idle'; t++) {
      x.testDismissDialogue();
      x.testCoach('dismiss');
      await wait(100);
    }
  });
}

test('the power cut: a dark desk and a printed Closed List till noon', async ({ page }) => {
  await toDesk(page, 11, 'ROUND9P');
  const d = await desk(page);
  expect(await d.evaluate((x) => x.shift.dark())).toBe(true);
  const docs = await d.evaluate((x) => x.testDeskDocs());
  expect(docs.some((x) => x.id === 'closed-list')).toBe(true);
  const p = await point(page, 300, 260);
  await page.mouse.move(p.x, p.y);
  await page.waitForTimeout(300);
  await shot(page, '99-round9-powercut');
  // Noon: the lights.
  await d.evaluate((x) => x.shift.tick(12 * 60 - x.shift.clock + 1));
  await page.waitForTimeout(1500);
  expect(await d.evaluate((x) => x.shift.dark())).toBe(false);
  expect(pageErrors(page)).toEqual([]);
});

test('two ledgers: a misrouted blank dragged into his coat while the hatch is shut', async ({ page }) => {
  await toDesk(page, 33, 'ROUND9K');
  const d = await desk(page);
  // On to when the H-2 comes down, and a minute the hatch is shut.
  await d.evaluate((x) => {
    x.shift.tick(9 * 60 + 35 - x.shift.clock);
    while (x.shift.fellAtHatch() !== 'shut') x.shift.tick(1);
  });
  await page.waitForTimeout(600);
  // The capsule in the basket: take it out.
  await click(page, 616, 114);
  await page.waitForTimeout(800);
  for (let i = 0; i < 6; i++) {
    await d.evaluate((x) => x.testDismissDialogue());
    await page.waitForTimeout(150);
  }
  const docs = await d.evaluate((x) => x.testDeskDocs());
  const h2 = docs.find((x) => x.type === 'heron_form');
  expect(h2).toBeDefined();
  const a = (await d.evaluate((x, id) => x.testAnchor({ kind: 'field', docId: id, field: '_form' }), h2!.id))!;
  const from = await point(page, a.x, a.y);
  const to = await point(page, 40, 290);
  await page.mouse.move(from.x, from.y, { steps: 3 });
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 16 });
  await page.waitForTimeout(250);
  await shot(page, '99-round9-coat');
  await page.mouse.up();
  await page.waitForTimeout(500);
  const f = await page.evaluate(() => (window.__ledger!.services.session! as unknown as { state: { flags: Record<string, unknown> } }).state.flags);
  expect(f['pocketed:h2']).toBe(true);
  expect((await d.evaluate((x) => x.testDeskDocs())).some((x) => x.id === h2!.id)).toBe(false);
  expect(pageErrors(page)).toEqual([]);
});
