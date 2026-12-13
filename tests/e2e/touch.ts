/**
 * Touch-screen e2e helpers (docs/MOBILE.md): taps through the canvas's on-screen box, a desk reached on a day.
 */
import { devices, type Page } from '@playwright/test';
import { boot, waitForScene } from './helpers';

/** A device's screen and touch, without its browser (a spec picks the browser for the whole file). */
export const screenOf = (name: string) => {
  const { defaultBrowserType: _b, ...d } = devices[name]!;
  return d;
};
export const IPHONE = screenOf('iPhone 14 Pro Max landscape');
export const IPAD = screenOf('iPad Pro 11 landscape');

/** A point on the canvas (game units, 640×360) → a point on the page, through its on-screen box. */
export async function point(page: Page, x: number, y: number): Promise<{ x: number; y: number }> {
  return page.evaluate(
    ([gx, gy]) => {
      const r = document.querySelector('canvas')!.getBoundingClientRect();
      return { x: r.left + (gx! * r.width) / 640, y: r.top + (gy! * r.height) / 360 };
    },
    [x, y],
  );
}
export async function tap(page: Page, x: number, y: number): Promise<void> {
  const p = await point(page, x, y);
  await page.touchscreen.tap(p.x, p.y);
  await page.waitForTimeout(250);
}

export type Desk = {
  testDismissDialogue(): void;
  testCoach(a: 'next' | 'dismiss'): void;
  testState(): string;
  testCompare(on?: boolean): boolean;
  testPins(): number;
  testAnchor(r: { kind: string; docId?: string; field?: string }): { x: number; y: number } | null;
  currentCase(): { docs: { id: string; type: string }[] } | null;
};
export const desk = (page: Page) => page.evaluateHandle(() => window.__ledger!.game.scene.getScene('Desk') as unknown as Desk);

export async function toDesk(page: Page, day: number, seed: string): Promise<void> {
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

export async function waitState(page: Page, s: string): Promise<void> {
  const d = await desk(page);
  for (let i = 0; i < 100; i++) {
    if ((await d.evaluate((x) => x.testState())) === s) return;
    await d.evaluate((x) => x.testDismissDialogue());
    await page.waitForTimeout(150);
  }
  throw new Error(`desk never reached ${s}`);
}
