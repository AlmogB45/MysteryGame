import { test, expect, type Page } from '@playwright/test';
import { boot, waitForScene, shot, pageErrors } from './helpers';

type Desk = {
  testCallNext(): void;
  testStamp(s: string): void;
  testPress(s: string): void;
  testState(): string;
  testDismissDialogue(): void;
  testToggleCompare(): void;
  testSelect(ref: unknown): void;
  testFoldAll(): void;
  testQuestion(): string;
  testCoach(a: string): void;
  currentCase(): { id: string; expected: string[]; docs: { id: string; type: string }[] } | null;
};

const desk = (page: Page) => page.evaluateHandle(() => window.__ledger!.game.scene.getScene('Desk') as unknown as Desk);
const waitState = (page: Page, st: string) => page.waitForFunction((s) => (window.__ledger!.game.scene.getScene('Desk') as unknown as Desk).testState() === s, st, { timeout: 20000 });

async function toDesk(page: Page, seed: string) {
  await waitForScene(page, 'Title');
  await page.evaluate((s) => {
    window.__ledger!.newDebugSession(s);
    window.__ledger!.goto('Desk');
  }, seed);
  await waitForScene(page, 'Desk');
  await page.waitForTimeout(900);
}

test('inspect: a discrepancy is strung in red, questioned, tidied, stamped', async ({ page }) => {
  await boot(page);
  await toDesk(page, 'DESKFEEL');
  const d = await desk(page);
  for (let i = 0; i < 8; i++) {
    await d.evaluate((x) => x.testDismissDialogue());
    await page.waitForTimeout(60);
  }
  await waitState(page, 'idle');
  // Case 1 (clean): approve.
  await d.evaluate((x) => x.testCallNext());
  await waitState(page, 'serving');
  await d.evaluate((x) => x.testStamp(x.currentCase()!.expected[0]!));
  await waitState(page, 'idle');
  // Case 2: the name on the form is misspelt.
  await d.evaluate((x) => x.testCallNext());
  await waitState(page, 'serving');
  await page.waitForTimeout(600);
  const c = await d.evaluate((x) => x.currentCase()!);
  const form = c.docs.find((x) => x.type.startsWith('form_'))!;
  const id = c.docs.find((x) => x.type === 'id_booklet')!;
  await d.evaluate((x) => x.testToggleCompare());
  await d.evaluate((x, f) => x.testSelect({ kind: 'field', docId: f, field: 'name' }), form.id);
  await page.waitForTimeout(250);
  await shot(page, '20-inspect-first-click');
  await d.evaluate((x, f) => x.testSelect({ kind: 'field', docId: f, field: 'name' }), id.id);
  await page.waitForTimeout(500);
  await shot(page, '21-inspect-discrepancy');
  const findings = await page.evaluate(() => {
    const s = (window.__ledger!.services.session as unknown as { shift: { findings: Map<string, unknown[]>; current: { id: string } } }).shift;
    return (s.findings.get(s.current.id) ?? []).length;
  });
  expect(findings).toBe(1);
  // A matching pair: no penalty, a green MATCH.
  const before = await page.evaluate(() => (window.__ledger!.services.session as unknown as { state: { meters: { standing: number } } }).state.meters.standing);
  await d.evaluate((x, f) => x.testSelect({ kind: 'field', docId: f, field: 'ledgerNo' }), form.id);
  await d.evaluate((x, f) => x.testSelect({ kind: 'field', docId: f, field: 'name' }), id.id);
  const after = await page.evaluate(() => (window.__ledger!.services.session as unknown as { state: { meters: { standing: number } } }).state.meters.standing);
  expect(after).toBe(before);
  const answer = await d.evaluate((x) => x.testQuestion());
  await page.waitForTimeout(900);
  await shot(page, '22-question');
  expect(answer.length).toBeGreaterThan(0);
  await d.evaluate((x) => x.testToggleCompare());
  await d.evaluate((x) => x.testFoldAll());
  await page.waitForTimeout(700);
  await shot(page, '23-tidy-folded');
  // The stamp press (animated).
  await d.evaluate((x) => x.testPress(x.currentCase()!.expected[0]!));
  await page.waitForTimeout(140);
  await shot(page, '24-stamp-press');
  await page.waitForTimeout(400);
  await shot(page, '25-stamp-impression');
  await waitState(page, 'idle');
  expect(pageErrors(page)).toEqual([]);
});

test('coach marks walk a new clerk through the first case', async ({ page }) => {
  await boot(page, '?tutorials');
  await toDesk(page, 'COACH');
  const d = await desk(page);
  // Oske's intro first.
  for (let i = 0; i < 12; i++) {
    await d.evaluate((x) => x.testDismissDialogue());
    await page.waitForTimeout(80);
  }
  await waitState(page, 'idle');
  await page.waitForTimeout(800);
  await shot(page, '26-coach-window');
  // Through the three steps of "The window" (two Next, then ring the bell).
  for (let i = 0; i < 2; i++) {
    await d.evaluate((x) => x.testCoach('next'));
    await page.waitForTimeout(250);
  }
  await shot(page, '27-coach-bell');
  await page.keyboard.press('Space');
  await waitState(page, 'serving');
  await page.waitForTimeout(1200);
  await shot(page, '28-coach-first-case');
  const seen = await page.evaluate(() => window.__ledger!.services.settings.tutorialsSeen);
  expect(seen).toContain('desk.basics');
  void d;
  expect(pageErrors(page)).toEqual([]);
});
