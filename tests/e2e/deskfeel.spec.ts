import { test, expect, type Page } from '@playwright/test';
import { boot, waitForScene, shot, pageErrors } from './helpers';

type Ref = { kind: string; docId?: string; field?: string };
type Desk = {
  testCallNext(): void;
  testStamp(s?: string): void;
  testPress(a: string, fx?: number, fy?: number, solve?: boolean): void;
  testState(): string;
  testDismissDialogue(): void;
  testThread(a: Ref, b: Ref): string;
  testCircle(r: Ref): void;
  testSlip(v: string | null, s: string | null): void;
  testOpenPicker(w: string): void;
  testCloseOverlay(): void;
  testFoldAll(): void;
  testFold(id: string): void;
  testMode(m: string): void;
  testQuestion(): string;
  testCoach(a: string): void;
  testTray(): void;
  testGrabAudit(): { doc: string; folded: boolean; rotation: number; inside: number; outside: number; misses: number; cornerMisses: number }[];
  testSpreadAllTypes(rot: number, fold: boolean): void;
  currentCase(): { id: string; expected: string[]; docs: { id: string; type: string; values: Record<string, string> }[] } | null;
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

test('the new desk: thread, pen, slip, a heavy CONTESTED stamp, and Oske’s tray', async ({ page }) => {
  await boot(page);
  await toDesk(page, 'DESKFEEL');
  const d = await desk(page);
  for (let i = 0; i < 10; i++) {
    await d.evaluate((x) => x.testDismissDialogue());
    await page.waitForTimeout(60);
  }
  await waitState(page, 'idle');
  // Case 1 (clean): thread, then SO RECORDED with the full press.
  await d.evaluate((x) => x.testCallNext());
  await waitState(page, 'serving');
  await page.waitForTimeout(700);
  await shot(page, '20-new-desk');
  await d.evaluate((x) => x.testPress('RECORD'));
  await page.waitForTimeout(380);
  await shot(page, '21-stamp-record-impact');
  await waitState(page, 'idle');
  // Case 2: the name on the form is misspelt.
  await d.evaluate((x) => x.testCallNext());
  await waitState(page, 'serving');
  await page.waitForTimeout(700);
  const c = await d.evaluate((x) => x.currentCase()!);
  const form = c.docs.find((x) => x.type.startsWith('form_'))!;
  const id = c.docs.find((x) => x.type === 'id_booklet')!;
  await d.evaluate((x) => x.testMode('thread'));
  const r = await d.evaluate((x, [f, b]) => x.testThread({ kind: 'field', docId: f, field: 'name' }, { kind: 'field', docId: b, field: 'name' }), [form.id, id.id]);
  expect(r).toBe('mismatch');
  await page.waitForTimeout(300);
  await shot(page, '22-thread-mismatch');
  await d.evaluate((x, f) => x.testCircle({ kind: 'field', docId: f, field: 'name' }), form.id);
  await page.waitForTimeout(200);
  await d.evaluate((x) => x.testOpenPicker('value'));
  await page.waitForTimeout(300);
  await shot(page, '23-slip-values');
  await d.evaluate((x) => x.testCloseOverlay());
  await d.evaluate((x, [v, s]) => x.testSlip(v, s), [id.values.name ?? '', id.id]);
  await page.waitForTimeout(300);
  await shot(page, '24-slip-filled');
  const answer = await d.evaluate((x) => x.testQuestion());
  expect(answer.length).toBeGreaterThan(0);
  await d.evaluate((x) => x.testPress('CONTEST', 0.7, 0.35, false));
  await page.waitForTimeout(330);
  await shot(page, '25-stamp-contest-impact');
  await waitState(page, 'idle');
  const v = await page.evaluate(() => {
    const s = (window.__ledger!.services.session as unknown as { shift: { verdicts: { action: string; correct: boolean; slipResult: string }[] } }).shift;
    return s.verdicts.map((x) => ({ action: x.action, correct: x.correct, slip: x.slipResult }));
  });
  expect(v[1]).toEqual({ action: 'CONTEST', correct: true, slip: 'full' });
  // Case 3 (expired booklet): tidy, then solve; case 4 (Q file): the tray.
  await d.evaluate((x) => x.testCallNext());
  await waitState(page, 'serving');
  await page.waitForTimeout(600);
  await d.evaluate((x) => x.testFoldAll());
  await page.waitForTimeout(600);
  await shot(page, '26-tidy-folded-corners');
  await d.evaluate((x) => x.testStamp());
  await waitState(page, 'idle');
  await d.evaluate((x) => x.testCallNext());
  await waitState(page, 'serving');
  await page.waitForTimeout(600);
  await d.evaluate((x) => x.testTray());
  await waitState(page, 'idle');
  const all = await page.evaluate(() => (window.__ledger!.services.session as unknown as { shift: { verdicts: { correct: boolean }[] } }).shift.verdicts.map((x) => x.correct));
  expect(all).toEqual([true, true, true, true]);
  expect(pageErrors(page)).toEqual([]);
});

test('grab areas match what is drawn, for every document type, rotated and folded', async ({ page }) => {
  await boot(page);
  await toDesk(page, 'GRAB');
  const d = await desk(page);
  for (let i = 0; i < 10; i++) await d.evaluate((x) => x.testDismissDialogue());
  for (const [rot, fold] of [[0, false], [0.3, false], [0.3, true], [0, true]] as const) {
    await d.evaluate((x, [r, f]) => x.testSpreadAllTypes(r as number, f as boolean), [rot, fold]);
    await page.waitForTimeout(150);
    const audit = await d.evaluate((x) => x.testGrabAudit());
    expect(audit.length).toBeGreaterThan(15);
    const bad = audit.filter((a) => a.misses > 0 || a.cornerMisses > 0);
    expect(bad, `rot ${rot} fold ${fold}`).toEqual([]);
    if (rot && !fold) await shot(page, '27-all-papers-rotated');
    if (fold && rot) await shot(page, '28-all-papers-folded');
  }
  expect(pageErrors(page)).toEqual([]);
});

test('coach marks walk a new clerk through the first case', async ({ page }) => {
  await boot(page, '?tutorials');
  await toDesk(page, 'COACH');
  const d = await desk(page);
  for (let i = 0; i < 14; i++) {
    await d.evaluate((x) => x.testDismissDialogue());
    await page.waitForTimeout(80);
  }
  await waitState(page, 'idle');
  await page.waitForTimeout(800);
  await shot(page, '29-coach-window');
  for (let i = 0; i < 2; i++) {
    await d.evaluate((x) => x.testCoach('next'));
    await page.waitForTimeout(250);
  }
  await page.keyboard.press('Space');
  await page.waitForTimeout(600);
  // "Two powers" (no steps) may queue; dismiss it if it is up.
  await waitState(page, 'serving');
  await page.waitForTimeout(1200);
  await shot(page, '30-coach-first-case');
  const seen = await page.evaluate(() => window.__ledger!.services.settings.tutorialsSeen);
  expect(seen).toContain('desk.basics');
  expect(pageErrors(page)).toEqual([]);
});
