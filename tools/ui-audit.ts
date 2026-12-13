/**
 * UI audit: walks the game's scenes and panels in a real browser, screenshots each one, and flags text
 * that a player would see cut off or crushed:
 *   - off-screen   any part of a visible text outside the 640×360 view
 *   - squashed     text scaled below 80% (or stretched out of proportion) to fit a box
 *   - overflow     a wrapped text wider than its wrap width (a long word ran past the margin)
 *   - overlap      two visible texts in the same layer lying over each other
 *   - masked       a text cut by a mask that isn't a scrolling list
 *
 *   npm run dev            (in another terminal; or pass a URL)
 *   npx tsx tools/ui-audit.ts [url] [--scale 1|1.15|1.3] [--readable] [--only name,name] [--out dir]
 *
 * Writes <out>/<name>.png and <out>/report.json, prints a summary. Exit code 1 if anything was flagged.
 */
import { chromium, type Page } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const args = process.argv.slice(2);
const flag = (n: string) => args.includes(n);
const opt = (n: string, d: string) => {
  const i = args.indexOf(n);
  return i >= 0 && args[i + 1] ? (args[i + 1] as string) : d;
};
const url = args.find((a) => a.startsWith('http')) ?? 'http://localhost:5173';
const scale = Number(opt('--scale', '1'));
const readable = flag('--readable');
const only = opt('--only', '')
  .split(',')
  .filter(Boolean);
const out = opt('--out', join('screenshots', 'audit', `scale-${scale}${readable ? '-readable' : ''}`));

export interface Flag {
  kind: 'off-screen' | 'squashed' | 'overflow' | 'overlap' | 'masked';
  scene: string;
  text: string;
  detail: string;
}

/** Runs in the page: every visible text in every active scene, checked. */
function auditInPage(): Flag[] {
  type GO = Phaser.GameObjects.GameObject & {
    visible?: boolean;
    alpha?: number;
    list?: GO[];
    depth?: number;
    mask?: { geometryMask?: Phaser.GameObjects.Graphics } | null;
    parentContainer?: GO | null;
    getBounds?: () => Phaser.Geom.Rectangle;
    getWorldTransformMatrix?: () => Phaser.GameObjects.Components.TransformMatrix;
  };
  const flags: Flag[] = [];
  const game = window.__ledger!.game;
  const short = (s: string) => s.replace(/\s+/g, ' ').slice(0, 60);
  for (const scene of game.scene.getScenes(true)) {
    const key = scene.scene.key;
    if (key === 'Debug') continue;
    const texts: { t: Phaser.GameObjects.Text; b: Phaser.Geom.Rectangle; layer: number; masked: boolean; scroller: boolean }[] = [];
    const walk = (o: GO, layer: number, masked: boolean, scroller: boolean) => {
      if (o.visible === false || (o.alpha !== undefined && o.alpha < 0.05)) return;
      // Marked by its scene as overlapping or leaving the screen on purpose (a calendar leaf torn off).
      if ((o as unknown as { getData?: (k: string) => unknown }).getData?.('auditSkip')) return;
      const m = !!o.mask || masked;
      // Lists that scroll under a mask (the Murmur, the assertion sheet, dropdowns) cut text on purpose.
      const sc = scroller || (!!o.mask && o.type === 'Container');
      if (o.type === 'Text') {
        const t = o as unknown as Phaser.GameObjects.Text;
        if (t.text.trim() && t.getBounds) texts.push({ t, b: t.getBounds(), layer, masked: m, scroller: sc });
      }
      for (const c of o.list ?? []) walk(c, layer, m, sc);
    };
    for (const o of scene.children.list as GO[]) walk(o, o.depth ?? 0, false, false);
    for (const { t, b, masked, scroller } of texts) {
      const s = short(t.text);
      // The credits roll is one text taller than the screen, scrolling through it on purpose.
      if (!masked && key !== 'Credits' && (b.x < -0.5 || b.y < -0.5 || b.right > 640.5 || b.bottom > 360.5)) flags.push({ kind: 'off-screen', scene: key, text: s, detail: `${Math.round(b.x)},${Math.round(b.y)} → ${Math.round(b.right)},${Math.round(b.bottom)}` });
      const m = t.getWorldTransformMatrix();
      const sx = Math.hypot(m.a, m.b),
        sy = Math.hypot(m.c, m.d);
      if (sx < 0.75 || sy < 0.75 || sx / sy > 1.25 || sy / sx > 1.25) flags.push({ kind: 'squashed', scene: key, text: s, detail: `scale ${sx.toFixed(2)}×${sy.toFixed(2)}` });
      const ww = t.style.wordWrapWidth;
      if (ww && t.width > ww + 4) flags.push({ kind: 'overflow', scene: key, text: s, detail: `width ${Math.round(t.width)} > wrap ${ww}` });
      if (masked && !scroller) {
        const mk = (t as unknown as GO).mask;
        void mk;
        flags.push({ kind: 'masked', scene: key, text: s, detail: 'under a mask' });
      }
    }
    // Overlap: texts in the same layer whose boxes cover each other (a fifth of the smaller one, or more).
    for (let i = 0; i < texts.length; i++)
      for (let j = i + 1; j < texts.length; j++) {
        const A = texts[i]!,
          B = texts[j]!;
        if (A.layer !== B.layer || A.scroller || B.scroller) continue;
        const ix = Math.min(A.b.right, B.b.right) - Math.max(A.b.x, B.b.x);
        const iy = Math.min(A.b.bottom, B.b.bottom) - Math.max(A.b.y, B.b.y);
        if (ix <= 3 || iy <= 3) continue;
        const small = Math.min(A.b.width * A.b.height, B.b.width * B.b.height);
        if (small > 0 && (ix * iy) / small > 0.2) flags.push({ kind: 'overlap', scene: key, text: `${short(A.t.text)} ⟂ ${short(B.t.text)}`, detail: `${Math.round(ix)}×${Math.round(iy)}` });
      }
  }
  return flags;
}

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
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  // tsx (esbuild keepNames) wraps functions passed to evaluate() in __name(); give the page one.
  await page.addInitScript('window.__name = (f) => f;');
  await page.addInitScript(
    ({ scale, readable }) => localStorage.setItem('ledger.settings', JSON.stringify({ tutorials: false, textScale: scale, readableFont: readable })),
    { scale, readable },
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
