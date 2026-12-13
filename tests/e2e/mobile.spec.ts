import { test, expect } from '@playwright/test';
import { shot, pageErrors } from './helpers';
import { IPHONE, IPAD, desk, tap, toDesk, waitState } from './touch';

/**
 * Mobile (docs/MOBILE.md), in WebKit — Safari's engine — with touch: an iPhone 14 Pro Max and an iPad,
 * held sideways. The canvas is drawn at the screen's own density; taps (not clicks) play the desk; keys are
 * not named; the soft keyboard's input shows above the keyboard. The pinch is in mobile-pinch.spec.ts
 * (WebKit cannot make the two-finger touches a test needs; Chromium can).
 */
// Safari's engine for the whole file (a browser per worker); each group then takes a device's screen and touch.
test.use({ browserName: 'webkit' });
test.describe('iPhone 14 Pro Max, sideways', () => {
  test.use(IPHONE);

  test('drawn at the screen’s density; the desk played by taps; no keys named', async ({ page }) => {
    await toDesk(page, 1, 'MOBILE1');
    const info = await page.evaluate(() => {
      const c = document.querySelector('canvas')!;
      const r = c.getBoundingClientRect();
      return { w: c.width, h: c.height, cssW: r.width, cssH: r.height, vw: innerWidth, vh: innerHeight, scale: window.__ledger!.services.settings.textScale };
    });
    // 1920×1080 drawn, shown at the whole height of the screen.
    expect(info.w).toBe(1920);
    expect(info.h).toBe(1080);
    expect(Math.round(info.cssH)).toBe(info.vh);
    // A phone starts with the text a size larger.
    expect(info.scale).toBe(1.3);
    // No key named on the desk.
    const labels = await page.evaluate(() =>
      (window.__ledger!.game.scene.getScene('Desk') as unknown as Phaser.Scene).children.list
        .flatMap((o) => (o instanceof Phaser.GameObjects.Container ? o.list : [o]))
        .filter((o): o is Phaser.GameObjects.Text => o instanceof Phaser.GameObjects.Text && o.visible)
        .map((t) => t.text),
    );
    expect(labels.some((s) => /^(LAMP|TIDY|HANDBOOK|COMPARE)$/.test(s))).toBe(true);
    expect(labels.filter((s) => /\((?:TAB|[A-Z0-9])\)/.test(s))).toEqual([]);
    // The bell, by a tap.
    await tap(page, 306, 132);
    await waitState(page, 'serving');
    await page.waitForTimeout(800);
    const d = await desk(page);
    // COMPARE by a tap; then the permit's Name and the booklet's Name, by taps: a thread.
    await tap(page, 47, 336);
    expect(await d.evaluate((x) => x.testCompare())).toBe(true);
    const c = (await d.evaluate((x) => x.currentCase()))!;
    const form = c.docs.find((x) => x.type.startsWith('permit_') || x.type.startsWith('form_'))!;
    const id = c.docs.find((x) => x.type === 'id_booklet')!;
    for (const doc of [form, id]) {
      const a = (await d.evaluate((x, i) => x.testAnchor({ kind: 'field', docId: i, field: 'name' }), doc.id))!;
      await tap(page, a.x, a.y);
    }
    expect(await d.evaluate((x) => x.testPins())).toBe(2);
    await shot(page, 'm1-iphone-desk');
    expect(pageErrors(page)).toEqual([]);
  });
});

test.describe('iPad, sideways', () => {
  test.use(IPAD);

  test('the terminal’s soft keyboard: its input shows at the top and types into the game', async ({ page }) => {
    await toDesk(page, 5, 'MOBILE3');
    const size = await page.evaluate(() => [document.querySelector('canvas')!.width, window.__ledger!.services.settings.textScale]);
    expect(size).toEqual([1920, 1]);
    await tap(page, 566, 190);
    await page.waitForTimeout(500);
    // The NAME field.
    await tap(page, 200, 81);
    const input = page.locator('#soft-input');
    await expect(input).toHaveClass(/open/);
    await expect(input).toBeFocused();
    const box = (await input.boundingBox())!;
    expect(box.y).toBeLessThan(60);
    await page.keyboard.type('Marrow');
    const typed = await page.evaluate(() => (window.__ledger!.game.scene.getScene('Desk') as unknown as { overlay: { nameIn: { value: string } } }).overlay.nameIn.value);
    expect(typed).toBe('Marrow');
    await shot(page, 'm3-ipad-terminal');
    await page.keyboard.press('Enter');
    await expect(input).not.toHaveClass(/open/);
    expect(pageErrors(page)).toEqual([]);
  });
});
