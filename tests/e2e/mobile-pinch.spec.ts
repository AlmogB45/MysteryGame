import { test, expect, type Page } from '@playwright/test';
import { pageErrors } from './helpers';
import { IPHONE, desk, point, tap, toDesk, waitState } from './touch';

/**
 * Two fingers look closer (src/app/touchZoom.ts, docs/MOBILE.md), with real two-finger touches. WebKit gives a
 * test no way to make them, so this runs in Chromium as the same iPhone screen, its touches sent through the
 * DevTools protocol exactly as a touch screen sends them to the page.
 */
test.use({ browserName: 'chromium', ...IPHONE });

/** Two fingers down `from` apart about (cx, cy), drawn out to `to` apart, and lifted. */
async function pinch(page: Page, cx: number, cy: number, from: number, to: number): Promise<void> {
  const cdp = await page.context().newCDPSession(page);
  const pts = (d: number) => [
    { x: cx - d / 2, y: cy, id: 1 },
    { x: cx + d / 2, y: cy, id: 2 },
  ];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [pts(from)[0]!] });
  await page.waitForTimeout(60);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pts(from) });
  for (let i = 1; i <= 8; i++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pts(from + ((to - from) * i) / 8) });
    await page.waitForTimeout(16);
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(300);
}

test('pinch to look closer: taps still land true; the pinch itself never clicks; 1× sets it back', async ({ page }) => {
  await toDesk(page, 1, 'MOBILE2');
  const d = await desk(page);
  // Pinch on the bell: the canvas grows about it, and the fingers do not ring it.
  const bell = await point(page, 306, 132);
  await pinch(page, bell.x, bell.y, 60, 160);
  const k = await page.evaluate(() => window.__ledger!.touchZoom!.scale);
  expect(k).toBeGreaterThan(2);
  expect(await d.evaluate((x) => x.testState())).toBe('idle');
  expect(await page.locator('#zoom-reset').isVisible()).toBe(true);
  // The bell stayed under the fingers.
  const now = await point(page, 306, 132);
  expect(Math.abs(now.x - bell.x)).toBeLessThan(4);
  expect(Math.abs(now.y - bell.y)).toBeLessThan(4);
  await page.screenshot({ path: 'screenshots/m2-iphone-zoomed.png' });
  // One finger on the bell where it now shows: rung.
  await tap(page, 306, 132);
  await waitState(page, 'serving');
  // 1×: the whole desk again.
  await page.locator('#zoom-reset').tap();
  await page.waitForTimeout(400);
  expect(await page.evaluate(() => window.__ledger!.touchZoom!.scale)).toBe(1);
  expect(await page.locator('#zoom-reset').isVisible()).toBe(false);
  // Pinched in, then pinched right out: it settles at 1×.
  await pinch(page, bell.x, bell.y, 60, 160);
  await pinch(page, bell.x, bell.y, 200, 40);
  expect(await page.evaluate(() => window.__ledger!.touchZoom!.scale)).toBe(1);
  expect(pageErrors(page)).toEqual([]);
});

test('a pinch begun on a paper neither drags it nor drops the thread end held', async ({ page }) => {
  await toDesk(page, 1, 'MOBILE4');
  const d = await desk(page);
  await tap(page, 306, 132);
  await waitState(page, 'serving');
  await page.waitForTimeout(800);
  await tap(page, 47, 336);
  const c = (await d.evaluate((x) => x.currentCase()))!;
  const form = c.docs.find((x) => x.type.startsWith('permit_') || x.type.startsWith('form_'))!;
  const a = (await d.evaluate((x, i) => x.testAnchor({ kind: 'field', docId: i, field: 'name' }), form.id))!;
  await tap(page, a.x, a.y);
  expect(await d.evaluate((x) => x.testPins())).toBe(1);
  // Two fingers down on the permit itself, and spread.
  const p = await point(page, a.x, a.y);
  await pinch(page, p.x, p.y, 50, 140);
  const after = (await d.evaluate((x, i) => x.testAnchor({ kind: 'field', docId: i, field: 'name' }), form.id))!;
  expect(after).toEqual(a);
  expect(await d.evaluate((x) => x.testPins())).toBe(1);
  expect(pageErrors(page)).toEqual([]);
});
