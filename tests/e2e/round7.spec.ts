import { test, expect, type Page } from '@playwright/test';
import { boot, waitForScene, shot, pageErrors } from './helpers';

/**
 * Round 7 (docs/DESK_REDESIGN.md §13), played with the real mouse: a booklet and one permit; a pin goes
 * in at each end of a thread, the thread is drawn taut and MISMATCH lands with its sound; the reading
 * tag says what a click will do; a contest from a permit's printed CONDITIONS; the stamp is carried on
 * a spring and comes down with its thump. People mutter as they speak.
 */
type Ref = { kind: string; docId?: string; field?: string };
type Desk = {
  testDismissDialogue(): void;
  testCoach(a: 'next' | 'dismiss'): void;
  testCallNext(): void;
  testStamp(): void;
  testState(): string;
  testAnchor(r: Ref): { x: number; y: number } | null;
  testDocs(): { id: string; type: string; values: Record<string, string> }[];
  testContestOptions(): { threadId: string; slip: { field: string; value: string | null; source: string | null } }[];
  testSlipNow(): { field: string; value: string | null; source: string | null } | null;
  testHeld(): string | null;
  testPins(): number;
  testReadTag(): string | null;
  testStampPose(): { x: number; y: number; rot: number } | null;
  testQueueGenerated(form: string, outcome: string, error: string | null, seed?: string): string;
  threading(): boolean;
  testCompare(on?: boolean): boolean;
  shift: { currentThreads(): { result: string }[]; verdicts: { caseId: string; slipResult: string | null; correct: boolean }[] };
};
const desk = (page: Page) => page.evaluateHandle(() => window.__ledger!.game.scene.getScene('Desk') as unknown as Desk);

async function point(page: Page, x: number, y: number): Promise<{ x: number; y: number }> {
  const box = (await page.locator('canvas').boundingBox())!;
  return { x: box.x + (x * box.width) / 640, y: box.y + (y * box.height) / 360 };
}
async function click(page: Page, x: number, y: number): Promise<void> {
  const p = await point(page, x, y);
  await page.mouse.move(p.x, p.y, { steps: 3 });
  await page.mouse.click(p.x, p.y);
  await page.waitForTimeout(220);
}

/** Every sound the game asks for from now on (keys, in order). */
async function listen(page: Page): Promise<void> {
  await page.evaluate(() => {
    const a = (window.__ledger!.services as unknown as { audio: { sfx(k: string, o?: unknown): void } }).audio;
    const heard: string[] = [];
    (window as unknown as { __heard: string[] }).__heard = heard;
    const sfx = a.sfx.bind(a);
    a.sfx = (k: string, o?: unknown) => {
      heard.push(k);
      sfx(k, o);
    };
  });
}
const heard = (page: Page) => page.evaluate(() => (window as unknown as { __heard: string[] }).__heard.slice());

/** Day 4 at the desk, with a case of this permit and fault next at the window. */
async function serve(page: Page, form: string, outcome: string, error: string | null): Promise<{ permit: { id: string; values: Record<string, string> }; booklet: { id: string; values: Record<string, string> } }> {
  await boot(page);
  await waitForScene(page, 'Title');
  await page.evaluate(() => {
    window.__ledger!.newDebugSession('ROUND7');
    const s = window.__ledger!.services.session! as unknown as { debugJumpToDay(d: number, sc: string): void };
    s.debugJumpToDay(4, 'Desk');
    window.__ledger!.goto('Desk');
  });
  await waitForScene(page, 'Desk');
  await listen(page);
  const d = await desk(page);
  await d.evaluate(
    async (x, [f, o, e]) => {
      const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
      for (let t = 0; t < 80 && x.testState() !== 'idle'; t++) {
        x.testDismissDialogue();
        x.testCoach('dismiss');
        await wait(100);
      }
      x.testQueueGenerated(f as string, o as string, e as string | null);
      x.testCallNext();
      for (let t = 0; t < 60 && x.testState() !== 'serving'; t++) await wait(100);
      await wait(900);
      x.testCoach('dismiss');
    },
    [form, outcome, error],
  );
  const docs = await d.evaluate((x) => x.testDocs());
  expect(docs.map((x) => x.type).sort()).toEqual(['id_booklet', `permit_${{ RP: 'residence', WP: 'work', VP: 'visit', PP: 'provision' }[form]}`].sort());
  return { permit: docs.find((x) => x.type.startsWith('permit_'))!, booklet: docs.find((x) => x.type === 'id_booklet')! };
}

test('a permit’s name against the booklet: pins, a taut thread, MISMATCH with its sound, and the reading tag', async ({ page }) => {
  const { permit, booklet } = await serve(page, 'RP', 'AMEND', 'permit-name');
  const d = await desk(page);
  const a = (await d.evaluate((x, id) => x.testAnchor({ kind: 'field', docId: id, field: 'name' }), permit.id))!;
  const b = (await d.evaluate((x, id) => x.testAnchor({ kind: 'field', docId: id, field: 'name' }), booklet.id))!;
  // Hovering an entry: the tag reads it large and says what a click does.
  const pa = await point(page, a.x, a.y);
  await page.mouse.move(pa.x, pa.y, { steps: 4 });
  await page.waitForTimeout(350);
  expect(await d.evaluate((x) => x.testReadTag())).toContain(permit.values.name);
  // The thread still in its box: the tag says how to compare.
  expect(await d.evaluate((x) => x.testReadTag())).toContain('compare it with another');
  await click(page, 47, 340);
  expect(await d.evaluate((x) => x.testCompare())).toBe(true);
  expect(await heard(page)).toContain('sfx.spool_take');
  await page.mouse.move(pa.x, pa.y, { steps: 4 });
  await page.waitForTimeout(350);
  expect(await d.evaluate((x) => x.testReadTag())).toContain('pin the thread here');
  // First end: a pin goes in.
  await click(page, a.x, a.y);
  expect(await d.evaluate((x) => x.testPins())).toBe(1);
  expect(await heard(page)).toContain('sfx.pin_tap');
  const pb = await point(page, b.x, b.y);
  await page.mouse.move(pb.x, pb.y, { steps: 5 });
  await page.waitForTimeout(350);
  expect(await d.evaluate((x) => x.testReadTag())).toContain('tie the thread here');
  await shot(page, '80-round7-loose-pin');
  // Second end: the second pin, the thread drawn taut, then MISMATCH.
  await page.mouse.click(pb.x, pb.y);
  await page.waitForTimeout(500);
  expect(await d.evaluate((x) => x.testPins())).toBe(2);
  expect(await d.evaluate((x) => x.shift.currentThreads().map((t) => t.result))).toEqual(['mismatch']);
  const sounds = await heard(page);
  expect(sounds).toEqual(expect.arrayContaining(['sfx.thread_taut', 'sfx.thread_mismatch']));
  expect(sounds.indexOf('sfx.thread_taut')).toBeLessThan(sounds.indexOf('sfx.thread_mismatch'));
  await shot(page, '81-round7-mismatch');
  // Contest it: the permit's end is wrong; the booklet's name is the truth.
  await page.keyboard.press('2');
  await page.waitForTimeout(400);
  const opts = await d.evaluate((x) => x.testContestOptions());
  const i = opts.findIndex((o) => o.slip.field === `${permit.id}.name`);
  await page.keyboard.press(String(i + 1));
  await page.waitForTimeout(300);
  expect(await d.evaluate((x) => x.testSlipNow())).toMatchObject({ field: `${permit.id}.name`, value: booklet.values.name });
  expect(await d.evaluate((x) => x.testHeld())).toBe('CONTEST');
  // Carried on a spring: right after a quick move it has not caught up with the hand, and it leans.
  const to = (await d.evaluate((x, id) => x.testAnchor({ kind: 'field', docId: id, field: 'newAddress' }), permit.id))!;
  const pt = await point(page, to.x + 20, to.y);
  await page.mouse.move(pt.x, pt.y, { steps: 2 });
  await page.waitForTimeout(30);
  const pose = (await d.evaluate((x) => x.testStampPose()))!;
  expect(Math.hypot(pose.x - (to.x + 20), pose.y - to.y)).toBeGreaterThan(2);
  await page.waitForTimeout(600);
  const settled = (await d.evaluate((x) => x.testStampPose()))!;
  expect(Math.hypot(settled.x - (to.x + 20), settled.y - to.y)).toBeLessThan(2);
  // Press, hold, let go: the thump.
  await page.mouse.down();
  await page.waitForTimeout(250);
  await page.mouse.up();
  await page.waitForTimeout(90);
  await shot(page, '82-round7-thump');
  await page.waitForTimeout(1600);
  expect(await heard(page)).toEqual(expect.arrayContaining(['sfx.stamp_lift', 'sfx.stamp_swish', 'sfx.stamp_contest', 'sfx.stamp_peel']));
  const v = await d.evaluate((x) => x.shift.verdicts[x.shift.verdicts.length - 1]);
  expect(v).toMatchObject({ correct: true, slipResult: 'full' });
  expect(pageErrors(page)).toEqual([]);
});

test('a Work Permit for a fourteen-year-old: CONDITIONS against the booklet’s date of birth, contested EXACT; and they mutter', async ({ page }) => {
  const { permit, booklet } = await serve(page, 'WP', 'REJECT', 'underage');
  const d = await desk(page);
  // The petitioner's line typed out with a voice under it.
  expect((await heard(page)).some((k) => k.startsWith('voice.'))).toBe(true);
  const cond = (await d.evaluate((x, id) => x.testAnchor({ kind: 'field', docId: id, field: '_cond' }), permit.id))!;
  const born = (await d.evaluate((x, id) => x.testAnchor({ kind: 'field', docId: id, field: 'birth' }), booklet.id))!;
  await page.keyboard.press('Tab');
  await click(page, cond.x, cond.y);
  await click(page, born.x, born.y);
  await page.waitForTimeout(400);
  expect(await d.evaluate((x) => x.shift.currentThreads().map((t) => t.result))).toEqual(['mismatch']);
  await shot(page, '83-round7-underage');
  await page.keyboard.press('2');
  await page.waitForTimeout(400);
  const opts = await d.evaluate((x) => x.testContestOptions());
  // The printed condition is never offered as the wrong entry.
  expect(opts.some((o) => o.slip.field.endsWith('._cond'))).toBe(false);
  const i = opts.findIndex((o) => o.slip.field === `${booklet.id}.birth`);
  expect(i).toBeGreaterThanOrEqual(0);
  await page.keyboard.press(String(i + 1));
  await page.waitForTimeout(300);
  const at = (await d.evaluate((x, id) => x.testAnchor({ kind: 'field', docId: id, field: 'employer' }), permit.id))!;
  await click(page, at.x + 10, at.y + 6);
  await page.waitForTimeout(1800);
  const v = await d.evaluate((x) => x.shift.verdicts[x.shift.verdicts.length - 1]);
  expect(v).toMatchObject({ correct: true, slipResult: 'full' });
  expect(pageErrors(page)).toEqual([]);
});
