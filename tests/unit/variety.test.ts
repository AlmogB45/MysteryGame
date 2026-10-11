/**
 * Randomness: per-save story details, petitioner personalities, events, post, front pages and the
 * small surprises of the day all vary with the seed — and stay deterministic for a given seed.
 */
import { describe, expect, it } from 'vitest';
import { buildContent } from '../../src/content/loader';
import { contentFiles } from '../../src/content/sources';
import { Game } from '../../src/sim/game';
import { defaultFamily } from '../../src/sim/state';
import { Rng } from '../../src/sim/rng/rng';
import { worldVars, worldTemplateVars } from '../../src/sim/world/worldvars';
import { drawSurprise, chooseSurprise } from '../../src/sim/world/surprises';

const content = buildContent(contentFiles());
const newGame = (seed: string) => Game.newGame(content, seed, defaultFamily());

describe('per-save story details', () => {
  it('vary by seed and are stable for a seed', () => {
    const rules = new Set<string>();
    const codes = new Set<string>();
    for (let i = 0; i < 40; i++) {
      const w = worldVars(`WV${i}`);
      rules.add(w.amberRule.id);
      codes.add(w.crimsonCode);
      expect(w.crimsonCode).toMatch(/^\d{4}$/);
      expect(w.familyPanel).not.toBe(w.oskePanel);
    }
    expect(rules.size).toBeGreaterThanOrEqual(3);
    expect(codes.size).toBeGreaterThan(20);
    expect(worldVars('SAME')).toEqual(worldVars('SAME'));
  });

  it('reach the content: the blotter, the Wall and the archive agree', () => {
    const g = newGame('WVTEXT');
    const v = worldTemplateVars('WVTEXT');
    expect(g.text("Pim's blotter: '{@amberHint}'")).toContain(String(v.amberHint));
    expect(g.archive.tryCode('crimson', '0000') || v.crimsonCode === '0000').toBe(v.crimsonCode === '0000');
    expect(g.archive.tryCode('crimson', String(v.crimsonCode))).toBe(true);
    expect(g.archive.tryCode('amber', String(v.amberCode))).toBe(true);
  });
});

describe('petitioners', () => {
  it('come with personalities, and answer questions in character', () => {
    const g = newGame('PERS');
    g.state.day = 6;
    g.startShift();
    const seen = new Set<string>();
    let tips = 0;
    for (let i = 0; i < 80; i++) {
      const c = g.generator.generate(new Rng(`p${i}`), 6, 1);
      if (!c.petitioner) continue;
      if (c.petitioner.personality) seen.add(c.petitioner.personality);
      if (c.petitioner.tip) tips++;
      const kind = c.issues[0]?.kind ?? 'default';
      expect(g.generator.answer(new Rng(`a${i}`), c.petitioner, kind).length).toBeGreaterThan(0);
    }
    expect(seen.size).toBeGreaterThanOrEqual(5);
    expect(tips).toBeGreaterThan(0);
  });

  it('some bad papers come with a bribe', () => {
    const g = newGame('BRIBE');
    g.state.day = 10;
    let bribes = 0;
    for (let i = 0; i < 200; i++) {
      const c = g.generator.generate(new Rng(`b${i}`), 10, 2, { outcome: 'REJECT' });
      if (c.petitioner?.bribe) {
        bribes++;
        expect(c.expected).toContain('REJECT');
        expect(c.petitioner.bribeLine).toBeTruthy();
      }
    }
    expect(bribes).toBeGreaterThan(0);
  });
});

describe('daily life', () => {
  it('events, front pages and post vary across a month', () => {
    const g = newGame('DAILY');
    const events = new Set<string>();
    const headlines = new Set<string>();
    const mail = new Set<string>();
    for (let d = 2; d <= 35; d++) {
      g.state.day = d;
      const p = g.planFor(d);
      if (p.event) events.add(p.event.id);
      headlines.add(p.newspaper.headline);
      expect(p.newspaper.stories.length).toBeGreaterThan(0);
      for (const m of p.mail) mail.add(m);
    }
    expect(events.size).toBeGreaterThanOrEqual(4);
    expect(headlines.size).toBeGreaterThanOrEqual(15);
    expect([...mail].some((m) => content.letters.get(m)?.pool)).toBe(true);
  });

  it('surprises: at most one per place per day, idempotent, choices apply', () => {
    const g = newGame('SURPRISE');
    let n = 0;
    for (let d = 2; d <= 35; d++) {
      g.state.day = d;
      for (const where of ['morning', 'commute', 'evening'] as const) {
        const s = drawSurprise(g, where);
        expect(drawSurprise(g, where)).toBeNull();
        if (!s) continue;
        n++;
        if (s.choices.length) {
          const before = g.state.meters.money;
          chooseSurprise(g, s, 0);
          expect(g.state.meters.money - before).toBe(s.choices[0]?.effects?.money ?? 0);
        }
      }
    }
    expect(n).toBeGreaterThan(10);
  });
});
