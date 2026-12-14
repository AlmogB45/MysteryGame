import { test, expect, type Page } from '@playwright/test';
import { boot, waitForScene, pageErrors } from './helpers';
import { auditInPage } from '../../tools/text-audit';

/**
 * Every day of the game through the real scenes: home, commute, every case served at the desk, the
 * evening and the cork board. Fails on any page error, and on any paper that lands off the screen (B-017).
 * Round 12: also the text checks of the UI audit (tools/text-audit.ts) on every scene and every case, at text
 * size A++ (a phone's default): nothing cut off, crushed, off its paper or under the corner menu.
 * About 18 minutes, so it is opt-in: `npm run test:sweep` (playwright.config.ts leaves @sweep out unless asked for).
 */
type Desk = {
  testDismissDialogue(): void;
  testCoach(a: 'next' | 'dismiss'): void;
  testCallNext(): void;
  testStamp(): void;
  testState(): string;
  testPaperBounds(): { doc: string; x: number; y: number; right: number; bottom: number }[];
};

// SWEEP_DAYS=6,7,12 re-checks only those days (a quick look after a fix; the whole sweep is ~25 min).
const DAYS = process.env.SWEEP_DAYS ? process.env.SWEEP_DAYS.split(',').map(Number) : Array.from({ length: 35 }, (_, i) => i + 1);

/** What the text checks flag here (kinds that are about the text itself, not two things passing). */
async function textFaults(page: Page, where: string, into: Set<string>): Promise<void> {
  for (const f of await page.evaluate(auditInPage)) if (['clipped', 'off-paper', 'covered', 'squashed', 'overflow', 'off-screen', 'spill'].includes(f.kind)) into.add(`${where}: ${f.kind} [${f.scene}] "${f.text}" (${f.detail})`);
}

async function visit(page: Page, day: number, scene: string): Promise<void> {
  await page.evaluate(
    ({ day, scene }) => {
      const s = window.__ledger!.services.session! as unknown as { debugJumpToDay(d: number, sc: string): void };
      s.debugJumpToDay(day, scene);
      window.__ledger!.goto(scene);
    },
    { day, scene },
  );
  await waitForScene(page, scene);
  await page.waitForTimeout(600);
}

const desk = (page: Page) => page.evaluateHandle(() => window.__ledger!.game.scene.getScene('Desk') as unknown as Desk);

test('every day, every scene, every case: no errors, every paper on screen @sweep', async ({ page }) => {
  test.setTimeout(30 * 60 * 1000);
  await boot(page);
  await waitForScene(page, 'Title');
  await page.evaluate(() => window.__ledger!.newDebugSession('SWEEPE2E'));
  // A phone's text size: the hardest case for fitting text.
  await page.evaluate(() => window.__ledger!.services.updateSettings({ textScale: 1.3 }));
  const textFault = new Set<string>();
  const offscreen = new Set<string>();
  const served: Record<number, number> = {};
  for (const day of DAYS) {
    for (const scene of ['Home', 'Commute']) {
      await visit(page, day, scene);
      await textFaults(page, `day ${day} ${scene}`, textFault);
    }
    await visit(page, day, 'Desk');
    const d = await desk(page);
    served[day] = 0;
    for (let step = 0; step < 60; step++) {
      await d.evaluate((x) => {
        x.testDismissDialogue();
        x.testCoach('dismiss');
      });
      const st = await d.evaluate((x) => x.testState());
      if (st === 'report' || st === 'closing' || !(await page.evaluate(() => window.__ledger!.activeScenes().includes('Desk')))) break;
      if (st === 'idle') await d.evaluate((x) => x.testCallNext());
      else if (st === 'serving') {
        await page.waitForTimeout(1300); // the last paper done sliding in (mid-slide it is drawn small)
        for (const b of await d.evaluate((x) => x.testPaperBounds()))
          if (b.x < -1 || b.y < -1 || b.right > 641 || b.bottom > 361) offscreen.add(`day ${day} ${JSON.stringify(b)}`);
        await textFaults(page, `day ${day} case ${served[day] + 1}`, textFault);
        await d.evaluate((x) => x.testStamp());
        served[day]++;
      }
      await page.waitForTimeout(350);
    }
    await visit(page, day, 'Evening');
    await textFaults(page, `day ${day} Evening`, textFault);
    await visit(page, day, 'Pinboard');
    await textFaults(page, `day ${day} Pinboard`, textFault);
    // Round 9: the Customs House after hours, from the night Pim is tubed — the plan, and every room in turn.
    if (day >= 12 && day <= 35) {
      await visit(page, day, 'AfterHours');
      await page.evaluate(() => {
        const sc = window.__ledger!.game.scene.getScene('AfterHours') as unknown as { testRun(): { porter: { room: string; left: number }; allRooms(): { id: string; scene?: string }[] }; testWalk(r: string): void; testShow(v: string): void };
        const run = sc.testRun();
        run.porter.room = 'archive';
        run.porter.left = 9999;
        for (const r of run.allRooms()) if (!r.scene) {
          sc.testWalk(r.id);
          sc.testShow('room');
          sc.testShow('plan');
        }
      });
      await page.waitForTimeout(300);
    }
    expect(pageErrors(page), `errors by day ${day}`).toEqual([]);
  }
  expect([...offscreen]).toEqual([]);
  expect([...textFault]).toEqual([]);
  for (const day of DAYS) expect(served[day], `cases served on day ${day}`).toBeGreaterThan(0);
});
