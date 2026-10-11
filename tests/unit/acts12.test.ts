import { describe, expect, it } from 'vitest';
import { buildContent } from '../../src/content/loader';
import { contentFiles } from '../../src/content/sources';
import { Game } from '../../src/sim/game';
import { defaultFamily, type FamilyConfig } from '../../src/sim/state';
import { analyzeCase } from '../../src/sim/cases/analyze';
import { playDay, tryKnownCodes } from './playthrough';

const content = buildContent(contentFiles());

describe('Acts I–II', () => {
  it('every authored case analyzes to its stated verdict (unless overridden)', () => {
    const g = Game.newGame(content, 'AUTHORED', defaultFamily());
    for (let day = 1; day <= 15; day++) {
      g.state.day = day;
      g.state.flags[`begun:${day}`] = false;
      const plan = g.planFor(day);
      for (const c of plan.cases.filter((x) => x.authored)) {
        const a = analyzeCase(c, g.analysisContext());
        expect(c.expected.length, c.id).toBeGreaterThan(0);
        if (!content.days.get(day)?.cases.find((x) => x.id === c.id)?.expected) expect(a.expected, c.id).toEqual(c.expected);
      }
    }
  });

  it('a careful clerk plays days 1–15: Coyle, Rook, Marrow, Pim, the ledger, the archive', () => {
    const fam: FamilyConfig = { ...defaultFamily(), children: [{ given: 'Ada', sex: 'f' }] };
    const g = Game.newGame(content, 'ACTS12', fam);
    for (let d = 1; d <= 15; d++) {
      playDay(g, { archive: true, deduce: true, pick: (id) => (id === 'oske.d12.pim' ? 1 : 0) });
      tryKnownCodes(g);
      const night = g.sleep();
      expect(night.gameOver, `day ${d}`).toBeNull();
    }
    const f = g.state.flags;
    expect(f.coyleReferred).toBe(true);
    expect(f.rookReferred).toBe(true);
    expect(f.rookSolvedPublic).toBe(true);
    expect(f.marrowReferred).toBe(true);
    expect(f.ledgerStarted).toBe(true);
    expect(f.protectedPim).toBe(true);
    expect(g.ledger.civic('coyle')?.status).toBe('alive');
    expect(g.hasTool('archive')).toBe(true);
    // Chapter 1 and 2 were provable from what the clerk saw.
    expect(g.deduction.gateCount(2)).toBeGreaterThanOrEqual(6);
    expect(g.state.flags.knowsChildWithdrawn).toBe(true);
    expect(g.archive.isOpen('amber')).toBe(true);
    expect(g.state.day).toBe(16);
  });

  it('a clerk who never looks gets the Act II gate assisted (told, not certain)', () => {
    const g = Game.newGame(content, 'LAZY', defaultFamily());
    for (let d = 1; d <= 15; d++) {
      playDay(g, { archive: false, deduce: false });
      g.sleep();
    }
    expect(g.deduction.gateMet(2)).toBe(true);
    expect(g.deduction.certainty()).toBe('told');
  });
});
