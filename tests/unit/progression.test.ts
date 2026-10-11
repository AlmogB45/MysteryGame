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
});
