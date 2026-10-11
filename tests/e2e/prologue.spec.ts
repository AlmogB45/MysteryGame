import { test, expect, type Page } from '@playwright/test';
import { boot, waitForScene, shot, pageErrors } from './helpers';

const dialogueOpen = (page: Page) => page.evaluate(() => !!(window.__ledger!.game.scene.getScene('Prologue') as unknown as { dialogue: unknown }).dialogue);

async function finishDialogue(page: Page) {
  for (let k = 0; k < 40 && (await dialogueOpen(page)); k++) {
    await page.keyboard.press('Space');
    await page.waitForTimeout(200);
  }
}

const stage = (page: Page) => page.evaluate(() => (window.__ledger!.game.scene.getScene('Prologue') as unknown as { stageName: string }).stageName);

async function clickAt(page: Page, x: number, y: number) {
  const box = (await page.locator('canvas').boundingBox())!;
  await page.mouse.click(box.x + (x * box.width) / 640, box.y + (y * box.height) / 360);
}

test('the prologue: from the grave back to 371, and forward to Monday', async ({ page }) => {
  test.setTimeout(300000);
  await boot(page);
  await waitForScene(page, 'Title');
  await page.evaluate(() => {
    window.__ledger!.newDebugSession('PROLOGUE');
    window.__ledger!.goto('Prologue');
  });
  await waitForScene(page, 'Prologue');
  const shots = new Set<string>();
  const snap = async (name: string, st: string) => {
    if (shots.has(st)) return;
    shots.add(st);
    await page.waitForTimeout(900);
    await shot(page, name);
  };
  let looked = false;
  for (let i = 0; i < 400; i++) {
    const scenes = await page.evaluate(() => window.__ledger!.activeScenes());
    if (scenes.includes('Home')) break;
    const st = await stage(page);
    if (st === 'world') await snap('30-prologue-world', st);
    if (st === 'flat' && !looked) {
      // Wait for the intro lines, then look around: her, the eldest, the door; then go on.
      await page.waitForTimeout(1500);
      await finishDialogue(page);
      await page.waitForTimeout(400);
      await shot(page, '31-prologue-flat');
      for (const [x, y] of [[250, 230], [332, 260], [590, 180]] as [number, number][]) {
        await clickAt(page, x, y);
        await page.waitForTimeout(400);
        await finishDialogue(page);
        await page.waitForTimeout(300);
      }
      await page.waitForTimeout(500);
      await clickAt(page, 565, 308);
      looked = true;
      continue;
    }
    if (st === 'lock') await snap('32-prologue-lock', st);
    if (st === 'fever') await snap('33-prologue-fever', st);
    if (st === 'door') await snap('34-prologue-door', st);
    if (st === 'stides') await snap('35-prologue-st-ides', st);
    if (st === 'fire') {
      await page.waitForTimeout(3500);
      await snap('36-prologue-fire', st);
    }
    if (st === 'list') await snap('37-prologue-list', st);
    if (st === 'lottery') await snap('38-prologue-lottery', st);
    if (st === 'years') await snap('39-prologue-years', st);
    await page.keyboard.press('Space');
    await page.waitForTimeout(300);
  }
  await waitForScene(page, 'Home', 60000);
  expect(looked).toBe(true);
  expect(pageErrors(page)).toEqual([]);
});

test('the prologue can be skipped', async ({ page }) => {
  await boot(page);
  await waitForScene(page, 'Title');
  await page.evaluate(() => {
    window.__ledger!.newDebugSession('PROSKIP');
    window.__ledger!.goto('Prologue');
  });
  await waitForScene(page, 'Prologue');
  await page.waitForTimeout(1500);
  await page.keyboard.press('s');
  await waitForScene(page, 'Home', 20000);
  expect(pageErrors(page)).toEqual([]);
});
