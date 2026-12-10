import { test, expect, type Page } from '@playwright/test';
import { boot, waitForScene, shot, pageErrors } from './helpers';

/**
 * Round 8 (docs/DESK_REDESIGN.md §14), with the real mouse: a new day opens on the calendar leaf; the
 * request is said on a tag on the counter and the papers come under the glass one at a time; the red
 * thread is taken up from its COMPARE box; a stamp dragged from the rack comes down on the permit; and
 * in the evening the day's notes are pinned up on the board, where three right answers add up — and a
 * story turn is said on black.
 */
type Desk = {
  testDismissDialogue(): void;
  testCoach(a: 'next' | 'dismiss'): void;
  testCallNext(): void;
  testState(): string;
  testAnchor(r: { kind: string; docId?: string; field?: string }): { x: number; y: number } | null;
  testDocs(): { id: string; type: string; values: Record<string, string> }[];
  testTicket(): string | null;
  testCompare(on?: boolean): boolean;
  testPins(): number;
  testQueueGenerated(form: string, outcome: string, error: string | null, seed?: string): string;
  threading(): boolean;
  shift: { verdicts: { correct: boolean }[] };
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

test('a new day opens on the calendar: yesterday’s leaf torn off, the act, the paper', async ({ page }) => {
  await boot(page);
  await waitForScene(page, 'Title');
  await listen(page);
  await page.evaluate(() => {
    window.__ledger!.newDebugSession('ROUND8A');
    (window.__ledger!.services.session! as unknown as { debugJumpToDay(d: number, sc: string): void }).debugJumpToDay(8, 'Home');
    window.__ledger!.goto('Home');
  });
  await waitForScene(page, 'Home');
  await page.waitForTimeout(1400);
  expect(await page.evaluate(() => !!window.__ledger!.game.scene.getScene('Home').data.get('dayCard'))).toBe(true);
  await page.waitForTimeout(800);
  await shot(page, '90-round8-daycard');
  expect(await heard(page)).toContain('sfx.calendar_tear');
  await click(page, 320, 180);
  await page.waitForTimeout(700);
  expect(await page.evaluate(() => !!window.__ledger!.game.scene.getScene('Home').data.get('dayCard'))).toBe(false);
  expect(pageErrors(page)).toEqual([]);
});

test('the request on a tag, papers one at a time, the COMPARE box, and a stamp dragged onto the permit', async ({ page }) => {
  await boot(page);
  await waitForScene(page, 'Title');
  await page.evaluate(() => {
    window.__ledger!.newDebugSession('ROUND8B');
    (window.__ledger!.services.session! as unknown as { debugJumpToDay(d: number, sc: string): void }).debugJumpToDay(4, 'Desk');
    window.__ledger!.goto('Desk');
  });
  await waitForScene(page, 'Desk');
  await listen(page);
  const d = await desk(page);
  await d.evaluate(async (x) => {
    const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
    for (let t = 0; t < 80 && x.testState() !== 'idle'; t++) {
      x.testDismissDialogue();
      x.testCoach('dismiss');
      await wait(100);
    }
    x.testQueueGenerated('VP', 'APPROVE', null);
    x.testCallNext();
    for (let t = 0; t < 60 && x.testState() !== 'serving'; t++) await wait(100);
    await wait(1100);
    x.testCoach('dismiss');
  });
  const docs = await d.evaluate((x) => x.testDocs());
  const permit = docs.find((x) => x.type === 'permit_visit')!;
  const booklet = docs.find((x) => x.type === 'id_booklet')!;
  // What is wanted, in one line, before a word of the papers is read.
  const tag = (await d.evaluate((x) => x.testTicket()))!;
  expect(tag).toContain('VISITATION PERMIT');
  expect(tag).toContain(`To visit ${permit.values.host} in ${permit.values.visiting}`);
  // The permit came first, the booklet a beat after.
  const s = await heard(page);
  expect(s.indexOf('sfx.doc_arrive')).toBeGreaterThanOrEqual(0);
  expect(s.indexOf('sfx.booklet_drop')).toBeGreaterThan(s.indexOf('sfx.doc_arrive'));
  await shot(page, '91-round8-request');
  // The thread in its box: an entry clicked does nothing but point at it.
  const a = (await d.evaluate((x, id) => x.testAnchor({ kind: 'field', docId: id, field: 'name' }), permit.id))!;
  const b = (await d.evaluate((x, id) => x.testAnchor({ kind: 'field', docId: id, field: 'name' }), booklet.id))!;
  await click(page, a.x, a.y);
  expect(await d.evaluate((x) => x.threading())).toBe(false);
  await click(page, 47, 340);
  expect(await d.evaluate((x) => x.testCompare())).toBe(true);
  expect(await heard(page)).toContain('sfx.spool_take');
  await click(page, a.x, a.y);
  await click(page, b.x, b.y);
  await page.waitForTimeout(400);
  expect(await d.evaluate((x) => x.testPins())).toBe(2);
  await shot(page, '92-round8-compare');
  // ESC puts the thread back in its box.
  await page.keyboard.press('Escape');
  await page.waitForTimeout(150);
  expect(await d.evaluate((x) => x.testCompare())).toBe(false);
  // SO RECORDED, taken from the rack with the button held, carried to the permit and let go.
  const rack = await point(page, 483, 330);
  await page.mouse.move(rack.x, rack.y, { steps: 3 });
  await page.mouse.down();
  const to = (await d.evaluate((x, id) => x.testAnchor({ kind: 'field', docId: id, field: 'host' }), permit.id))!;
  const pt = await point(page, to.x, to.y + 8);
  await page.mouse.move(pt.x, pt.y, { steps: 14 });
  await page.waitForTimeout(250);
  // (Carried, it is never lost: on screen and near the hand.)
  await page.mouse.up();
  await page.waitForTimeout(1400);
  expect(await heard(page)).toEqual(expect.arrayContaining(['sfx.stamp_lift', 'sfx.stamp_record']));
  const v = await d.evaluate((x) => x.shift.verdicts[x.shift.verdicts.length - 1]);
  expect(v?.correct).toBe(true);
  expect(pageErrors(page)).toEqual([]);
});

test('the evening board: the day’s notes pinned up, three right answers add up, and a story turn on black', async ({ page }) => {
  await boot(page);
  await waitForScene(page, 'Title');
  await page.evaluate(() => {
    window.__ledger!.newDebugSession('ROUND8C');
    const s = window.__ledger!.services.session! as unknown as {
      debugJumpToDay(d: number, sc: string): void;
      addNote(n: object): boolean;
      learn(e: string[]): void;
      unlock(t: string[]): void;
      state: { phase: string };
    };
    s.debugJumpToDay(6, 'Evening');
    s.unlock(['pinboard']);
    s.learn(['person.penhallow', 'person.coyle', 'person.rook', 'cause.transposed-number', 'cause.sanatorium-mixup', 'place.varrow-sanatorium', 'cause.backdated', 'cause.pension-fraud']);
    s.addNote({ id: 'r8.a', kind: 'note', title: 'Pim, over fish paste', summary: 'Every Q file from Ostrel.', day: 6, entities: [] });
    s.addNote({ id: 'r8.b', kind: 'note', title: 'The ferry log', summary: 'Backdated.', day: 6, entities: ['person.rook'] });
    s.state.phase = 'evening';
    window.__ledger!.goto('Evening');
  });
  await waitForScene(page, 'Evening');
  await listen(page);
  // The evening opens on the board when there are notes to pin up (after any card the evening brings:
  // a surprise is answered first — the board waits for it).
  for (let i = 0; i < 60 && !(await page.evaluate(() => window.__ledger!.activeScenes().includes('Pinboard'))); i++) {
    if (await page.evaluate(() => !!window.__ledger!.game.scene.getScene('Evening')?.data.get('surprise'))) await page.keyboard.press('1');
    if (await page.evaluate(() => !!window.__ledger!.game.scene.getScene('Evening')?.data.get('surprise'))) await page.keyboard.press('Enter');
    await page.waitForTimeout(400);
  }
  expect(await page.evaluate(() => window.__ledger!.activeScenes())).toContain('Pinboard');
  await page.waitForTimeout(1600);
  expect(await heard(page)).toContain('sfx.note_pin');
  await shot(page, '93-round8-board');
  type Board = { testChoose(id: string, slot: number, ent: string): void; testOverlay(): string | null; testOpenSheet(): void };
  const board = await page.evaluateHandle(() => window.__ledger!.game.scene.getScene('Pinboard') as unknown as Board);
  await board.evaluate((x) => x.testOpenSheet());
  await board.evaluate((x) => {
    x.testChoose('ch1.penhallow', 0, 'person.penhallow');
    x.testChoose('ch1.penhallow', 1, 'cause.transposed-number');
    x.testChoose('ch1.coyle', 0, 'person.coyle');
    x.testChoose('ch1.coyle', 1, 'cause.sanatorium-mixup');
    x.testChoose('ch1.coyle', 2, 'place.varrow-sanatorium');
    x.testChoose('ch1.rook', 0, 'person.rook');
    x.testChoose('ch1.rook', 1, 'cause.backdated');
    x.testChoose('ch1.rook', 2, 'cause.pension-fraud');
  });
  // (The CERTAIN stamps come down first, then the card; it can be dismissed once its lines are written.)
  await page.waitForTimeout(4400);
  expect(await board.evaluate((x) => x.testOverlay())).toBe('adds-up');
  expect(await heard(page)).toContain('sfx.realize');
  await shot(page, '94-round8-adds-up');
  await click(page, 320, 340);
  await page.waitForTimeout(300);
  expect(await board.evaluate((x) => x.testOverlay())).toBeNull();
  // A story turn: the child withdrawn, said on black.
  await page.evaluate(() => {
    const s = window.__ledger!.services.session! as unknown as { learn(e: string[]): void; state: { day: number } };
    s.state.day = 10;
    s.learn(['person.pella', 'place.lantern-row-school', 'cause.transfer', 'event.stides', 'date.stides', 'district.ostrel']);
  });
  await board.evaluate((x) => {
    x.testChoose('ch2.pella', 0, 'person.pella');
    x.testChoose('ch2.pella', 1, 'place.lantern-row-school');
    x.testChoose('ch2.pella', 2, 'cause.transfer');
    x.testChoose('ch2.child', 0, 'person.child1');
    x.testChoose('ch2.register', 0, 'event.stides');
    x.testChoose('ch2.register', 1, 'date.stides');
  });
  await page.waitForTimeout(4600);
  await click(page, 320, 340);
  await page.waitForTimeout(600);
  expect(await board.evaluate((x) => x.testOverlay())).toBe('reveal');
  expect(await heard(page)).toContain('sfx.reveal');
  await page.waitForTimeout(3000);
  await shot(page, '95-round8-reveal');
  expect(pageErrors(page)).toEqual([]);
});
