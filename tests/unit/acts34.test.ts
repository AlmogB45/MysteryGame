import { describe, expect, it } from 'vitest';
import { buildContent } from '../../src/content/loader';
import { contentFiles } from '../../src/content/sources';
import { Game } from '../../src/sim/game';
import { defaultFamily, type FamilyConfig } from '../../src/sim/state';
import { analyzeCase } from '../../src/sim/cases/analyze';
import { playDay, tryKnownCodes } from './playthrough';

const content = buildContent(contentFiles());

function playTo(g: Game, last: number, o: Parameters<typeof playDay>[1] = {}): void {
  while (g.day <= last) {
    playDay(g, o);
    tryKnownCodes(g);
    const night = g.sleep();
    expect(night.gameOver, `day ${g.day}`).toBeNull();
  }
}

describe('Acts III–IV', () => {
  it('authored cases analyze to their stated verdicts (days 16–31)', () => {
    const g = Game.newGame(content, 'AUTH34', defaultFamily());
    for (let day = 16; day <= 31; day++) {
      g.state.day = day;
      const plan = g.planFor(day);
      for (const c of plan.cases.filter((x) => x.authored)) {
        const a = analyzeCase(c, g.analysisContext());
        expect(c.expected.length, c.id).toBeGreaterThan(0);
        if (!content.days.get(day)?.cases.find((x) => x.id === c.id)?.expected) expect(a.expected, c.id).toEqual(c.expected);
      }
      // From day 25 the clerk seals Q files himself.
      if (day >= 25) for (const c of plan.cases.filter((x) => x.form === 'Q-9')) expect(c.expected, c.id).toContain('SEAL');
    }
  });

  for (const n of [1, 2, 3]) {
    it(`a careful clerk with ${n} child${n > 1 ? 'ren' : ''} plays to the end of Act IV`, () => {
      const kids = [
        { given: 'Ada', sex: 'f' as const },
        { given: 'Tomas', sex: 'm' as const },
        { given: 'Lise', sex: 'f' as const },
      ].slice(0, n);
      const fam: FamilyConfig = { ...defaultFamily(), children: kids };
      const g = Game.newGame(content, `ACTS34-${n}`, fam);
      playTo(g, 31, { archive: true, deduce: true, pick: (id) => (id === 'oske.d12.pim' ? 1 : 0) });
      const f = g.state.flags;
      expect(f.seedReqArrived).toBe(true);
      expect(f.familyFileArrived).toBe(true);
      expect(f.mirrorSeen).toBe(true);
      expect(f.oskeConfronted).toBe(true);
      expect(g.archive.isOpen('crimson')).toBe(true);
      expect(g.archive.isOpen('heron')).toBe(true);
      expect(g.deduction.gateMet(3)).toBe(true);
      expect(g.deduction.gateMet(4)).toBe(true);
      expect(g.deduction.certainty()).toBe('certain');
      expect(g.state.collections).toContain('song:four-bells');
      expect(g.state.collections).toContain('song:lantern-carol');
      expect(g.state.day).toBe(32);
    });
  }
});
