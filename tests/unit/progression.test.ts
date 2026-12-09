/**
 * Progression audit (docs/PROGRESSION.md): every correction the game requires can be proved by at
 * least two independent routes, and the perfect clerk can actually reach one of them.
 */
import { describe, expect, it } from 'vitest';
import { buildContent } from '../../src/content/loader';
import { contentFiles } from '../../src/content/sources';
import { Game } from '../../src/sim/game';
import { defaultFamily } from '../../src/sim/state';
import { auditCases } from '../../src/sim/story/audit';
import { solveCase } from '../../src/sim/cases/solve';
import { pickValues, pickSources } from '../../src/ui/slipChoices';
import { acceptedActions } from '../../src/sim/cases/verdict';
import { difference } from '../../src/sim/cases/compare';

const content = buildContent(contentFiles());

describe('progression', () => {
  for (const seed of ['AUDIT', 'ROUTES-2', 'ROUTES-3']) {
    it(`every required correction has two routes (${seed})`, () => {
      const g = Game.newGame(content, seed, defaultFamily());
      const rows = auditCases(g);
      expect(rows.length).toBeGreaterThan(20);
      const weak = rows.filter((r) => r.routes.length < 2).map((r) => `day ${r.day} ${r.caseId} ${r.form} ${r.kind} ${r.wrong} → ${r.routes.join(', ')}`);
      expect(weak).toEqual([]);
      expect(rows.filter((r) => r.wrong === '(none)')).toEqual([]);
    });
  }

  it('the true value is always on the slip’s list, and so is a proof (after printing the Ledger if needed)', () => {
    const g = Game.newGame(content, 'CHOICES', defaultFamily());
    const missing: string[] = [];
    let checked = 0;
    for (let d = 1; d <= 37; d++) {
      g.state.day = d;
      const plan = g.planFor(d);
      if (plan.rest) continue;
      const s = g.startShift();
      for (const c of plan.cases) {
        if (!acceptedActions(c).includes('CONTEST') || acceptedActions(c).includes('RECORD')) continue;
        s.queue = [c];
        s.index = -1;
        s.next();
        const sol = solveCase(s, c);
        if (!sol.slip || !sol.issue) continue;
        checked++;
        const values = pickValues(g, s, sol.slip.field).map((x) => x.value);
        const t = sol.issue.truth;
        if (t && !(sol.issue.orNone && values.includes(null)) && !values.some((v) => v !== null && (difference(sol.issue!.truthAttr ?? 'text', v, t) === 'same' || v.includes(t)))) missing.push(`day ${d} ${c.id} value "${t}" not offered for ${sol.slip.field}`);
        const sources = pickSources(g, s).map((x) => x.value);
        if (sol.slip.source && !sol.slip.source.startsWith('note:') && !sources.includes(sol.slip.source)) missing.push(`day ${d} ${c.id} source ${sol.slip.source} not offered`);
      }
    }
    expect(checked).toBeGreaterThan(30);
    expect(missing).toEqual([]);
  });
});
