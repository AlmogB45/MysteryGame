/**
 * A save at a given evening, made by the headless clerk (tests/unit/playthrough.ts): every day before it
 * played and slept, then that day's shift, stopping at the evening. Prints the state as JSON, for loading
 * into the game with `window.__ledger.sessionFromState(state)` (screenshots, hand checks of the evening).
 *
 *   npx tsx tools/make-save.ts <day> [seed] [--deduce] > save.json
 */
import { nodeContentFiles } from './node-content';
import { buildContent } from '../src/content/loader';
import { Game } from '../src/sim/game';
import { defaultFamily } from '../src/sim/state';
import { playDay, playShift } from '../tests/unit/playthrough';

const content = buildContent(nodeContentFiles());
const day = Number(process.argv[2] ?? 5);
const seed = process.argv[3] && !process.argv[3].startsWith('--') ? process.argv[3] : 'SAVE1';
const deduce = process.argv.includes('--deduce');
const g = Game.newGame(content, seed, defaultFamily());
while (g.day < day) {
  playDay(g, { deduce });
  if (g.sleep().gameOver) break;
}
g.beginDay();
if (!g.planFor().rest) playShift(g);
g.state.phase = 'evening';
process.stdout.write(JSON.stringify(g.state));
