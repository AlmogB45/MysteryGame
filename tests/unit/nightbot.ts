/**
 * The careful clerk at night (shared by the Round 9 and Round 15 tests): a save at a day's evening with a
 * night run started, a clerk who only moves when the porter's round keeps clear of him, and the lamp lit
 * for a moment's reading.
 */
import { buildContent } from '../../src/content/loader';
import { contentFiles } from '../../src/content/sources';
import { Game } from '../../src/sim/game';
import { defaultFamily } from '../../src/sim/state';
import { NightRun } from '../../src/sim/night/night';

const content = buildContent(contentFiles());

export function nightAt(seed: string, day: number, flags: Record<string, boolean> = {}): { g: Game; run: NightRun } {
  const g = Game.newGame(content, seed, defaultFamily());
  g.debugJumpToDay(day, 'Evening');
  for (const [k, v] of Object.entries(flags)) g.setFlag(k, v);
  const run = new NightRun(g);
  g.night = run;
  return { g, run };
}

/**
 * A careful clerk: goes to a room and does a thing only when the porter's round (projected) keeps him at
 * least `margin` rooms away from every room on the way for the whole time it takes; otherwise hides (or
 * keeps still where he is safe) a minute at a time.
 */
export function careful(run: NightRun, room: string, minutes: number, act: () => void, margin = 1): boolean {
  for (let guard = 0; guard < 400 && !run.over; guard++) {
    const path = run.pathTo(run.room, room) ?? [];
    // Where he will be, minute by minute: walking the path, then at the thing, then a minute after.
    const plan: string[] = [];
    for (const r of path) for (let k = 0; k < (run.roomDef(r)?.walk ?? 1); k++) plan.push(r);
    for (let k = 0; k <= minutes; k++) plan.push(room);
    const ahead = run.project(plan.length);
    // A noise carries further than a lamp: the wider margin only while he is at the thing.
    const walk = plan.length - minutes - 1;
    // (and never through a door he is coming through the other way)
    const before = (i: number) => (i === 0 ? run.porter.room : (ahead[i - 1] as string));
    const from = (i: number) => (i === 0 ? run.room : (plan[i - 1] as string));
    const clear = plan.every((x, i) => run.distance(ahead[i] as string, x) > (i >= walk - 1 ? margin : 0) && !(before(i) === x && ahead[i] === from(i)));
    if (clear) {
      run.walkTo(room);
      if (run.over) return false;
      if (run.room !== room) continue;
      act();
      return !run.over;
    }
    const danger = run.project(3).some((p) => run.distance(p, run.room) <= 1);
    if (danger && !run.hidden) {
      if (run.here().hide) run.hide();
      else {
        // Step somewhere he won't be.
        const away = run.neighbours(run.room).find((n) => !run.lockedText(n) && run.project(4).every((p) => run.distance(p, n) > 1));
        if (away) run.walkTo(away);
      }
    }
    run.waitMinutes(1);
  }
  return false;
}

export function lit(run: NightRun, f: () => void): void {
  run.toggleLamp();
  f();
  run.toggleLamp();
}

