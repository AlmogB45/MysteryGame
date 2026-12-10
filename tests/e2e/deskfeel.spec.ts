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
  testZoneAudit(): string[];
  currentCase(): { id: string; expected: string[]; docs: { id: string; type: string; values: Record<string, string> }[] } | null;
};

const desk = (page: Page) => page.evaluateHandle(() => window.__ledger!.game.scene.getScene('Desk') as unknown as Desk);
const waitState = (page: Page, st: string) =>
  page.waitForFunction((s) => (window.__ledger!.game.scene.getScene('Desk') as unknown as Desk).testState() === s, st, { timeout: 20000 }).catch(async (e: Error) => {
    // B-016: say where the desk actually was, so a timeout is a diagnosis rather than a mystery.
    const where = await page.evaluate(() => ({
      state: (window.__ledger!.game.scene.getScene('Desk') as unknown as Desk).testState(),
      scenes: window.__ledger!.activeScenes(),
    }));
    throw new Error(`waiting for desk state "${st}": ${JSON.stringify(where)}\n${e.message}`);
  });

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
  const form = c.docs.find((x) => x.type.startsWith('form_') || x.type.startsWith('permit_'))!;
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
    // Every entry can be circled where it is drawn (the R-3 Name line used to swallow its revision box).
    if (!fold) expect(await d.evaluate((x) => x.testZoneAudit())).toEqual([]);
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

type InkDesk = Desk & {
  testInk(fx: number, fy: number, farX?: number, farY?: number): Promise<{ dw: number; dh: number; marks: { x: number; y: number; action?: string }[]; here: number; far: number; strays: number }>;
  testCornerAt(id: string): { x: number; y: number } | null;
  testFolded(id: string): boolean;
  testFocused(): string | null;
};

/** Game pixels → page pixels (the canvas is scaled by an integer zoom and centred). */
async function toPage(page: Page, p: { x: number; y: number }): Promise<{ x: number; y: number }> {
  const box = (await page.locator('canvas').boundingBox())!;
  return { x: box.x + (p.x * box.width) / 640, y: box.y + (p.y * box.height) / 360 };
}

test('the stamp lands exactly where it is pressed, clipped to the paper', async ({ page }) => {
  await boot(page);
  await toDesk(page, 'INKSPOT');
  const d = (await desk(page)) as unknown as import('@playwright/test').JSHandle<InkDesk>;
  for (let i = 0; i < 10; i++) await d.evaluate((x) => x.testDismissDialogue());
  await waitState(page, 'idle');
  await d.evaluate((x) => x.testCallNext());
  await waitState(page, 'serving');
  await page.waitForTimeout(700);
  // Off-centre, on a (slightly rotated) paper.
  await d.evaluate((x) => x.testPress('RECORD', 0.3, 0.4));
  await page.waitForTimeout(900);
  const a = await d.evaluate((x) => x.testInk(0.3, 0.4));
  expect(a.marks).toHaveLength(1);
  expect(Math.abs(a.marks[0]!.x - a.dw * 0.3)).toBeLessThan(1.5);
  expect(Math.abs(a.marks[0]!.y - a.dh * 0.4)).toBeLessThan(1.5);
  expect(a.here).toBeGreaterThan(0.2);
  expect(a.far).toBe(0);
  expect(a.strays).toBe(0);
  await waitState(page, 'idle');
  // Hard against the corner: the mark is kept, the ink stops at the paper's edge.
  await d.evaluate((x) => x.testCallNext());
  await waitState(page, 'serving');
  await page.waitForTimeout(700);
  await d.evaluate((x) => x.testPress('CONTEST', 0.985, 0.97));
  await page.waitForTimeout(900);
  const b = await d.evaluate((x) => x.testInk(0.975, 0.96));
  const edge = b.marks[b.marks.length - 1]!;
  expect(edge.x).toBeLessThanOrEqual(b.dw);
  expect(edge.y).toBeLessThanOrEqual(b.dh);
  expect(b.here).toBeGreaterThan(0.1);
  expect(b.strays).toBe(0);
  await shot(page, '31-imprint-clipped-at-edge');
  expect(pageErrors(page)).toEqual([]);
});

test('papers fold only by the dog-ear corner — mouse and keyboard', async ({ page }) => {
  await boot(page);
  await toDesk(page, 'DOGEAR');
  const d = (await desk(page)) as unknown as import('@playwright/test').JSHandle<InkDesk>;
  for (let i = 0; i < 10; i++) await d.evaluate((x) => x.testDismissDialogue());
  await waitState(page, 'idle');
  await d.evaluate((x) => x.testCallNext());
  await waitState(page, 'serving');
  await page.waitForTimeout(900);
  const c = await d.evaluate((x) => x.currentCase()!);
  const target = c.docs[c.docs.length - 1]!.id;
  // Double-clicking the paper body does nothing now.
  const corner = (await d.evaluate((x, id) => x.testCornerAt(id), target))!;
  const body = await toPage(page, { x: corner.x - 30, y: corner.y + 30 });
  await page.mouse.dblclick(body.x, body.y);
  await page.waitForTimeout(300);
  expect(await d.evaluate((x, id) => x.testFolded(id), target)).toBe(false);
  // Hover the corner (it lifts), click it: folded.
  const p = await toPage(page, (await d.evaluate((x, id) => x.testCornerAt(id), target))!);
  await page.mouse.move(p.x, p.y);
  await page.waitForTimeout(250);
  await shot(page, '32-corner-hover');
  await page.mouse.down();
  await page.mouse.up();
  await page.waitForTimeout(500);
  expect(await d.evaluate((x, id) => x.testFolded(id), target)).toBe(true);
  await shot(page, '33-corner-folded');
  // Click the folded slip's corner: it opens again.
  const p2 = await toPage(page, (await d.evaluate((x, id) => x.testCornerAt(id), target))!);
  await page.mouse.click(p2.x, p2.y);
  await page.waitForTimeout(500);
  expect(await d.evaluate((x, id) => x.testFolded(id), target)).toBe(false);
  // Keyboard: ] focuses a paper, C folds it by its corner.
  await page.keyboard.press(']');
  await page.waitForTimeout(150);
  const focused = await d.evaluate((x) => x.testFocused());
  expect(focused).not.toBeNull();
  await page.keyboard.press('c');
  await page.waitForTimeout(500);
  expect(await d.evaluate((x, id) => x.testFolded(id), focused!)).toBe(true);
  expect(pageErrors(page)).toEqual([]);
});

test('ESC at the desk: puts the stamp down first, then pauses (clock stopped, no saving mid-shift)', async ({ page }) => {
  await boot(page);
  await toDesk(page, 'PAUSEDESK');
  const d = await desk(page);
  for (let i = 0; i < 10; i++) await d.evaluate((x) => x.testDismissDialogue());
  await waitState(page, 'idle');
  await d.evaluate((x) => x.testCallNext());
  await waitState(page, 'serving');
  const clock = () => page.evaluate(() => (window.__ledger!.services.session! as unknown as { shift: { clock: number } }).shift.clock);
  const scenes = () => page.evaluate(() => window.__ledger!.activeScenes());
  // A stamp in hand: the first ESC only puts it back.
  await page.keyboard.press('1');
  await page.waitForTimeout(200);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  expect(await scenes()).not.toContain('Pause');
  // Nothing in hand: the pause menu, and the desk (with its clock) stops.
  await page.keyboard.press('Escape');
  await waitForScene(page, 'Pause');
  expect(await page.evaluate(() => window.__ledger!.game.scene.isPaused('Desk'))).toBe(true);
  const before = await clock();
  await page.waitForTimeout(2500);
  expect(await clock()).toBe(before);
  await shot(page, '34-desk-pause');
  // ESC again: back to the same case, still serving, and the menu does not reopen.
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);
  expect(await scenes()).not.toContain('Pause');
  expect(await page.evaluate(() => window.__ledger!.game.scene.isPaused('Desk'))).toBe(false);
  expect(await d.evaluate((x) => x.testState())).toBe('serving');
  // The Handbook is reachable from the desk's pause menu.
  await page.keyboard.press('Escape');
  await waitForScene(page, 'Pause');
  await page.evaluate(() => window.__ledger!.game.scene.start('Handbook', { from: 'Pause' }));
  await waitForScene(page, 'Handbook');
  expect(pageErrors(page)).toEqual([]);
});

test('shift timer off: the day still moves case by case, and it ends (END SHIFT, or the bell after quota + 2)', async ({ page }) => {
  await boot(page);
  await page.evaluate(() => (window.__ledger!.services as unknown as { updateSettings(s: object): void }).updateSettings({ timer: 'off' }));
  await toDesk(page, 'TIMEROFF');
  const d = await desk(page);
  for (let i = 0; i < 10; i++) await d.evaluate((x) => x.testDismissDialogue());
  await waitState(page, 'idle');
  const clock = () => page.evaluate(() => (window.__ledger!.services.session! as unknown as { shift: { clock: number } }).shift.clock);
  const quota = await page.evaluate(() => (window.__ledger!.services.session! as unknown as { shift: { plan: { quota: number } } }).shift.plan.quota);
  const t0 = await clock();
  expect(await page.evaluate(() => window.__ledger!.activeScenes())).toContain('Desk');
  let served = 0;
  for (let i = 0; i < quota + 4; i++) {
    // The last one has walked off before the bell is rung again (a bell while they leave is ignored).
    for (let k = 0; k < 30 && !['idle', 'report', 'closing'].includes(await d.evaluate((x) => x.testState())); k++) await page.waitForTimeout(200);
    const st = await d.evaluate((x) => x.testState());
    if (st === 'report' || st === 'closing') break;
    await d.evaluate((x) => {
      x.testDismissDialogue();
      x.testCallNext();
    });
    // They walk in and turn to face the clerk (D-047) before the papers come across.
    for (let k = 0; k < 16 && (await d.evaluate((x) => x.testState())) === 'arriving'; k++) await page.waitForTimeout(200);
    if ((await d.evaluate((x) => x.testState())) !== 'serving') continue;
    await d.evaluate((x) => x.testStamp());
    served++;
    await page.waitForTimeout(2600);
    if (served === 1) expect(await clock()).toBeGreaterThan(t0 + 30);
  }
  await page.waitForFunction(() => ['report', 'closing'].includes((window.__ledger!.game.scene.getScene('Desk') as unknown as { testState(): string }).testState()), undefined, { timeout: 20000 });
  expect(served).toBeLessThanOrEqual(quota + 2);
  expect(pageErrors(page)).toEqual([]);
});
