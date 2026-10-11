import { test, expect, type Page } from '@playwright/test';
import { boot, waitForScene, shot, pageErrors } from './helpers';

type Evening = { testJournal(): void; testLetter(): void; testMemory(id: string): void; testDream(id: string): void; testBroadcast(): string[]; dialogue: { close(): void } | null; modal: { close(): void } | null };
const evening = (page: Page) => page.evaluateHandle(() => window.__ledger!.game.scene.getScene('Evening') as unknown as Evening);

async function at(page: Page, day: number, scene: string, knows: string[] = []) {
  await waitForScene(page, 'Title');
  await page.evaluate(
    ({ day, scene, knows }) => {
      window.__ledger!.newDebugSession('INNER');
      const s = window.__ledger!.services.session! as unknown as { state: { day: number; phase: string; flags: Record<string, unknown> }; learn(e: string[]): void };
      s.state.day = day;
      s.state.phase = scene === 'Evening' ? 'evening' : 'morning';
      // No memories by surprise: the test plays the one it wants.
      for (const id of ['mem.rain', 'mem.heron', 'mem.oranges', 'mem.lullaby', 'mem.lamp', 'mem.quince']) s.state.flags[`memory:${id}`] = true;
      s.learn(knows);
      (s as unknown as { unlock(t: string[]): void }).unlock(['rulebook', 'crossref', 'stamps', 'terminal', 'magnifier', 'phone', 'tube', 'carbon', 'handwriting']);
      window.__ledger!.goto(scene);
    },
    { day, scene, knows },
  );
  await waitForScene(page, scene);
  await page.waitForTimeout(1200);
}

test('the thought in the margin, and lingering on it', async ({ page }) => {
  await boot(page);
  await at(page, 8, 'Desk');
  const found = await page.evaluate(async () => {
    const d = window.__ledger!.game.scene.getScene('Desk') as unknown as { testDismissDialogue(): void; testCallNext(): void; testStamp(): void; testState(): string; currentCase(): { id: string } | null };
    const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
    for (let i = 0; i < 12; i++) {
      d.testDismissDialogue();
      await wait(60);
    }
    for (let n = 0; n < 8; n++) {
      for (let t = 0; t < 60 && d.testState() !== 'idle'; t++) {
        d.testDismissDialogue();
        await wait(100);
      }
      d.testCallNext();
      for (let t = 0; t < 60 && d.testState() !== 'serving'; t++) await wait(100);
      if (d.currentCase()?.id === 'd8.marrow') return true;
      d.testStamp();
    }
    return false;
  });
  expect(found).toBe(true);
  await page.waitForTimeout(3600);
  await shot(page, '60-margin-thought');
  // Linger: hover the pencilled note.
  const box = (await page.locator('canvas').boundingBox())!;
  await page.mouse.move(box.x + (60 * box.width) / 640, box.y + (28 * box.height) / 360);
  await page.waitForTimeout(3500);
  await shot(page, '61-margin-linger');
  expect(pageErrors(page)).toEqual([]);
});

test('the journal, a letter, a memory, a dream, the wireless', async ({ page }) => {
  await boot(page);
  await at(page, 19, 'Evening', ['clue.seed-requisition', 'clue.map-blank', 'clue.withdrawn-order', 'trait.moth-name']);
  const e = await evening(page);
  await e.evaluate((x) => {
    x.dialogue?.close();
    x.testJournal();
  });
  await page.waitForTimeout(600);
  await shot(page, '62-journal');
  await e.evaluate((x) => {
    x.modal?.close();
    x.testLetter();
  });
  await page.waitForTimeout(500);
  await shot(page, '63-unsent-letter');
  await e.evaluate((x) => {
    x.modal?.close();
    x.testMemory('mem.quince');
  });
  await page.waitForTimeout(2200);
  await shot(page, '64-memory-warm');
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press('Space');
    await page.waitForTimeout(200);
  }
  const radio = await e.evaluate((x) => x.testBroadcast());
  expect(radio.length).toBeGreaterThan(0);
  await page.waitForTimeout(400);
  await shot(page, '65-wireless');
  await e.evaluate((x) => x.testDream('dream.headstone'));
  await page.waitForTimeout(2600);
  await page.keyboard.press('Space');
  await page.waitForTimeout(1200);
  await shot(page, '66-dream');
  expect(pageErrors(page)).toEqual([]);
});

test('the street: neighbours, rhymes, the heron in chalk', async ({ page }) => {
  await boot(page);
  await at(page, 23, 'Commute');
  await page.waitForTimeout(600);
  await shot(page, '67-street-day23');
  const caption = await page.evaluate(() => (window.__ledger!.game.scene.getScene('Commute') as unknown as { caption: { text: string } }).caption.text);
  expect(caption).toMatch(/Hadley/);
  expect(pageErrors(page)).toEqual([]);
});
