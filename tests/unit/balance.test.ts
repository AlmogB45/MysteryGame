/**
 * Balance: an imperfect clerk (wrong on roughly one case in five, never looks at anything) must still be
 * able to pay his way through all 36 days on a sensible budget, and a careful one should end comfortably.
 */
import { describe, expect, it } from 'vitest';
import { buildContent } from '../../src/content/loader';
import { contentFiles } from '../../src/content/sources';
import { Game } from '../../src/sim/game';
import { defaultFamily } from '../../src/sim/state';
import type { Stamp } from '../../src/sim/cases/types';
import { playDay } from './playthrough';

const content = buildContent(contentFiles());

function run(seed: string, wrongEvery: number): { money: number[]; standing: number; overs: number } {
  const g = Game.newGame(content, seed, defaultFamily());
  let n = 0;
  const money: number[] = [];
  let overs = 0;
  while (g.day <= 35) {
    playDay(g, {
      stampFor: (_id, expected) => {
        n++;
        if (wrongEvery && n % wrongEvery === 0) return (['APPROVE', 'AMEND', 'REJECT', 'REFER'] as Stamp[]).find((s) => !expected.includes(s)) as Stamp;
        return expected[0] as Stamp;
      },
    });
    const night = g.sleep();
    if (night.gameOver) {
      overs++;
      break;
    }
    money.push(g.state.meters.money);
  }
  return { money, standing: g.state.meters.standing, overs };
}

describe('balance', () => {
  it('a careful clerk ends Act IV with savings and good standing', () => {
    const r = run('BAL-CAREFUL', 0);
    expect(r.overs).toBe(0);
    expect(r.money[r.money.length - 1]).toBeGreaterThan(40);
    expect(r.standing).toBeGreaterThan(70);
  });

  it('a clerk who is wrong one time in five still survives, but only just', () => {
    const r = run('BAL-SLOPPY', 5);
    expect(r.overs).toBe(0);
    expect(Math.min(...r.money)).toBeGreaterThan(-20);
  });

  it('a clerk who is wrong half the time is in real trouble', () => {
    const r = run('BAL-BAD', 2);
    const end = r.money[r.money.length - 1] ?? 0;
    expect(r.overs > 0 || end < 20 || r.standing < 30).toBe(true);
  });
});
