/**
 * RNG comparison: plays whole saves headlessly with the scripted clerk and records everything the
 * seed decides — per-save story details, the town, every day's weather, event, front page, wireless,
 * street, post, surprises, dream and every case at the desk. Plays seed A twice (it must replay
 * identically) and seed B once (it should differ wherever the RNG is meant to vary), then reports.
 *
 *   npx tsx tools/rng-compare.ts [seedA] [seedB]
 */
import { buildContent } from '../src/content/loader';
import { nodeContentFiles } from './node-content';
import { Game, LAST_DAY } from '../src/sim/game';
import { defaultFamily } from '../src/sim/state';
import { worldVars } from '../src/sim/world/worldvars';
import { drawSurprise } from '../src/sim/world/surprises';
import { streetToday, officeToday, dreamTonight, broadcastTonight } from '../src/sim/story/innerLife';
import { playDay, tryKnownCodes } from '../tests/unit/playthrough';

const content = buildContent(nodeContentFiles());

interface DayPrint {
  day: number;
  weather: string;
  event: string;
  headline: string;
  radio: string;
  posters: string;
  mail: string;
  street: string;
  office: string;
  surprises: string;
  dream: string;
  broadcast: string;
  cases: string[];
}

interface Run {
  world: string;
  population: string;
  days: DayPrint[];
  end: string;
}

function play(seed: string): Run {
  const g = Game.newGame(content, seed, defaultFamily());
  const w = worldVars(seed);
  const pop = g.population;
  const run: Run = {
    world: `amber ${w.amberRule.id} (${w.amberRule.code}) · crimson ${w.crimsonCode} (panel ${w.oskePanel} row ${w.oskeRow}) · family panel ${w.familyPanel}`,
    population: `${pop.citizens.length} citizens; first five: ${pop.citizens.slice(0, 5).map((c) => `${c.given} ${c.surname}`).join(', ')}`,
    days: [],
    end: '',
  };
  for (let day = 1; day <= LAST_DAY - 1; day++) {
    const plan = g.planFor();
    const surprises = (['morning', 'commute', 'evening'] as const).map((where) => drawSurprise(g, where)?.id ?? '-').join('/');
    const print: DayPrint = {
      day,
      weather: plan.weather,
      event: plan.event?.id ?? '-',
      headline: plan.newspaper.headline,
      radio: plan.radio,
      posters: plan.posters.map((p) => p.id).join(','),
      mail: plan.mail.join(','),
      street: streetToday(g).lines.join(' '),
      office: officeToday(g).join(' '),
      surprises,
      dream: '',
      broadcast: '',
      cases: plan.cases.map((c) => `${c.id} ${c.form} ${c.petitioner?.name ?? '-'} [${c.issues.map((i) => i.kind).join('+') || 'clean'}]${c.herrings?.length ? ` h:${c.herrings.join('+')}` : ''}`),
    };
    playDay(g, { archive: true, deduce: true });
    tryKnownCodes(g);
    print.broadcast = broadcastTonight(g).join(' ');
    print.dream = dreamTonight(g)?.id ?? '-';
    run.days.push(print);
    const r = g.sleep();
    if (r.gameOver) {
      run.end = `game over on day ${day}: ${r.gameOver}`;
      break;
    }
  }
  const m = g.state.meters;
  run.end ||= `day ${g.day}: standing ${m.standing}, scrutiny ${m.scrutiny}, money ${m.money}, health ${m.health}`;
  return run;
}

function differs(a: Run, b: Run): { field: string; same: number; total: number }[] {
  const fields: (keyof DayPrint)[] = ['weather', 'event', 'headline', 'radio', 'posters', 'mail', 'street', 'office', 'surprises', 'dream', 'broadcast', 'cases'];
  return fields.map((f) => {
    let same = 0;
    const n = Math.min(a.days.length, b.days.length);
    for (let i = 0; i < n; i++) if (JSON.stringify(a.days[i]![f]) === JSON.stringify(b.days[i]![f])) same++;
    return { field: f, same, total: n };
  });
}

const [seedA = 'P4XNMJ8H', seedB = 'QW7ZK2LM'] = process.argv.slice(2);
const a1 = play(seedA);
const a2 = play(seedA);
const b = play(seedB);

console.log(`# RNG comparison — seed A ${seedA}, seed B ${seedB}\n`);
const same = JSON.stringify(a1) === JSON.stringify(a2);
console.log(`Replay of seed A is ${same ? 'IDENTICAL' : 'DIFFERENT (determinism broken!)'}.\n`);
console.log(`A world: ${a1.world}\nB world: ${b.world}\n`);
console.log(`A town: ${a1.population}\nB town: ${b.population}\n`);
console.log(`A end: ${a1.end}\nB end: ${b.end}\n`);
console.log('| What | days identical between A and B |\n|---|---|');
for (const d of differs(a1, b)) console.log(`| ${d.field} | ${d.same} / ${d.total} |`);
const caseIds = (r: Run) => r.days.flatMap((d) => d.cases);
const kinds = (r: Run) => {
  const k: Record<string, number> = {};
  for (const c of caseIds(r)) for (const x of (c.match(/\[(.*?)\]/)?.[1] ?? '').split('+')) k[x] = (k[x] ?? 0) + 1;
  return k;
};
console.log(`\nA cases: ${caseIds(a1).length}, story ${caseIds(a1).filter((c) => !/^p\d+-/.test(c)).length}; fault mix ${JSON.stringify(kinds(a1))}`);
console.log(`B cases: ${caseIds(b).length}, story ${caseIds(b).filter((c) => !/^p\d+-/.test(c)).length}; fault mix ${JSON.stringify(kinds(b))}`);
const petA = new Set(caseIds(a1).map((c) => c.split(' ').slice(2, 4).join(' ')));
const petB = new Set(caseIds(b).map((c) => c.split(' ').slice(2, 4).join(' ')));
console.log(`Petitioner names shared by A and B: ${[...petA].filter((x) => petB.has(x)).length} of ${petA.size}`);
for (const day of [1, 9, 20, 33]) {
  const da = a1.days[day - 1],
    db = b.days[day - 1];
  if (!da || !db) continue;
  console.log(`\n## Day ${day}\nA: ${da.weather} · ${da.event} · "${da.headline}" · surprises ${da.surprises} · dream ${da.dream}\n   ${da.cases.join('\n   ')}\nB: ${db.weather} · ${db.event} · "${db.headline}" · surprises ${db.surprises} · dream ${db.dream}\n   ${db.cases.join('\n   ')}`);
}
