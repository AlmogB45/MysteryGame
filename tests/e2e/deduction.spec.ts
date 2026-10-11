import { test, expect, type Page } from '@playwright/test';
import { boot, waitForScene, shot, pageErrors } from './helpers';

async function setup(page: Page, day: number, tools: string[]) {
  await page.evaluate(
    ({ day, tools }) => {
      window.__ledger!.newDebugSession('DEDUCTE2E');
      const s = window.__ledger!.services.session! as unknown as {
        state: { day: number; phase: string };
        unlock(t: string[]): void;
        learn(e: string[]): void;
        archive: { viewCard(c: unknown): void; noteFor(c: unknown): unknown };
        addNote(n: unknown): boolean;
        content: { cardById: Map<string, unknown> };
      };
      s.state.day = day;
      s.state.phase = 'evening';
      s.unlock(tools);
      s.learn(['person.penhallow', 'person.coyle', 'person.rook', 'cause.transposed-number', 'cause.sanatorium-mixup', 'place.varrow-sanatorium', 'cause.backdated', 'cause.pension-fraud']);
      for (const id of ['g.lantern-register', 'g.stides-list', 'g.wren-notice']) {
        const card = s.content.cardById.get(id);
        s.archive.viewCard(card);
        s.addNote(s.archive.noteFor(card));
      }
    },
    { day, tools },
  );
}

test('pinboard: cards, string, assertion sheet, batch of three', async ({ page }) => {
  await boot(page);
  await waitForScene(page, 'Title');
  await setup(page, 12, ['pinboard', 'archive']);
  await page.evaluate(() => window.__ledger!.goto('Pinboard'));
  await waitForScene(page, 'Pinboard');
  await page.waitForTimeout(800);
  await shot(page, '40-pinboard');
  const confirmed = await page.evaluate(() => {
    const sc = window.__ledger!.game.scene.getScene('Pinboard') as unknown as { testOpenSheet(): void; testFill(a: string, s: number, e: string): string[] };
    sc.testOpenSheet();
    sc.testFill('ch1.penhallow', 0, 'person.penhallow');
    sc.testFill('ch1.penhallow', 1, 'cause.transposed-number');
    sc.testFill('ch1.coyle', 0, 'person.coyle');
    sc.testFill('ch1.coyle', 1, 'cause.sanatorium-mixup');
    sc.testFill('ch1.coyle', 2, 'place.varrow-sanatorium');
    sc.testFill('ch1.rook', 0, 'person.rook');
    sc.testFill('ch1.rook', 1, 'cause.backdated');
    return sc.testFill('ch1.rook', 2, 'cause.pension-fraud');
  });
  expect(confirmed.length).toBe(3);
  await page.waitForTimeout(400);
  await shot(page, '41-assertions-certain');
  expect(pageErrors(page)).toEqual([]);
});

test('archive: cabinets, fiche reader', async ({ page }) => {
  await boot(page);
  await waitForScene(page, 'Title');
  await setup(page, 14, ['pinboard', 'archive']);
  await page.evaluate(() => window.__ledger!.goto('Archive'));
  await waitForScene(page, 'Archive');
  await page.waitForTimeout(600);
  await page.keyboard.press('Space');
  await page.evaluate(() => {
    const sc = window.__ledger!.game.scene.getScene('Archive') as unknown as { dialogue: { close(): void } | null };
    sc.dialogue?.close();
  });
  await shot(page, '42-archive');
  await page.evaluate(() => (window.__ledger!.game.scene.getScene('Archive') as unknown as { testRead(id: string): void }).testRead('g.lantern-register'));
  await page.waitForTimeout(400);
  await shot(page, '43-fiche-register');
  await page.evaluate(() => (window.__ledger!.game.scene.getScene('Archive') as unknown as { testRead(id: string): void }).testRead('c.roster'));
  await page.waitForTimeout(400);
  await shot(page, '44-fiche-roster');
  expect(pageErrors(page)).toEqual([]);
});

test('desk tools: map cabinet and UV', async ({ page }) => {
  await boot(page);
  await waitForScene(page, 'Title');
  await page.evaluate(() => {
    window.__ledger!.newDebugSession('TOOLS');
    const s = window.__ledger!.services.session! as unknown as { state: { day: number; phase: string; flags: Record<string, unknown> }; unlock(t: string[]): void };
    s.state.day = 17;
    s.state.phase = 'morning';
    s.unlock(['magnifier', 'uv', 'maps', 'tube', 'handwriting', 'carbon', 'stamps', 'crossref', 'rulebook', 'terminal']);
    s.state.flags['map.rev7'] = true;
    window.__ledger!.goto('Desk');
  });
  await waitForScene(page, 'Desk');
  await page.waitForTimeout(1000);
  await page.evaluate(() => {
    const d = window.__ledger!.game.scene.getScene('Desk') as unknown as { testDismissDialogue(): void; tools: { openMaps(): void } };
    d.testDismissDialogue();
    d.tools.openMaps();
  });
  await page.waitForTimeout(500);
  await shot(page, '45-map-cabinet');
  expect(pageErrors(page)).toEqual([]);
});
