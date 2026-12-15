import { test, expect, type Page } from '@playwright/test';
import { boot, waitForScene, shot, pageErrors } from './helpers';

/**
 * Round 5 (docs/DESK_REDESIGN.md §11), played with the real mouse: the thread is always in hand (click
 * an entry, then another), CONTESTED asks which end of your thread is wrong and fills the slip itself,
 * the pen is there for what no thread can show, and a correction that goes through is pencilled onto
 * the paper. On the cork board, a card's pin is the thread's handle.
 */
type Ref = { kind: string; docId?: string; field?: string };
type Desk = {
  testDismissDialogue(): void;
  testCoach(a: 'next' | 'dismiss'): void;
  testCallNext(): void;
  testStamp(): void;
  testState(): string;
  testAnchor(r: Ref): { x: number; y: number } | null;
  testDocs(): { id: string; type: string; values: Record<string, string> }[];
  testContestOptions(): { threadId: string; slip: { field: string; value: string | null; source: string | null } }[];
  testSlipNow(): { field: string; value: string | null; source: string | null } | null;
  testHeld(): string | null;
  threading(): boolean;
  testCompare(on?: boolean): boolean;
  testHandbookButton(ruleId: string): { x: number; y: number } | null;
  testHandbookTab(ch: string): { x: number; y: number } | null;
  shift: { currentThreads(): { result: string }[]; clearThreads(): void; verdicts: { caseId: string; slipResult: string | null; correct: boolean }[]; current: { id: string } | null };
};
const desk = (page: Page) => page.evaluateHandle(() => window.__ledger!.game.scene.getScene('Desk') as unknown as Desk);

async function point(page: Page, x: number, y: number): Promise<{ x: number; y: number }> {
  const box = (await page.locator('canvas').boundingBox())!;
  return { x: box.x + (x * box.width) / 640, y: box.y + (y * box.height) / 360 };
}
async function click(page: Page, x: number, y: number, button: 'left' | 'right' = 'left'): Promise<void> {
  const p = await point(page, x, y);
  await page.mouse.move(p.x, p.y, { steps: 3 });
  await page.mouse.click(p.x, p.y, { button });
  await page.waitForTimeout(220);
}

/** Day 1, past the first case, with the second (a misspelt name on a Residence Permit) at the window. */
async function secondCase(page: Page): Promise<{ req: { id: string; values: Record<string, string> }; booklet: { id: string; values: Record<string, string> } }> {
  await boot(page);
  await waitForScene(page, 'Title');
  await page.evaluate(() => {
    window.__ledger!.newDebugSession('ROUND5');
    const s = window.__ledger!.services.session! as unknown as { debugJumpToDay(d: number, sc: string): void };
    s.debugJumpToDay(1, 'Desk');
    window.__ledger!.goto('Desk');
  });
  await waitForScene(page, 'Desk');
  const d = await desk(page);
  await d.evaluate(async (x) => {
    const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
    for (let n = 0; n < 2; n++) {
      for (let t = 0; t < 80 && x.testState() !== 'idle'; t++) {
        x.testDismissDialogue();
        x.testCoach('dismiss');
        await wait(100);
      }
      x.testCallNext();
      for (let t = 0; t < 60 && x.testState() !== 'serving'; t++) await wait(100);
      if (n === 0) x.testStamp();
    }
    await wait(900);
    x.testCoach('dismiss');
  });
  const docs = await d.evaluate((x) => x.testDocs());
  return { req: docs.find((x) => x.type.startsWith('form_') || x.type.startsWith('permit_'))!, booklet: docs.find((x) => x.type === 'id_booklet')! };
}

test('contest from a thread: click, click, CONTESTED, choose the wrong end, stamp — and the pencil', async ({ page }) => {
  const { req, booklet } = await secondCase(page);
  expect(req.values.name).not.toBe(booklet.values.name);
  const d = await desk(page);
  const a = (await d.evaluate((x, id) => x.testAnchor({ kind: 'field', docId: id, field: 'name' }), req.id))!;
  const b = (await d.evaluate((x, id) => x.testAnchor({ kind: 'field', docId: id, field: 'name' }), booklet.id))!;
  // With the thread put down, a click on an entry does nothing but point at the COMPARE box (Round 8).
  await click(page, a.x, a.y);
  expect(await d.evaluate((x) => x.threading())).toBe(false);
  // Take up the red thread: the COMPARE box by the Handbook.
  await click(page, 47, 340);
  expect(await d.evaluate((x) => x.testCompare())).toBe(true);
  // First end: a click.
  await click(page, a.x, a.y);
  expect(await d.evaluate((x) => x.threading())).toBe(true);
  const mid = await point(page, (a.x + b.x) / 2, a.y + 40);
  await page.mouse.move(mid.x, mid.y, { steps: 4 });
  await shot(page, '70-round5-loose-end');
  // Second end.
  await click(page, b.x, b.y);
  expect(await d.evaluate((x) => x.threading())).toBe(false);
  expect(await d.evaluate((x) => x.shift.currentThreads().map((t) => t.result))).toEqual(['mismatch']);
  await page.waitForTimeout(300);
  await shot(page, '71-round5-mismatch');
  // CONTESTED with no slip: the card asks which end is wrong.
  await page.keyboard.press('2');
  await page.waitForTimeout(400);
  await shot(page, '72-round5-contest-card');
  const opts = await d.evaluate((x) => x.testContestOptions());
  expect(opts.map((o) => o.slip.field).sort()).toEqual([`${booklet.id}.name`, `${req.id}.name`].sort());
  const i = opts.findIndex((o) => o.slip.field === `${req.id}.name`);
  // The key that opened the card must not have answered it.
  expect(await d.evaluate((x) => x.testSlipNow())).toBeNull();
  await page.keyboard.press(String(i + 1));
  await page.waitForTimeout(300);
  const slip = await d.evaluate((x) => x.testSlipNow());
  expect(slip).toEqual({ field: `${req.id}.name`, value: booklet.values.name, source: expect.stringMatching(/^thread:/) });
  expect(await d.evaluate((x) => x.testHeld())).toBe('CONTEST');
  // Down on the request (lower half, clear of the slip and the rack).
  const r = (await d.evaluate((x, id) => x.testAnchor({ kind: 'field', docId: id, field: 'to' }), req.id))!;
  await click(page, r.x + 10, r.y + 30);
  await page.waitForTimeout(900);
  await shot(page, '73-round5-pencilled');
  const v = await d.evaluate((x) => x.shift.verdicts[x.shift.verdicts.length - 1]);
  expect(v?.correct).toBe(true);
  expect(v?.slipResult).toBe('full');
  expect(pageErrors(page)).toEqual([]);
});

test('letting go of a loose end, the Handbook’s CROSS-REFERENCE, and the pen for what no thread shows', async ({ page }) => {
  const { req, booklet } = await secondCase(page);
  const d = await desk(page);
  const a = (await d.evaluate((x, id) => x.testAnchor({ kind: 'field', docId: id, field: 'name' }), req.id))!;
  // The red thread taken up from the keyboard.
  await page.keyboard.press('Tab');
  await page.waitForTimeout(150);
  expect(await d.evaluate((x) => x.testCompare())).toBe(true);
  // A click on the bare desk lets go.
  await click(page, a.x, a.y);
  expect(await d.evaluate((x) => x.threading())).toBe(true);
  await click(page, 600, 345);
  expect(await d.evaluate((x) => x.threading())).toBe(false);
  // So does a right-click, and the same entry clicked twice.
  await click(page, a.x, a.y);
  await click(page, a.x, a.y, 'right');
  expect(await d.evaluate((x) => x.threading())).toBe(false);
  await click(page, a.x, a.y);
  await click(page, a.x, a.y);
  expect(await d.evaluate((x) => x.threading())).toBe(false);
  // Round 17 (D-084): with the thread up, an entry pressed and dragged draws the thread; let go on another entry,
  // it is tied there; let go on nothing, it is let go.
  const bn = (await d.evaluate((x, id) => x.testAnchor({ kind: 'field', docId: id, field: 'name' }), booklet.id))!;
  const p0 = await point(page, a.x, a.y);
  const p1 = await point(page, bn.x, bn.y);
  await page.mouse.move(p0.x, p0.y);
  await page.mouse.down();
  await page.mouse.move(p1.x, p1.y, { steps: 10 });
  await page.mouse.up();
  await page.waitForTimeout(500);
  expect(await d.evaluate((x) => x.threading())).toBe(false);
  expect(await d.evaluate((x) => x.shift.currentThreads().length)).toBe(1);
  await page.mouse.move(p0.x, p0.y);
  await page.mouse.down();
  const bare = await point(page, 600, 345);
  await page.mouse.move(bare.x, bare.y, { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(200);
  expect(await d.evaluate((x) => x.threading())).toBe(false);
  await d.evaluate((x) => x.shift.clearThreads());
  // The Handbook (Round 6): CROSS-REFERENCE on the map lays the page on the desk; the booklet's district
  // finishes the thread.
  await page.keyboard.press('b');
  await page.waitForTimeout(500);
  const tab = (await d.evaluate((x) => x.testHandbookTab('Map')))!;
  await click(page, tab.x, tab.y);
  await page.waitForTimeout(300);
  await shot(page, '74-round6-handbook-map');
  const mapBtn = (await d.evaluate((x) => x.testHandbookButton('hb.map')))!;
  await click(page, mapBtn.x, mapBtn.y);
  await page.waitForTimeout(300);
  expect(await d.evaluate((x) => x.threading())).toBe(true);
  await shot(page, '74-round6-handbook-leaf');
  const b = (await d.evaluate((x, id) => x.testAnchor({ kind: 'field', docId: id, field: 'district' }), booklet.id))!;
  await click(page, b.x, b.y);
  expect(await d.evaluate((x) => x.shift.currentThreads().map((t) => t.result))).toEqual(['match']);
  // An entry already in hand: the page's button ties it at once.
  const n = (await d.evaluate((x, id) => x.testAnchor({ kind: 'field', docId: id, field: 'ledgerNo' }), booklet.id))!;
  await click(page, n.x, n.y);
  expect(await d.evaluate((x) => x.threading())).toBe(true);
  await page.keyboard.press('b');
  await page.waitForTimeout(500);
  const prefBtn = (await d.evaluate((x) => x.testHandbookButton('hb.prefixes')))!;
  await click(page, prefBtn.x, prefBtn.y);
  await page.waitForTimeout(300);
  expect(await d.evaluate((x) => x.threading())).toBe(false);
  expect(await d.evaluate((x) => x.shift.currentThreads().map((t) => t.result))).toEqual(['match', 'match']);
  await shot(page, '74-round6-handbook-tied');
  // No thread disagrees: the card offers the pen; the pen circles; the slip waits for its blanks.
  await page.keyboard.press('2');
  await page.waitForTimeout(400);
  expect(await d.evaluate((x) => x.testContestOptions().length)).toBe(0);
  await shot(page, '75-round5-card-no-threads');
  await page.keyboard.press('p');
  await page.waitForTimeout(200);
  const a2 = (await d.evaluate((x, id) => x.testAnchor({ kind: 'field', docId: id, field: 'name' }), req.id))!;
  await click(page, a2.x, a2.y);
  const slip = await d.evaluate((x) => x.testSlipNow());
  expect(slip?.field).toBe(`${req.id}.name`);
  expect(slip?.source).toBeNull();
  expect(await d.evaluate((x) => x.testHeld())).toBeNull();
  expect(pageErrors(page)).toEqual([]);
});

test('the cork board: drag from a card’s pin to another card to tie them', async ({ page }) => {
  await boot(page);
  await waitForScene(page, 'Title');
  await page.evaluate(() => {
    window.__ledger!.newDebugSession('ROUND5B');
    const s = window.__ledger!.services.session! as unknown as { debugJumpToDay(d: number, sc: string): void; addNote(n: object): boolean; state: { pinboard: { strings: unknown[] } } };
    s.debugJumpToDay(6, 'Pinboard');
    s.addNote({ id: 'r5.a', kind: 'note', title: 'One card', summary: 'A card about the ferry and the clerk who held the pen when the ink was still wet on the page.', day: 6, entities: ['person.rook'] });
    s.addNote({ id: 'r5.b', kind: 'note', title: 'Another card', summary: 'The ferry log.', day: 6, entities: ['person.rook'] });
    window.__ledger!.goto('Pinboard');
  });
  await waitForScene(page, 'Pinboard');
  // Today's cards are pinned up one by one (Round 8); let them land.
  await page.waitForTimeout(1500);
  const cardAt = (id: string) => page.evaluate((k) => (window.__ledger!.game.scene.getScene('Pinboard') as unknown as { testCardPos(id: string): { x: number; y: number } | null }).testCardPos(k), id);
  const pins = { a: (await cardAt('r5.a'))!, b: (await cardAt('r5.b'))! };
  const from = await point(page, pins.a.x + 60, pins.a.y + 1);
  const to = await point(page, pins.b.x + 60, pins.b.y + 40);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 10 });
  await page.mouse.up();
  await page.waitForTimeout(400);
  await shot(page, '76-round5-board-tied');
  const strings = await page.evaluate(() => (window.__ledger!.services.session as unknown as { state: { pinboard: { strings: [string, string][] } } }).state.pinboard.strings);
  expect(strings).toContainEqual(['r5.a', 'r5.b']);
  // The cards did not move (the pin is not the card).
  expect(await cardAt('r5.a')).toEqual(pins.a);
  expect(pageErrors(page)).toEqual([]);
});
