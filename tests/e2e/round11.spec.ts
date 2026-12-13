import { test, expect, type Page } from '@playwright/test';
import { boot, waitForScene, shot, pageErrors } from './helpers';

/**
 * Round 11 (docs/ROUND11.md, docs/DEVMODE.md), with the real mouse: developer mode's jump (a careful clerk
 * plays every day before it); breakfast at the stove; Vida's tip at the kiosk going on the board; his thought
 * on coming into a place; the notebook of what he knows.
 */
async function click(page: Page, x: number, y: number): Promise<void> {
  const box = (await page.locator('canvas').boundingBox())!;
  await page.mouse.click(box.x + (x * box.width) / 640, box.y + (y * box.height) / 360);
  await page.waitForTimeout(350);
}

/** Where a button with this label is (in game units), in a scene's card. */
async function buttonAt(page: Page, scene: string, label: string): Promise<{ x: number; y: number }> {
  const p = await page.evaluate(
    ([sc, lab]) => {
      const s = window.__ledger!.game.scene.getScene(sc as string) as unknown as Phaser.Scene;
      const stack: Phaser.GameObjects.GameObject[] = [...s.children.list];
      while (stack.length) {
        const o = stack.pop()!;
        if (o instanceof Phaser.GameObjects.Container) stack.push(...o.list);
        if (o instanceof Phaser.GameObjects.Text && o.text === (lab as string).toUpperCase() && o.parentContainer) {
          const m = o.getWorldTransformMatrix();
          return { x: m.tx, y: m.ty };
        }
      }
      return null;
    },
    [scene, label],
  );
  if (!p) throw new Error(`no button ${label}`);
  return p;
}

const state = (page: Page) =>
  page.evaluate(() => {
    const s = window.__ledger!.services.session! as unknown as { state: { day: number; phase: string; knowledge: string[]; notebook: { id: string }[]; meters: Record<string, number>; flags: Record<string, unknown> } };
    return s.state;
  });

test('developer mode: the DEV badge, a jump to Remembrance Day evening played through', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('ledger.settings', JSON.stringify({ tutorials: false, devMode: true })));
  await page.goto('/');
  await page.waitForFunction(() => !!window.__ledger, undefined, { timeout: 60000 });
  await waitForScene(page, 'Title');
  expect(await page.evaluate(() => window.__ledger!.activeScenes())).toContain('Dev');
  await click(page, 15, 9);
  await shot(page, 'r11-dev-jump');
  // Day 20 (the 20th cell: row 2, column 7), then Evening (the 4th destination).
  await click(page, 10 + 6 * 48 + 22, 58 + 24 + 10);
  await click(page, 10 + 3 * 104 + 49, 176 + 11);
  await waitForScene(page, 'Evening', 30000);
  const s = await state(page);
  expect(s.day).toBe(20);
  expect(s.phase).toBe('evening');
  // A careful clerk found her requisition the day before.
  expect(s.knowledge).toContain('clue.seed-requisition');
  expect(pageErrors(page)).toEqual([]);
});

test('the flat: breakfast at the stove, the notebook, and a thought on coming in', async ({ page }) => {
  await boot(page);
  await waitForScene(page, 'Title');
  await page.evaluate(() => {
    window.__ledger!.newDebugSession('R11E2E');
    (window.__ledger!.services.session! as unknown as { debugJumpToDay(d: number, sc: string): void }).debugJumpToDay(1, 'Home');
    window.__ledger!.goto('Home');
  });
  await waitForScene(page, 'Home');
  // The first morning's leaf, then the thought about the envelope.
  await page.waitForTimeout(1200);
  await click(page, 320, 200);
  await page.waitForFunction(() => {
    const s = window.__ledger!.game.scene.getScene('Home') as unknown as Phaser.Scene;
    const stack: Phaser.GameObjects.GameObject[] = [...s.children.list];
    while (stack.length) {
      const o = stack.pop()!;
      if (o instanceof Phaser.GameObjects.Container) stack.push(...o.list);
      if (o instanceof Phaser.GameObjects.Text && /Provision Records, he applied for/.test(o.text)) return true;
    }
    return false;
  }, undefined, { timeout: 15000 });
  await shot(page, 'r11-home-thought');
  const before = await state(page);
  const fatigue = (before.meters.fatigue = 30);
  await page.evaluate((f) => ((window.__ledger!.services.session! as unknown as { state: { meters: { fatigue: number } } }).state.meters.fatigue = f), fatigue);
  // The stove: bread and dripping.
  await click(page, 212, 205);
  const bread = await buttonAt(page, 'Home', 'Bread and dripping');
  await click(page, bread.x + 20, bread.y);
  const after = await state(page);
  expect(after.meters.fatigue).toBe(fatigue - 6);
  expect(after.flags[`breakfast:${after.day}`]).toBe('bread');
  // The notebook on the table.
  await click(page, 358, 182);
  expect(await buttonAt(page, 'Home', 'Close')).toBeTruthy();
  await shot(page, 'r11-notebook');
  expect(pageErrors(page)).toEqual([]);
});

test('the kiosk: tea, and Vida’s tip goes on the board', async ({ page }) => {
  await boot(page);
  await waitForScene(page, 'Title');
  await page.evaluate(() => {
    window.__ledger!.newDebugSession('R11K');
    (window.__ledger!.services.session! as unknown as { debugJumpToDay(d: number, sc: string): void }).debugJumpToDay(12, 'Commute');
    window.__ledger!.goto('Commute');
  });
  await waitForScene(page, 'Commute');
  await page.waitForTimeout(600);
  await click(page, 480, 190);
  await shot(page, 'r11-kiosk');
  const ask = await buttonAt(page, 'Commute', "Ask Vida what's being said");
  await click(page, ask.x + 20, ask.y);
  const s = await state(page);
  expect(s.notebook.some((n) => n.id === 'kiosk:12')).toBe(true);
  expect(s.knowledge).toContain('clue.pim-not-saltmere');
  const cap = await page.evaluate(() => (window.__ledger!.game.scene.getScene('Commute') as unknown as { caption: Phaser.GameObjects.Text }).caption.text);
  expect(cap).toMatch(/Saltmere/);
  // Tea from the urn.
  await click(page, 480, 190);
  const tea = await buttonAt(page, 'Commute', 'Tea from the urn');
  await click(page, tea.x + 20, tea.y);
  expect((await state(page)).flags['kioskTea:12']).toBe(true);
  expect(pageErrors(page)).toEqual([]);
});
