import { test, expect } from '@playwright/test';
import { boot, waitForScene, shot, pageErrors } from './helpers';

test('boots to the title screen at integer zoom', async ({ page }) => {
  await boot(page);
  await waitForScene(page, 'Title');
  await page.waitForTimeout(2500);
  const size = await page.evaluate(() => {
    const c = document.querySelector('canvas') as HTMLCanvasElement;
    return { w: c.width, h: c.height };
  });
  expect(size.w % 640).toBe(0);
  expect(size.h % 360).toBe(0);
  expect(size.w / 640).toBe(size.h / 360);
  await shot(page, '00-title');
  expect(pageErrors(page)).toEqual([]);
});
