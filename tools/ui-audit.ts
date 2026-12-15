/**
 * UI audit: walks the game's scenes and panels in a real browser, screenshots each one, and flags text
 * that a player would see cut off or crushed:
 *   - off-screen   any part of a visible text outside the 640×360 view
 *   - squashed     text scaled below 80% (or stretched out of proportion) to fit a box
 *   - overflow     a wrapped text wider than its wrap width (a long word ran past the margin)
 *   - overlap      two visible texts in the same layer lying over each other
 *   - masked       a text cut by a mask that isn't a scrolling list
 *   - off-paper    a text on a desk paper reaching past the paper's edge, or under its dog-eared corner
 *   - covered      a text under the corner menu button (☰) on a touch screen
 *   - spill        a text outside the box it declares (fitWrapped: the speech bubble, the dialogue box)
 *   - clipped      ink touching the edge of a text's own canvas: a letter's top, tail or slant cut off
 *                  (Round 12: descenders and accents cut in Safari at 3×)
 *
 *   --device "iPhone 14 Pro Max landscape"   run as that device in WebKit (Safari's engine), with touch; the
 *                  text size is the device's own default unless --scale is given
 *
 *   npm run dev            (in another terminal; or pass a URL)
 *   npx tsx tools/ui-audit.ts [url] [--scale 1|1.15|1.3] [--readable] [--only name,name] [--out dir]
 *
 * Writes <out>/<name>.png and <out>/report.json, prints a summary. Exit code 1 if anything was flagged.
 */
import { chromium, webkit, devices, type Page } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { auditInPage, type Flag } from './text-audit';
export type { Flag } from './text-audit';
import { join } from 'node:path';

const args = process.argv.slice(2);
const flag = (n: string) => args.includes(n);
const opt = (n: string, d: string) => {
  const i = args.indexOf(n);
  return i >= 0 && args[i + 1] ? (args[i + 1] as string) : d;
};
const url = args.find((a) => a.startsWith('http')) ?? 'http://localhost:5173';
const device = opt('--device', '');
const scaleGiven = args.includes('--scale');
const scale = Number(opt('--scale', '1'));
const readable = flag('--readable');
const only = opt('--only', '')
  .split(',')
  .filter(Boolean);
const out = opt('--out', join('screenshots', 'audit', device ? `device-${device.replace(/\s+/g, '-')}${scaleGiven ? `-${scale}` : ''}` : `scale-${scale}${readable ? '-readable' : ''}`));

type Step = { name: string; run: (page: Page) => Promise<void> };

async function session(page: Page, seed: string, day: number, scene: string, knows: string[] = []): Promise<void> {
  await page.evaluate(
    ({ seed, day, scene, knows }) => {
      window.__ledger!.newDebugSession(seed);
      const s = window.__ledger!.services.session! as unknown as { debugJumpToDay(d: number, sc: string): void; learn(e: string[]): void; state: { flags: Record<string, unknown> } };
      s.debugJumpToDay(day, scene);
      for (const id of ['mem.rain', 'mem.heron', 'mem.oranges', 'mem.lullaby', 'mem.lamp', 'mem.quince']) s.state.flags[`memory:${id}`] = true;
      s.learn(knows);
      window.__ledger!.goto(scene);
    },
    { seed, day, scene, knows },
  );
  await page.waitForFunction((k) => window.__ledger?.activeScenes().includes(k), scene, { timeout: 30000 });
  await page.waitForTimeout(900);
}

const deskCall = (page: Page, fn: string, ...a: unknown[]) =>
  page.evaluate(
    ({ fn, a }) => {
      const d = window.__ledger!.game.scene.getScene('Desk') as unknown as Record<string, (...x: unknown[]) => unknown>;
      return d[fn]!(...a);
    },
    { fn, a },
  );

/** Clear dialogue and lesson cards, then serve the next petitioner (skipping `skip` cases first). */
async function serve(page: Page, skip = 0): Promise<void> {
  await page.evaluate(async (skip) => {
    const d = window.__ledger!.game.scene.getScene('Desk') as unknown as { testDismissDialogue(): void; testCoach(a: string): void; testCallNext(): void; testStamp(): void; testState(): string };
    const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
    for (let n = 0; n <= skip; n++) {
      for (let t = 0; t < 80 && d.testState() !== 'idle'; t++) {
        d.testDismissDialogue();
        d.testCoach('dismiss');
        await wait(100);
      }
      d.testCallNext();
      for (let t = 0; t < 60 && d.testState() !== 'serving'; t++) await wait(100);
      if (n < skip) d.testStamp();
    }
    await wait(900);
  }, skip);
}

const sceneCall = (page: Page, key: string, fn: string, ...a: unknown[]) =>
  page.evaluate(
    ({ key, fn, a }) => {
      const s = window.__ledger!.game.scene.getScene(key) as unknown as Record<string, (...x: unknown[]) => unknown>;
      return s[fn]!(...a);
    },
    { key, fn, a },
  );

/** A click / a move at game coordinates (640×360), wherever the canvas sits. */
async function clickGame(page: Page, x: number, y: number): Promise<void> {
  const box = (await page.locator('canvas').boundingBox())!;
  await page.mouse.click(box.x + (x * box.width) / 640, box.y + (y * box.height) / 360);
}
async function moveGame(page: Page, x: number, y: number): Promise<void> {
  const box = (await page.locator('canvas').boundingBox())!;
  await page.mouse.move(box.x + (x * box.width) / 640, box.y + (y * box.height) / 360);
}

const STEPS: Step[] = [
  { name: 'title', run: async (p) => void (await p.evaluate(() => window.__ledger!.goto('Title')), await p.waitForTimeout(1500)) },
  { name: 'settings', run: async (p) => void (await p.evaluate(() => window.__ledger!.goto('Settings', { from: 'Title' })), await p.waitForTimeout(700)) },
  { name: 'handbook', run: async (p) => void (await session(p, 'AUDIT1', 3, 'Handbook')) },
  { name: 'family-portrait', run: async (p) => void (await p.evaluate(() => window.__ledger!.goto('FamilyPortrait')), await p.waitForTimeout(1500)) },
  { name: 'home-d1', run: (p) => session(p, 'AUDIT1', 1, 'Home') },
  { name: 'home-d12', run: (p) => session(p, 'AUDIT1', 12, 'Home') },
  { name: 'commute-d2', run: (p) => session(p, 'AUDIT1', 2, 'Commute') },
  { name: 'commute-d23', run: (p) => session(p, 'AUDIT1', 23, 'Commute') },
  // Round 11 (docs/ROUND11.md): the stove, the notebook of what he knows (late, when it is long), the kiosk.
  {
    name: 'home-stove',
    run: async (p) => {
      await session(p, 'AUDIT1', 3, 'Home');
      await p.waitForTimeout(4500);
      await p.evaluate(() => (window.__ledger!.game.scene.getScene('Home') as unknown as { stove(): void }).stove());
      await p.waitForTimeout(400);
    },
  },
  {
    name: 'home-notebook-d30',
    run: async (p) => {
      // A long notebook: everything up to the plaque.
      await p.evaluate(() => {
        window.__ledger!.newDebugSession('AUDIT1');
        const s = window.__ledger!.services.session! as unknown as { learn(e: string[]): void; debugJumpToDay(d: number, sc: string): void };
        s.debugJumpToDay(30, 'Home');
        s.learn(['person.coyle', 'cause.backdated', 'clue.closed-records', 'clue.withdrawn-order', 'clue.pim-taken', 'clue.pim-blotter', 'clue.map-blank', 'clue.seed-requisition', 'clue.ward-c', 'clue.family-alive', 'clue.plaque']);
        window.__ledger!.goto('Home');
      });
      await p.waitForTimeout(5000);
      await p.evaluate(() => (window.__ledger!.game.scene.getScene('Home') as unknown as { notebook(): void }).notebook());
      await p.waitForTimeout(400);
    },
  },
  {
    name: 'commute-kiosk',
    run: async (p) => {
      await session(p, 'AUDIT1', 12, 'Commute');
      await p.waitForTimeout(800);
      await p.evaluate(() => (window.__ledger!.game.scene.getScene('Commute') as unknown as { kiosk(): void }).kiosk());
      await p.waitForTimeout(400);
    },
  },
  {
    name: 'desk-d1-c1',
    run: async (p) => {
      await session(p, 'AUDIT1', 1, 'Desk');
      await serve(p);
    },
  },
  {
    name: 'desk-d1-c2',
    run: async (p) => {
      await session(p, 'AUDIT1', 1, 'Desk');
      await serve(p, 1);
    },
  },
  {
    name: 'desk-d4',
    run: async (p) => {
      await session(p, 'AUDIT1', 4, 'Desk');
      await serve(p);
    },
  },
  {
    name: 'desk-d12-rulebook',
    run: async (p) => {
      await session(p, 'AUDIT1', 12, 'Desk');
      await serve(p);
      await deskCall(p, 'testOpen', 'rulebook');
      await p.waitForTimeout(500);
    },
  },
  // Round 17: the Forms chapter's specimens, the slip card, the office wall, the loupe's readout, the gun's prompt.
  {
    name: 'desk-d12-forms',
    run: async (p) => {
      await session(p, 'AUDIT1', 12, 'Desk');
      await serve(p);
      await deskCall(p, 'testOpen', 'rulebook');
      await p.waitForTimeout(300);
      const t = (await deskCall(p, 'testHandbookTab', 'Forms')) as { x: number; y: number };
      await clickGame(p, t.x, t.y);
      await p.waitForTimeout(400);
    },
  },
  {
    name: 'desk-d5-slipcard',
    run: async (p) => {
      await session(p, 'AUDIT1', 5, 'Desk');
      await deskCall(p, 'testQueueGenerated', 'RP', 'AMEND', 'permit-name', 'audit17');
      await serve(p);
      const docs = (await deskCall(p, 'testDocs')) as { id: string; type: string }[];
      const permit = docs.find((x) => x.type.startsWith('permit_'));
      if (!permit) return;
      await p.keyboard.press('p');
      const a = (await deskCall(p, 'testAnchor', { kind: 'field', docId: permit.id, field: 'name' })) as { x: number; y: number };
      await clickGame(p, a.x, a.y);
      await p.waitForTimeout(700);
    },
  },
  {
    name: 'desk-d8-wall',
    run: async (p) => {
      await session(p, 'AUDIT1', 8, 'Desk');
      await serve(p);
      const docs = (await deskCall(p, 'testDeskDocs')) as { id: string; type: string }[];
      for (const d of docs.filter((x) => x.type === 'notice' || x.type === 'circular')) await deskCall(p, 'testPinToWall', d.id);
      await p.waitForTimeout(500);
      await clickGame(p, 450, 112);
      await p.waitForTimeout(500);
    },
  },
  {
    name: 'desk-d12-loupe',
    run: async (p) => {
      await session(p, 'AUDIT1', 12, 'Desk');
      await serve(p);
      const docs = (await deskCall(p, 'testDocs')) as { id: string; type: string }[];
      const permit = docs.find((x) => x.type.startsWith('permit_'));
      if (!permit) return;
      await p.keyboard.press('m');
      const a = (await deskCall(p, 'testAnchor', { kind: 'field', docId: permit.id, field: 'name' })) as { x: number; y: number };
      await moveGame(p, a.x, a.y - 8);
      await p.waitForTimeout(500);
    },
  },
  {
    name: 'desk-d12-gun',
    run: async (p) => {
      await session(p, 'AUDIT1', 12, 'Desk');
      await serve(p);
      await p.evaluate(() => {
        const d = window.__ledger!.game.scene.getScene('Desk') as unknown as { shift: { forcedIncident: string }; devSolve(): void };
        d.shift.forcedIncident = 'gun';
        d.devSolve();
      });
      await p.waitForTimeout(1800);
    },
  },
  {
    name: 'desk-d12-terminal',
    run: async (p) => {
      await session(p, 'AUDIT1', 12, 'Desk');
      await serve(p);
      await deskCall(p, 'testOpen', 'terminal');
      await p.waitForTimeout(600);
    },
  },
  {
    name: 'desk-d12-notebook',
    run: async (p) => {
      await session(p, 'AUDIT1', 12, 'Desk');
      await serve(p);
      await p.evaluate(() => (window.__ledger!.game.scene.getScene('Desk') as unknown as { tools: { openNotebook(): void } }).tools.openNotebook());
      await p.waitForTimeout(500);
    },
  },
  {
    name: 'desk-d12-drawer',
    run: async (p) => {
      await session(p, 'AUDIT1', 12, 'Desk');
      await serve(p);
      await p.evaluate(() => (window.__ledger!.game.scene.getScene('Desk') as unknown as { tools: { openDrawer(): void } }).tools.openDrawer());
      await p.waitForTimeout(500);
    },
  },
  {
    name: 'desk-d19',
    run: async (p) => {
      await session(p, 'AUDIT1', 19, 'Desk');
      await serve(p);
    },
  },
  {
    name: 'desk-d26',
    run: async (p) => {
      await session(p, 'AUDIT1', 26, 'Desk');
      await serve(p);
    },
  },
  {
    name: 'desk-d33',
    run: async (p) => {
      await session(p, 'AUDIT1', 33, 'Desk');
      await serve(p);
    },
  },
  {
    name: 'desk-report',
    run: async (p) => {
      await session(p, 'AUDIT1', 2, 'Desk');
      await p.evaluate(async () => {
        const d = window.__ledger!.game.scene.getScene('Desk') as unknown as { testDismissDialogue(): void; testCoach(a: string): void; testCallNext(): void; testStamp(): void; testState(): string };
        const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
        for (let step = 0; step < 80; step++) {
          d.testDismissDialogue();
          d.testCoach('dismiss');
          const st = d.testState();
          if (st === 'report') break;
          if (st === 'idle') d.testCallNext();
          else if (st === 'serving') d.testStamp();
          const s = window.__ledger!.services.session as unknown as { shift: { clock: number; tick(n: number): void } };
          if (step > 8) s.shift.tick(60);
          await wait(250);
        }
        await wait(800);
      });
    },
  },
  { name: 'evening-d3', run: (p) => session(p, 'AUDIT1', 3, 'Evening') },
  // Round 9: the Customs House after hours — the plan, each room, a lock, and the day mechanics at the desk.
  { name: 'night-plan', run: (p) => session(p, 'AUDIT1', 16, 'AfterHours') },
  ...['clerks', 'tube', 'lodge', 'landing', 'maps', 'cellar'].map((room) => ({
    name: `night-${room}`,
    run: async (p: Page) => {
      await session(p, 'AUDIT1', 33, 'AfterHours');
      await p.evaluate((r) => {
        const sc = window.__ledger!.game.scene.getScene('AfterHours') as unknown as { testRun(): { porter: { room: string; left: number } }; testWalk(r: string): void; testShow(v: string): void };
        const run = sc.testRun();
        run.porter.room = 'archive';
        run.porter.left = 999;
        sc.testWalk(r);
        sc.testShow('room');
      }, room);
      await p.waitForTimeout(500);
    },
  })),
  {
    name: 'night-lock',
    run: async (p) => {
      await session(p, 'AUDIT1', 16, 'AfterHours');
      await p.evaluate(() => {
        const sc = window.__ledger!.game.scene.getScene('AfterHours') as unknown as { testRun(): { porter: { room: string; left: number }; toggleLamp(): void }; testWalk(r: string): void; testShow(v: string): void; testUse(id: string): void };
        const run = sc.testRun();
        run.porter.room = 'archive';
        run.porter.left = 999;
        sc.testWalk('clerks');
        sc.testShow('room');
        run.toggleLamp();
        sc.testUse('clerks.pim-drawer');
      });
      await p.waitForTimeout(500);
    },
  },
  { name: 'desk-d11-powercut', run: async (p) => void (await session(p, 'AUDIT1', 11, 'Desk'), await serve(p)) },
  { name: 'desk-d22-census', run: async (p) => void (await session(p, 'AUDIT1', 22, 'Desk'), await serve(p, 1)) },
  { name: 'desk-d33-fell', run: async (p) => void (await session(p, 'AUDIT1', 33, 'Desk'), await serve(p)) },
  {
    name: 'evening-d19-journal',
    run: async (p) => {
      await session(p, 'AUDIT1', 19, 'Evening', ['clue.seed-requisition', 'clue.map-blank', 'clue.withdrawn-order']);
      await sceneCall(p, 'Evening', 'testJournal');
      await p.waitForTimeout(700);
    },
  },
  {
    name: 'evening-d19-letter',
    run: async (p) => {
      await session(p, 'AUDIT1', 19, 'Evening');
      await sceneCall(p, 'Evening', 'testLetter');
      await p.waitForTimeout(700);
    },
  },
  {
    name: 'pinboard-d10',
    run: async (p) => {
      await session(p, 'AUDIT1', 10, 'Pinboard');
    },
  },
  {
    name: 'pinboard-d10-sheet',
    run: async (p) => {
      await session(p, 'AUDIT1', 10, 'Pinboard');
      await sceneCall(p, 'Pinboard', 'testOpenSheet');
      await p.waitForTimeout(500);
    },
  },
  {
    name: 'pinboard-d30-sheet',
    run: async (p) => {
      await session(p, 'AUDIT1', 30, 'Pinboard');
      await sceneCall(p, 'Pinboard', 'testOpenSheet');
      await p.waitForTimeout(500);
    },
  },
  { name: 'archive-d15', run: (p) => session(p, 'AUDIT1', 15, 'Archive') },
  { name: 'murmur-d8', run: (p) => session(p, 'AUDIT1', 8, 'Murmur') },
  { name: 'wall-d20', run: (p) => session(p, 'AUDIT1', 20, 'Wall') },
  { name: 'collection-d20', run: (p) => session(p, 'AUDIT1', 20, 'Collection') },
  { name: 'plan-d32', run: (p) => session(p, 'AUDIT1', 32, 'Plan') },
  { name: 'forgery-d33', run: (p) => session(p, 'AUDIT1', 33, 'Forgery') },
  { name: 'credits', run: (p) => session(p, 'AUDIT1', 36, 'Credits') },
  {
    name: 'pause',
    run: async (p) => {
      await session(p, 'AUDIT1', 5, 'Home');
      await p.evaluate(() => {
        const g = window.__ledger!.game;
        g.scene.getScene('Home')!.scene.launch('Pause', { from: 'Home' });
      });
      await p.waitForTimeout(600);
    },
  },
];

async function main(): Promise<void> {
  mkdirSync(out, { recursive: true });
  const dev = device ? devices[device] : null;
  if (device && !dev) throw new Error(`no device "${device}"`);
  const browser = dev ? await webkit.launch() : await chromium.launch();
  const page = dev
    ? await (await browser.newContext({ ...Object.fromEntries(Object.entries(dev).filter(([k]) => k !== 'defaultBrowserType')) })).newPage()
    : await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  // tsx (esbuild keepNames) wraps functions passed to evaluate() in __name(); give the page one.
  await page.addInitScript('window.__name = (f) => f;');
  await page.addInitScript(
    ({ scale, readable, own }) => localStorage.setItem('ledger.settings', JSON.stringify({ tutorials: false, ...(own ? {} : { textScale: scale }), readableFont: readable })),
    { scale, readable, own: !!device && !scaleGiven },
  );
  await page.goto(url);
  await page.waitForFunction(() => !!window.__ledger, undefined, { timeout: 60000 });
  await page.waitForFunction(() => window.__ledger!.activeScenes().includes('Title'), undefined, { timeout: 60000 });
  const report: Record<string, Flag[]> = {};
  let total = 0;
  for (const step of STEPS) {
    if (only.length && !only.some((o) => step.name.includes(o))) continue;
    try {
      await step.run(page);
    } catch (e) {
      console.log(`! ${step.name}: ${String(e).split('\n')[0]}`);
      continue;
    }
    const flags = await page.evaluate(auditInPage);
    report[step.name] = flags;
    total += flags.length;
    await page.locator('canvas').screenshot({ path: join(out, `${step.name}.png`) });
    console.log(`${flags.length ? '✗' : '✓'} ${step.name}${flags.length ? ` — ${flags.length}` : ''}`);
    for (const f of flags) console.log(`    ${f.kind.padEnd(10)} [${f.scene}] "${f.text}" (${f.detail})`);
  }
  writeFileSync(join(out, 'report.json'), JSON.stringify({ scale, readable, errors, report }, null, 1));
  if (errors.length) console.log(`page errors:\n  ${errors.join('\n  ')}`);
  console.log(`${total} flags, ${errors.length} page errors → ${out}`);
  await browser.close();
  process.exit(total || errors.length ? 1 : 0);
}

void main();
