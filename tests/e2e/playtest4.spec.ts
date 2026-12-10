/**
 * Round 4 play-through regressions that only show in the real scenes (docs/BUGS.md B-051…).
 */
import { test, expect, type Page } from '@playwright/test';
import { boot, waitForScene, pageErrors } from './helpers';

type DeskT = {
  testDismissDialogue(): void;
  testCallNext(): void;
  testState(): string;
  testCoach(a: 'next' | 'dismiss'): void;
  testFields(id: string): Record<string, { x: number; y: number }> | null;
  shift: { current: { id: string } | null; currentThreads(): { result: string }[]; verdicts: { caseId: string; correct: boolean }[]; tick(n: number): void; clock: number };
  docViews: Map<string, { doc: { id: string; type: string; photo?: unknown }; x: number; y: number }>;
  tools: { tick(c: number): void; pending(): boolean };
};

const canvasPoint = async (page: Page, x: number, y: number) => {
  const box = (await page.locator('canvas').boundingBox())!;
  return { x: box.x + (x * box.width) / 640, y: box.y + (y * box.height) / 360 };
};

async function startAt(page: Page, seed: string, day: number, scene: string, data?: object) {
  await page.evaluate(
    ({ seed, day, scene, data }) => {
      window.__ledger!.newDebugSession(seed);
      const s = window.__ledger!.services.session! as unknown as { debugJumpToDay(d: number, sc: string): void };
      s.debugJumpToDay(day, scene);
      window.__ledger!.goto(scene, data);
    },
    { seed, day, scene, data },
  );
  await waitForScene(page, scene);
}

async function quietDesk(page: Page) {
  for (let i = 0; i < 12; i++) {
    await page.evaluate(() => {
      const d = window.__ledger!.game.scene.getScene('Desk') as unknown as DeskT;
      d.testDismissDialogue();
      d.testCoach('dismiss');
    });
    await page.waitForTimeout(120);
  }
}

test('a weekday evening after a Sunday is not "a whole day of his own" (stale scene data)', async ({ page }) => {
  await boot(page);
  await waitForScene(page, 'Title');
  await startAt(page, 'STALE1', 7, 'Evening', { sunday: true });
  await page.evaluate(() => {
    const s = window.__ledger!.services.session! as unknown as { state: { day: number } };
    s.state.day = 8;
    (window.__ledger!.game.scene.getScene('Evening') as unknown as { goto(k: string): void }).goto('Desk');
  });
  await waitForScene(page, 'Desk');
  await page.evaluate(() => (window.__ledger!.game.scene.getScene('Desk') as unknown as { goto(k: string): void }).goto('Evening'));
  await waitForScene(page, 'Evening');
  const caption = await page.evaluate(() => (window.__ledger!.game.scene.getScene('Evening') as unknown as { caption: { text: string } }).caption.text);
  expect(caption).not.toContain('A whole day of his own');
  expect(pageErrors(page)).toEqual([]);
});

test('going back to the archive does not reopen (and log) the last cabinet drawer', async ({ page }) => {
  await boot(page);
  await waitForScene(page, 'Title');
  await startAt(page, 'STALE2', 13, 'Evening');
  await page.evaluate(() => {
    const s = window.__ledger!.services.session! as unknown as { archive: { tryCode(id: string, c: string): boolean }; state: { archive: { accessLog: unknown[] } } };
    s.archive.tryCode('amber', '1801');
    s.archive.tryCode('amber', '1411');
    s.archive.tryCode('amber', '0312');
    s.archive.tryCode('amber', '1114');
    // As the keypad leaves it: the Archive restarted with a drawer to open.
    window.__ledger!.goto('Archive', { open: { sid: 'amber', drawerId: 'a1' } });
  });
  await waitForScene(page, 'Archive');
  const logged = await page.evaluate(() => (window.__ledger!.services.session! as unknown as { state: { archive: { accessLog: unknown[] } } }).state.archive.accessLog.length);
  await page.evaluate(() => (window.__ledger!.game.scene.getScene('Archive') as unknown as { goto(k: string): void }).goto('Evening'));
  await waitForScene(page, 'Evening');
  await page.evaluate(() => (window.__ledger!.game.scene.getScene('Evening') as unknown as { goto(k: string): void }).goto('Archive'));
  await waitForScene(page, 'Archive');
  const after = await page.evaluate(() => (window.__ledger!.services.session! as unknown as { state: { archive: { accessLog: unknown[] } } }).state.archive.accessLog.length);
  expect(after).toBe(logged);
  expect(pageErrors(page)).toEqual([]);
});

test('a thread from the face still lands on a paper after a paper has been dragged', async ({ page }) => {
  await boot(page);
  await waitForScene(page, 'Title');
  await startAt(page, 'FACE1', 3, 'Desk');
  await page.waitForTimeout(800);
  await quietDesk(page);
  // Call people until one has a booklet with a photograph.
  let photo: { x: number; y: number } | null = null;
  let other: { x: number; y: number } | null = null;
  for (let k = 0; k < 6 && !photo; k++) {
    await page.evaluate(() => (window.__ledger!.game.scene.getScene('Desk') as unknown as DeskT).testCallNext());
    await page.waitForTimeout(1600);
    await quietDesk(page);
    const r = await page.evaluate(() => {
      const d = window.__ledger!.game.scene.getScene('Desk') as unknown as DeskT & { raise(v: unknown): void; topDocAt(x: number, y: number): unknown };
      const views = [...d.docViews.values()] as unknown as { doc: { id: string; photo?: unknown; type: string }; fieldCenterLocal(f: string): { x: number; y: number } | null; getWorldTransformMatrix(): { getX(x: number, y: number): number; getY(x: number, y: number): number } }[];
      const book = views.find((v) => v.doc.photo);
      const req = views.find((v) => v.doc.type.startsWith('form_') || v.doc.type.startsWith('permit_'));
      if (!book || !req) return null;
      d.raise(book);
      const c = book.fieldCenterLocal('_photo')!;
      const m = book.getWorldTransformMatrix();
      const rm = req.getWorldTransformMatrix();
      return { photo: { x: m.getX(c.x, c.y), y: m.getY(c.x, c.y) }, other: { x: rm.getX(30, 6), y: rm.getY(30, 6) } };
    });
    if (r) ({ photo, other } = r);
    else {
      await page.evaluate(() => {
        const d = window.__ledger!.game.scene.getScene('Desk') as unknown as { testStamp(): void };
        d.testStamp();
      });
      await page.waitForTimeout(2500);
    }
  }
  expect(photo).not.toBeNull();
  // Drag the request a little (a paper moved), then take the thread from the face to the photograph.
  const a = await canvasPoint(page, other!.x, other!.y);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(a.x + 30, a.y + 20, { steps: 8 });
  await page.mouse.up();
  // Round 8: the red thread is taken up (COMPARE, Tab); then dragged from the face to the photograph…
  await page.keyboard.press('Tab');
  await page.waitForTimeout(150);
  const f = await canvasPoint(page, 172, 78);
  const p = await canvasPoint(page, photo!.x, photo!.y);
  await page.mouse.move(f.x, f.y);
  await page.mouse.down();
  await page.mouse.move(p.x, p.y, { steps: 12 });
  await page.mouse.up();
  await page.waitForTimeout(400);
  const count = () => page.evaluate(() => (window.__ledger!.game.scene.getScene('Desk') as unknown as DeskT).shift.currentThreads().length);
  expect(await count()).toBe(1);
  // …or clicked: the photograph, then the face (pulling the same pair again replaces it).
  await page.mouse.click(p.x, p.y);
  await page.waitForTimeout(200);
  await page.mouse.click(f.x, f.y);
  await page.waitForTimeout(400);
  expect(await count()).toBe(1);
  const loose = await page.evaluate(() => (window.__ledger!.game.scene.getScene('Desk') as unknown as { threading(): boolean }).threading());
  expect(loose).toBe(false);
  expect(pageErrors(page)).toEqual([]);
});

test('the keyboard stamp comes down on the request even with a paper over its middle', async ({ page }) => {
  await boot(page);
  await waitForScene(page, 'Title');
  await startAt(page, 'KEYSTAMP', 5, 'Desk');
  await page.waitForTimeout(800);
  await quietDesk(page);
  await page.evaluate(() => (window.__ledger!.game.scene.getScene('Desk') as unknown as DeskT).testCallNext());
  await page.waitForTimeout(1800);
  await quietDesk(page);
  // Lay every other paper over the middle of the request.
  await page.evaluate(() => {
    const d = window.__ledger!.game.scene.getScene('Desk') as unknown as DeskT & { requestView(): { x: number; y: number; dw: number; dh: number }; raise(v: unknown): void };
    const req = d.requestView();
    for (const v of d.docViews.values() as unknown as Iterable<{ x: number; y: number; setPosition(x: number, y: number): void }>) {
      if (v === (req as unknown)) continue;
      v.setPosition(req.x + req.dw * 0.3, req.y + req.dh * 0.4);
      d.raise(v);
    }
  });
  const id = await page.evaluate(() => (window.__ledger!.game.scene.getScene('Desk') as unknown as DeskT).shift.current!.id);
  await page.keyboard.press('1');
  await page.waitForTimeout(200);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(1500);
  const decided = await page.evaluate((cid) => (window.__ledger!.game.scene.getScene('Desk') as unknown as DeskT).shift.verdicts.some((v) => v.caseId === cid), id);
  expect(decided).toBe(true);
  expect(pageErrors(page)).toEqual([]);
});

test('her hand: a capsule nobody opened is brought round at the bell, and the evening shows him her hand', async ({ page }) => {
  test.setTimeout(120000);
  await boot(page);
  await waitForScene(page, 'Title');
  await startAt(page, 'HANDNET', 19, 'Desk');
  await page.waitForTimeout(800);
  await quietDesk(page);
  // The capsule arrives and is left in the basket all day.
  await page.evaluate(() => {
    const d = window.__ledger!.game.scene.getScene('Desk') as unknown as DeskT;
    d.shift.tick(700 - d.shift.clock);
    d.tools.tick(d.shift.clock);
  });
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => (window.__ledger!.game.scene.getScene('Desk') as unknown as DeskT).tools.pending())).toBe(true);
  // The bell.
  await page.evaluate(() => {
    const d = window.__ledger!.game.scene.getScene('Desk') as unknown as DeskT & { endOfDay(): void };
    d.shift.tick(1000);
    d.endOfDay();
  });
  await page.waitForTimeout(1500);
  const flags = await page.evaluate(() => (window.__ledger!.services.session! as unknown as { state: { flags: Record<string, unknown> } }).state.flags);
  expect(flags.seedReqArrived).toBe(true);
  expect(flags.knowsSpouseHand).toBeFalsy();
  // Home: the requisition beside her letters.
  await page.evaluate(() => window.__ledger!.goto('Evening'));
  await waitForScene(page, 'Evening');
  for (let i = 0; i < 20; i++) {
    await page.keyboard.press('Space');
    await page.waitForTimeout(400);
  }
  const knows = await page.evaluate(() => (window.__ledger!.services.session! as unknown as { state: { flags: Record<string, unknown> } }).state.flags.knowsSpouseHand);
  expect(knows).toBe(true);
  expect(pageErrors(page)).toEqual([]);
});

test('leaving the Wall without stopping at Oske still shows where he grieves', async ({ page }) => {
  await boot(page);
  await waitForScene(page, 'Title');
  await startAt(page, 'WALLHOME', 20, 'Evening');
  await page.evaluate(() => window.__ledger!.goto('Wall'));
  await waitForScene(page, 'Wall');
  await page.waitForTimeout(1600);
  const home = await canvasPoint(page, 588, 320);
  await page.mouse.click(home.x, home.y);
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press('Space');
    await page.waitForTimeout(500);
  }
  const saw = await page.evaluate(() => (window.__ledger!.services.session! as unknown as { state: { flags: Record<string, unknown> } }).state.flags.sawOskeAtWall);
  expect(saw).toBe(true);
  expect(pageErrors(page)).toEqual([]);
});
