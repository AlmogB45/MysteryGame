import { test, expect, type Page } from '@playwright/test';
import { boot, waitForScene, pageErrors } from './helpers';

/**
 * Round 18 (docs/ROUND18.md): the gallery — a screenshot of every kind of case the window can bring (faults,
 * forgeries, photographs), every notice and what it changes (ASK for a paper, the tray, the look-up), the wall, the
 * string, and every incident. Opt-in: `npx playwright test --grep @gallery` → screenshots/gallery/.
 */
type XRef = { kind: string; docId?: string; field?: string; ruleId?: string };
type Desk = {
  testDismissDialogue(): void;
  testCallNext(): void;
  testAsk(): void;
  testOpenHelp(): string;
  testState(): string;
  testDocs(): { id: string; type: string; values: Record<string, string> }[];
  testDeskDocs(): { id: string; type: string }[];
  testQueueGenerated(form: string, outcome: string, error: string | null, seed?: string): string;
  testIncident(): string | null;
  testIncidentChoose(i: number): void;
  testPinToWall(id: string): boolean;
  testCompare(on: boolean): void;
  devSolve(): string;
  shift: { forcedIncident: string | null; thread(a: XRef, b: XRef): unknown; current: { intent: { error: string | null } } | null };
};
const desk = (page: Page) => page.evaluateHandle(() => window.__ledger!.game.scene.getScene('Desk') as unknown as Desk);
const DIR = 'screenshots/gallery';
const snap = (page: Page, name: string) => page.screenshot({ path: `${DIR}/${name}.png` });

async function atDesk(page: Page, day: number, seed: string): Promise<void> {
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
  await page.waitForTimeout(1500);
  const d = await desk(page);
  await d.evaluate((x) => x.testDismissDialogue());
}

/** Bring a generated case of this kind to the window; optionally tie a thread that shows its fault. */
async function show(page: Page, form: string, outcome: string, error: string | null, seed: string, thread?: (docs: { id: string; type: string }[]) => [XRef, XRef] | null): Promise<void> {
  const d = await desk(page);
  // Clear the window first (the case before is decided by the headless clerk).
  if ((await d.evaluate((x) => x.testState())) === 'serving') {
    await d.evaluate((x) => x.devSolve());
    await expect.poll(() => d.evaluate((x) => x.testState()), { timeout: 15000 }).toBe('idle');
    await page.waitForTimeout(300);
  }
  await d.evaluate((x, a) => x.testQueueGenerated(a[0], a[1], a[2], a[3]), [form, outcome, error, seed] as [string, string, string | null, string]);
  await d.evaluate((x) => x.testCallNext());
  await page.waitForTimeout(3600);
  if (thread) {
    const docs = await d.evaluate((x) => x.testDocs());
    const pair = thread(docs);
    if (pair) {
      await d.evaluate((x, p) => x.shift.thread(p[0], p[1]), pair);
      await page.waitForTimeout(900);
    }
  }
}
const book = (docs: { id: string; type: string }[]) => docs.find((x) => x.type === 'id_booklet')!;
const permit = (docs: { id: string; type: string }[]) => docs.find((x) => x.type.startsWith('permit_'))!;
const F = (docId: string, field: string): XRef => ({ kind: 'field', docId, field });

test('gallery: photographs, forgeries, typos, the Dog Licence @gallery', async ({ page }) => {
  test.setTimeout(600000);
  await atDesk(page, 12, 'GAL1');
  const photo = (docs: { id: string; type: string }[]): [XRef, XRef] => [F(book(docs).id, '_photo'), { kind: 'face' }];
  for (const e of ['photo-other', 'photo-missing', 'photo-lookalike', 'photo-resealed']) {
    await show(page, 'RP', 'REJECT', e, `g-${e}`, photo);
    await snap(page, `01-${e}`);
  }
  for (const [i, s] of ['a', 'b', 'c', 'd'].entries()) {
    await show(page, 'RP', 'REJECT', 'forged-crude', `crude-${s}`);
    await snap(page, `02-forged-crude-${i + 1}`);
    await show(page, 'WP', 'REJECT', 'forged-careful', `careful-${s}`);
    await snap(page, `03-forged-careful-${i + 1}`);
  }
  for (const [form, e, k] of [
    ['RP', 'permit-name', 'name'],
    ['RP', 'place-typo', null],
    ['PP', 'unknown-place', null],
    ['VP', 'permit-birth', 'birth'],
    ['WP', 'underage', null],
    ['VP', 'visit-long', null],
    ['DL', 'dog-banned', null],
    ['DR', 'deed-seller-typo', null],
  ] as const) {
    await show(page, form, e === 'permit-name' || e === 'permit-birth' || e === 'deed-seller-typo' ? 'AMEND' : 'REJECT', e, `t-${e}`, k ? (docs) => [F(permit(docs).id, k), F(book(docs).id, k)] : undefined);
    await snap(page, `04-${e}`);
  }
  expect(pageErrors(page)).toEqual([]);
});

test('gallery: notices that change the day — ASK, the tray, the look-up, the wall @gallery', async ({ page }) => {
  test.setTimeout(600000);
  // Day 3: Saltmere's Health Certificates.
  await atDesk(page, 3, 'GAL2');
  let d = await desk(page);
  const notice = (await d.evaluate((x) => x.testDeskDocs())).find((x) => x.type === 'notice');
  await snap(page, '10-d3-notice-on-the-desk');
  if (notice) {
    await d.evaluate((x, id) => x.testPinToWall(id), notice.id);
    await page.waitForTimeout(600);
    await snap(page, '11-d3-notice-on-the-wall');
  }
  await show(page, 'RP', 'APPROVE', null, 'saltmere-has');
  // (Not every case is from Saltmere: try a few until one is, so ASK has something to hand over.)
  for (let k = 0; k < 6; k++) {
    const docs = await d.evaluate((x) => x.testDocs());
    if (docs.some((x) => x.type === 'health_cert')) break;
    await show(page, 'RP', 'REJECT', 'demand-expired', `saltmere-${k}`);
  }
  await snap(page, '12-d3-before-ask');
  await d.evaluate((x) => x.testAsk());
  await page.waitForTimeout(2600);
  await snap(page, '13-d3-ask-hands-over-the-certificate');
  await show(page, 'RP', 'REJECT', 'demand-missing', 'saltmere-none');
  await d.evaluate((x) => x.testAsk());
  await page.waitForTimeout(2600);
  await snap(page, '14-d3-ask-none-to-show');
  const docs = await d.evaluate((x) => x.testDocs());
  await d.evaluate((x, p) => x.shift.thread(p[0], p[1]), [{ kind: 'rule', ruleId: 'notice.saltmere-health' }, F(permit(docs).id, '_form')] as [XRef, XRef]);
  await page.waitForTimeout(900);
  await snap(page, '15-d3-notice-tied-to-the-permit');
  await show(page, 'RP', 'REJECT', 'demand-other', 'saltmere-other');
  await d.evaluate((x) => x.testAsk());
  await page.waitForTimeout(2600);
  await snap(page, '16-d3-someone-elses-certificate');

  // Day 5: Corrow to the tray.
  await atDesk(page, 5, 'GAL3');
  d = await desk(page);
  await show(page, 'RP', 'REFER', 'notice-tray', 'tray');
  const docs5 = await d.evaluate((x) => x.testDocs());
  await d.evaluate((x, p) => x.shift.thread(p[0], p[1]), [{ kind: 'rule', ruleId: 'notice.corrow-tray' }, F(permit(docs5).id, '_form')] as [XRef, XRef]);
  await page.waitForTimeout(900);
  await snap(page, '20-d5-corrow-to-the-tray');

  // Day 10: Varrow look-ups; a borrowed number.
  await atDesk(page, 10, 'GAL4');
  d = await desk(page);
  await show(page, 'RP', 'REJECT', 'borrowed-number', 'borrow');
  await snap(page, '30-d10-borrowed-number');
  // The desk's Help: today's notices, and (asked for more) that the Varrow look-up is about this bearer.
  const help = await d.evaluate((x) => x.testOpenHelp());
  expect(help).toMatch(/Varrow: borrowed numbers is about them/);
  await page.waitForTimeout(400);
  await snap(page, '31-d10-desk-help');

  // Days 16 and 26: the Letter of Engagement, the Lodging Certificate.
  for (const [day, form, paper] of [
    [16, 'WP', 'engagement'],
    [26, 'RP', 'lodging'],
  ] as const) {
    await atDesk(page, day, `GAL-${paper}`);
    d = await desk(page);
    await show(page, form, 'APPROVE', null, `${paper}-ok`);
    await d.evaluate((x) => x.testAsk());
    await page.waitForTimeout(2600);
    await snap(page, `40-d${day}-${paper}-handed-over`);
    await show(page, form, 'REJECT', 'demand-expired', `${paper}-old`);
    await d.evaluate((x) => x.testAsk());
    await page.waitForTimeout(2600);
    await snap(page, `41-d${day}-${paper}-out-of-date`);
    const dd = await d.evaluate((x) => x.testDeskDocs());
    for (const n of dd.filter((x) => x.type === 'notice')) await d.evaluate((x, id) => x.testPinToWall(id), n.id);
    await page.waitForTimeout(500);
    await snap(page, `42-d${day}-the-wall`);
  }
  expect(pageErrors(page)).toEqual([]);
});

test('gallery: every incident at the window @gallery', async ({ page }) => {
  test.setTimeout(600000);
  await atDesk(page, 15, 'GAL5');
  const d = await desk(page);
  for (const kind of ['gun', 'ink', 'fist', 'tear', 'snatch', 'faint', 'sitdown']) {
    await show(page, 'RP', 'REJECT', 'permit-other-person', `inc-${kind}`);
    await d.evaluate((x, k) => {
      x.shift.forcedIncident = k;
      x.devSolve();
    }, kind);
    await expect.poll(() => d.evaluate((x) => x.testIncident()), { timeout: 6000 }).toBe(kind);
    await page.waitForTimeout(500);
    await snap(page, `50-incident-${kind}`);
    // (Some prompts come only after they have walked away: the ink's, the faint's.)
    await page.waitForTimeout(kind === 'gun' ? 300 : 2200);
    await snap(page, `51-incident-${kind}-prompt`);
    await d.evaluate((x) => x.testIncidentChoose(0));
    await page.waitForTimeout(1200);
    await snap(page, `52-incident-${kind}-after`);
    await expect
      .poll(
        async () => {
          await d.evaluate((x) => x.testIncidentChoose(0));
          return d.evaluate((x) => x.testIncident());
        },
        { timeout: 20000 },
      )
      .toBeNull();
    await expect.poll(() => d.evaluate((x) => x.testState()), { timeout: 15000 }).toBe('idle');
  }
  expect(pageErrors(page)).toEqual([]);
});

test('gallery: every room After Hours, by lamplight, and the night’s Help @gallery', async ({ page }) => {
  test.setTimeout(600000);
  await boot(page);
  await waitForScene(page, 'Title');
  await page.evaluate(() => {
    window.__ledger!.newDebugSession('GALNIGHT');
    const s = window.__ledger!.services.session! as unknown as { debugJumpToDay(d: number, sc: string): void; state: { flags: Record<string, unknown> } };
    s.debugJumpToDay(16, 'AfterHours');
    s.state.flags.nightFirst = true;
    window.__ledger!.goto('AfterHours');
  });
  await waitForScene(page, 'AfterHours');
  await page.waitForTimeout(2500);
  await snap(page, '60-night-plan');
  for (const room of ['lodge', 'hall', 'clerks', 'tube', 'landing', 'oske', 'maps', 'clock', 'cellar', 'boiler', 'strong']) {
    await page.evaluate((r) => {
      const n = window.__ledger!.game.scene.getScene('AfterHours') as unknown as { run: { room: string }; show(v: string): void; lamp(): void; lit?: boolean };
      n.run.room = r;
      n.show('room');
    }, room);
    await page.waitForTimeout(700);
    await snap(page, `61-night-${room}`);
  }
  expect(pageErrors(page)).toEqual([]);
});
