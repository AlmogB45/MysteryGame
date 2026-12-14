/**
 * Round 14: a screenshot of every part of the game, for the maintainer to look at (screenshots/segments/).
 * With `npm run dev` running:
 *
 *   npx tsx tools/segment-tour.ts [url] [--scale 2]
 *
 * Title, the family portrait, the prologue, the cemetery, the flat, the street and the kiosk, the desk (a
 * case, the thread, the lamp on a written-over figure, the violet bulb on a VOID, the pen, the circular, the
 * quarantine notice, the Handbook, the terminal), the evening, the board and its Help, the archive, the
 * Customs House after hours (the plan, a room by lamplight), the Memorial Wall, the plan, the forgery, the
 * credits. (Evaluates are strings: tsx's helpers don't survive into the page.)
 */
import { chromium, type Page } from 'playwright';
import { mkdirSync } from 'node:fs';

const args = process.argv.slice(2);
const url = args.find((a) => a.startsWith('http')) ?? 'http://localhost:5173/';
const scale = Number(args[args.indexOf('--scale') + 1] || 2) || 2;
const out = 'screenshots/segments';
mkdirSync(out, { recursive: true });

const ev = (page: Page, js: string) => page.evaluate(js);
const wait = (page: Page, ms: number) => page.waitForTimeout(ms);
const desk = (page: Page, call: string) => ev(page, `window.__ledger.game.scene.getScene('Desk').${call}`);

async function session(page: Page, day: number, scene: string, setup = ''): Promise<void> {
  await ev(page, `(() => { window.__ledger.newDebugSession('TOUR14'); const s = window.__ledger.services.session; s.debugJumpToDay(${day}, '${scene}'); ${setup} window.__ledger.goto('${scene}'); })()`);
  await page.waitForFunction((k) => window.__ledger?.activeScenes().includes(k), scene, { timeout: 30000 });
  await wait(page, 1300);
}

async function quiet(page: Page): Promise<void> {
  await ev(page, `(() => { for (const k of window.__ledger.activeScenes()) { const s = window.__ledger.game.scene.getScene(k); s.dialogue?.close?.(); s.coach?.dismiss?.(); } })()`);
  await wait(page, 300);
}

/** Serve a generated case with this fault at the desk. */
async function serveCase(page: Page, form: string, outcome: string, error: string | null): Promise<void> {
  await ev(page, `(async () => { const d = window.__ledger.game.scene.getScene('Desk'); const w = (ms) => new Promise((r) => setTimeout(r, ms)); for (let t = 0; t < 80 && d.testState() !== 'idle'; t++) { d.testDismissDialogue(); d.testCoach('dismiss'); await w(100); } d.testQueueGenerated('${form}', '${outcome}', ${error ? `'${error}'` : 'null'}, 'tour'); d.testCallNext(); for (let t = 0; t < 60 && d.testState() !== 'serving'; t++) await w(100); await w(1400); d.testDismissDialogue(); d.testCoach('dismiss'); })()`);
  await wait(page, 400);
}

async function pointAt(page: Page, docIdx: number, fieldKey: string): Promise<void> {
  const at = (await ev(page, `(() => { const d = window.__ledger.game.scene.getScene('Desk'); const doc = d.testDocs()[${docIdx}]; return d.testAnchor({ kind: 'field', docId: doc.id, field: '${fieldKey}' }); })()`)) as { x: number; y: number } | null;
  if (at) await page.mouse.move(at.x * scale, at.y * scale, { steps: 6 });
  await wait(page, 500);
}

const shots: [string, (p: Page) => Promise<void>][] = [
  ['01-title', async (p) => void (await ev(p, `window.__ledger.goto('Title')`), await wait(p, 1500))],
  ['02-family-portrait', async (p) => void (await ev(p, `window.__ledger.goto('FamilyPortrait')`), await wait(p, 1500))],
  ['03-prologue', async (p) => void (await session(p, 1, 'Prologue'), await wait(p, 5000))],
  ['04-cemetery', async (p) => void (await session(p, 1, 'Cemetery'), await wait(p, 2500))],
  ['05-home-morning', async (p) => void (await session(p, 5, 'Home'), await quiet(p))],
  ['06-street', async (p) => void (await session(p, 9, 'Commute'), await quiet(p))],
  ['06b-street-doomsayer', async (p) => void (await session(p, 8, 'Commute'), await quiet(p))],
  ['07-street-kiosk', async (p) => void (await session(p, 9, 'Commute'), await quiet(p), await ev(p, `window.__ledger.game.scene.getScene('Commute').kiosk()`), await wait(p, 700))],
  ['08-desk-case', async (p) => void (await session(p, 6, 'Desk'), await serveCase(p, 'RP', 'APPROVE', null))],
  [
    '09-desk-compare',
    async (p) => {
      await session(p, 6, 'Desk');
      await serveCase(p, 'RP', 'AMEND', 'permit-name');
      await ev(p, `(() => { const d = window.__ledger.game.scene.getScene('Desk'); const [a, b] = d.testDocs(); d.testCompare(true); for (const f of ['name', 'ledgerNo', 'birth']) d.testThread({ kind: 'field', docId: a.id, field: f }, { kind: 'field', docId: b.id, field: f }); })()`);
      await wait(p, 1200);
    },
  ],
  [
    '10-desk-lamp-altered',
    async (p) => {
      await session(p, 6, 'Desk');
      await serveCase(p, 'WP', 'REJECT', 'altered');
      await p.keyboard.press('l');
      await pointAt(p, 0, 'expiry');
      await wait(p, 600);
    },
  ],
  [
    '11-desk-uv-void',
    async (p) => {
      await session(p, 18, 'Desk');
      await serveCase(p, 'PP', 'REJECT', 'void');
      await p.keyboard.press('l');
      await wait(p, 200);
      await p.keyboard.press('l');
      await pointAt(p, 0, 'name');
      await wait(p, 600);
    },
  ],
  [
    '12-desk-quarantine',
    async (p) => {
      await session(p, 19, 'Desk');
      await serveCase(p, 'VP', 'REJECT', 'quarantine');
    },
  ],
  ['12b-desk-deed', async (p) => void (await session(p, 12, 'Desk'), await serveCase(p, 'DR', 'REJECT', 'deed-unknown'))],
  ['12c-desk-notices', async (p) => void (await session(p, 15, 'Desk'), await serveCase(p, 'WP', 'APPROVE', null))],
  ['12d-desk-letter-on-desk', async (p) => void (await session(p, 13, 'Desk'), await serveCase(p, 'RP', 'APPROVE', null))],
  ['12e-desk-letter-examined', async (p) => void (await session(p, 13, 'Desk'), await serveCase(p, 'RP', 'APPROVE', null), await ev(p, `(() => { const d = window.__ledger.game.scene.getScene('Desk'); const v = d.docViewsList().find((x) => x.doc.type === 'tray_letter'); d.examineLetter(v); })()`), await wait(p, 1400))],
  [
    '13-desk-pen',
    async (p) => {
      await session(p, 6, 'Desk');
      await serveCase(p, 'RP', 'REJECT', 'unknown-place');
      await desk(p, `testMode('pen')`);
      await pointAt(p, 0, 'to');
    },
  ],
  [
    '14-desk-pen-proof',
    async (p) => {
      await session(p, 6, 'Desk');
      await serveCase(p, 'RP', 'REJECT', 'unknown-place');
      await desk(p, `testMode('pen')`);
      await pointAt(p, 0, 'to');
      await p.mouse.down();
      await p.mouse.up();
      await wait(p, 900);
    },
  ],
  [
    '15-desk-circular',
    async (p) => {
      await session(p, 22, 'Desk');
      await quiet(p);
      await ev(p, `(() => { const d = window.__ledger.game.scene.getScene('Desk'); for (const v of d.docViewsList()) if (v.doc.type === 'circular') v.fold(false, false); })()`);
      await wait(p, 600);
    },
  ],
  ['16-desk-handbook', async (p) => void (await session(p, 12, 'Desk'), await serveCase(p, 'RP', 'APPROVE', null), await desk(p, `testOpen('rulebook')`), await wait(p, 800))],
  ['17-desk-terminal', async (p) => void (await session(p, 12, 'Desk'), await serveCase(p, 'RP', 'APPROVE', null), await desk(p, `testOpen('terminal')`), await wait(p, 800))],
  ['18-evening', async (p) => void (await session(p, 10, 'Evening'), await quiet(p))],
  ['19-pinboard', async (p) => void (await session(p, 16, 'Pinboard'), await quiet(p))],
  [
    '20-help',
    async (p) => {
      await session(p, 16, 'Evening');
      await quiet(p);
      // The evening learns things on arrival; stand the story still after that, and come in again.
      await ev(p, `(() => { window.__ledger.services.session.state.flags['progress:day'] = 12; window.__ledger.game.scene.getScene('Evening').scene.restart(); })()`);
      await wait(p, 1400);
      await quiet(p);
      await p.mouse.click((556 + 21) * scale, (6 + 7) * scale);
      await wait(p, 700);
    },
  ],
  ['21-archive', async (p) => void (await session(p, 15, 'Archive'), await quiet(p))],
  ['21b-archive-act4', async (p) => void (await session(p, 28, 'Archive', `s.state.flags.metBrannock = true; s.state.flags['said:brannock.a4'] = true;`), await quiet(p))],
  ['21c-archive-drawer-lock', async (p) => void (await session(p, 28, 'Archive', `s.state.flags.metBrannock = true; s.state.flags['said:brannock.a4'] = true;`), await quiet(p), await ev(p, `window.__ledger.game.scene.getScene('Archive').ringsLock()`), await wait(p, 500))],
  ['21d-archive-first-copy', async (p) => void (await session(p, 28, 'Archive', `s.state.flags.metBrannock = true; s.state.flags['said:brannock.a4'] = true;`), await quiet(p), await ev(p, `window.__ledger.game.scene.getScene('Archive').readFirstCopy()`), await wait(p, 500))],
  ['22-night-plan', async (p) => void (await session(p, 16, 'AfterHours', `s.state.flags.nightFirst = true;`), await quiet(p))],
  [
    '23-night-room',
    async (p) => {
      await session(p, 16, 'AfterHours', `s.state.flags.nightFirst = true;`);
      await quiet(p);
      await ev(p, `(() => { const n = window.__ledger.game.scene.getScene('AfterHours'); n.run.room = 'clerks'; n.show('room'); n.lamp(); })()`);
      await p.mouse.move(470 * scale, 220 * scale, { steps: 4 });
      await wait(p, 900);
    },
  ],
  [
    '23b-night-clock',
    async (p) => {
      await session(p, 16, 'AfterHours', `s.state.flags.nightFirst = true;`);
      await quiet(p);
      await ev(p, `(() => { const n = window.__ledger.game.scene.getScene('AfterHours'); n.run.room = 'clock'; n.show('room'); n.lamp(); })()`);
      await p.mouse.move(300 * scale, 200 * scale, { steps: 4 });
      await wait(p, 900);
    },
  ],
  [
    '23c-night-boiler',
    async (p) => {
      await session(p, 16, 'AfterHours', `s.state.flags.nightFirst = true;`);
      await quiet(p);
      await ev(p, `(() => { const n = window.__ledger.game.scene.getScene('AfterHours'); n.run.room = 'boiler'; n.show('room'); n.lamp(); })()`);
      await p.mouse.move(380 * scale, 180 * scale, { steps: 4 });
      await wait(p, 900);
    },
  ],
  [
    '23d-night-oske',
    async (p) => {
      await session(p, 16, 'AfterHours', `s.state.flags.nightFirst = true;`);
      await quiet(p);
      await ev(p, `(() => { const n = window.__ledger.game.scene.getScene('AfterHours'); n.run.room = 'oske'; n.show('room'); n.lamp(); })()`);
      await p.mouse.move(380 * scale, 200 * scale, { steps: 4 });
      await wait(p, 900);
    },
  ],
  ['24-memorial-wall', async (p) => void (await session(p, 20, 'Wall'), await quiet(p))],
  ['25-plan', async (p) => void (await session(p, 32, 'Plan'), await quiet(p))],
  ['26-forgery', async (p) => void (await session(p, 33, 'Forgery'), await quiet(p))],
  ['27-credits', async (p) => void (await session(p, 36, 'Credits'), await wait(p, 1500))],
];

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 640 * scale, height: 360 * scale }, deviceScaleFactor: 1 });
await page.addInitScript(() => localStorage.setItem('ledger.settings', JSON.stringify({ tutorials: false })));
await page.goto(url);
await page.waitForFunction(() => !!window.__ledger?.game, null, { timeout: 60000 });
const errors: string[] = [];
page.on('pageerror', (e) => errors.push(String(e)));
const only = args.includes('--only') ? args[args.indexOf('--only') + 1]!.split(',') : null;
for (const [name, run] of shots) {
  if (only && !only.some((o) => name.includes(o))) continue;
  try {
    await run(page);
    await page.screenshot({ path: `${out}/${name}.png` });
    console.log('✓', name);
  } catch (e) {
    console.log('✗', name, String(e).split('\n')[0]);
  }
}
await browser.close();
console.log(errors.length ? `page errors:\n${errors.join('\n')}` : 'no page errors');
