/**
 * Round 14 (docs/ROUND14.md): more ways a permit is void (a figure written over, a permit outlasting its
 * booklet, VOID in violet ink, the Varrow quarantine), the lamp in daily use, a circular a day, the Help
 * button, the night's leads, and a shorter day.
 */
import { describe, expect, it } from 'vitest';
import { buildContent } from '../../src/content/loader';
import { contentFiles } from '../../src/content/sources';
import { Game } from '../../src/sim/game';
import { defaultFamily } from '../../src/sim/state';
import { Rng } from '../../src/sim/rng/rng';
import { analyzeCase } from '../../src/sim/cases/analyze';
import type { Case } from '../../src/sim/cases/types';
import type { Shift } from '../../src/sim/shift/shift';
import type { XRef } from '../../src/sim/cases/crossref';
const field = (docId: string, f: string): XRef => ({ kind: 'field', docId, field: f });
import { nextHint, helpOffered, stuck } from '../../src/sim/story/help';
import { NightRun } from '../../src/sim/night/night';
import { TUNING } from '../../src/sim/tuning';
import { solveCase } from '../../src/sim/cases/solve';

const content = buildContent(contentFiles());

function serve(s: Shift, c: Case): void {
  s.queue = [c];
  s.index = -1;
  s.next();
}

function at(day: number, seed = 'R14') {
  const g = Game.newGame(content, seed, defaultFamily());
  g.debugJumpToDay(day, 'Desk');
  const s = g.startShift();
  return { g, s };
}

const rule = (ruleId: string) => ({ kind: 'rule' as const, ruleId });

describe('more ways a permit is void', () => {
  it('a figure written over: the page wants the lamp first, then finds it; the contest is exact', () => {
    const { g, s } = at(6);
    const c = g.generator.generate(new Rng('alt'), 6, 2, { form: 'RP', outcome: 'REJECT', error: 'altered' });
    expect(c.issues.map((i) => i.kind)).toEqual(['altered']);
    serve(s, c);
    const permit = c.docs[0]!;
    expect(permit.overwritten?.expiry).toBeTruthy();
    expect(s.thread(rule('core.altered'), field(permit.id, 'expiry'))!.result).toBe('cannot');
    s.light(permit.id, 'lamp');
    expect(s.thread(rule('core.altered'), field(permit.id, 'expiry'))!.result).toBe('mismatch');
    const opt = s.contestOptions().find((o) => o.slip.field === `${permit.id}.expiry`);
    expect(opt).toBeTruthy();
    s.setSlip(opt!.slip);
    const res = s.act('CONTEST')!;
    expect(res.verdict.correct).toBe(true);
    expect(res.score?.result).toBe('full');
  });

  it('VOID in violet ink shows only under the UV bulb', () => {
    const { g, s } = at(18);
    const c = g.generator.generate(new Rng('void'), 18, 3, { form: 'PP', outcome: 'REJECT', error: 'void' });
    expect(c.issues.map((i) => i.kind)).toEqual(['void']);
    serve(s, c);
    const permit = c.docs[0]!;
    expect(permit.uv?.some((u) => u.text.startsWith('VOID'))).toBe(true);
    s.light(permit.id, 'lamp');
    expect(s.thread(rule('core.void'), field(permit.id, '_form'))!.result).toBe('cannot');
    s.light(permit.id, 'uv');
    expect(s.thread(rule('core.void'), field(permit.id, '_form'))!.result).toBe('mismatch');
  });

  it('a permit may not outlast its booklet; and no clean permit ever does', () => {
    const { g, s } = at(9);
    const c = g.generator.generate(new Rng('out'), 9, 2, { form: 'WP', outcome: 'REJECT', error: 'outlasts' });
    expect(c.issues.map((i) => i.kind)).toEqual(['outlasts']);
    serve(s, c);
    expect(s.thread(rule('core.outlast'), field(c.docs[0]!.id, 'expiry'))!.result).toBe('mismatch');
    for (let i = 0; i < 120; i++) {
      const k = g.generator.generate(new Rng(`clean${i}`), 9, 2, { outcome: 'APPROVE' });
      if (k.authored) continue;
      expect(analyzeCase(k, g.analysisContext(), { handbook: true }).issues.some((x) => x.kind === 'outlasts')).toBe(false);
    }
  });

  it('the Varrow quarantine: only while the notice stands, and only into Varrow', () => {
    const { g, s } = at(19);
    const c = g.generator.generate(new Rng('q'), 19, 3, { form: 'VP', outcome: 'REJECT', error: 'quarantine' });
    expect(c.docs[0]!.values.visiting).toBe('Varrow');
    serve(s, c);
    expect(s.thread(rule('notice.varrow'), field(c.docs[0]!.id, 'visiting'))!.result).toBe('mismatch');
    // A clean permit that day never goes to Varrow by chance.
    for (let i = 0; i < 80; i++) {
      const k = g.generator.generate(new Rng(`v${i}`), 19, 3, { form: 'RP', outcome: 'APPROVE' });
      if (!k.authored && !k.vignette) expect(k.docs[0]!.values.to).not.toBe('Varrow');
    }
    expect(at(25).g.rules().some((r) => r.id === 'notice.varrow')).toBe(false);
  });

  it('the headless clerk solves the new faults', () => {
    for (const [err, day, form] of [['altered', 6, 'WP'], ['outlasts', 9, 'RP'], ['void', 18, 'RP'], ['quarantine', 19, 'RP']] as const) {
      const { g, s } = at(day, `SOLVE-${err}`);
      const c = g.generator.generate(new Rng(err), day, 3, { form, outcome: 'REJECT', error: err });
      serve(s, c);
      const sol = solveCase(s, c);
      if (sol.slip) s.setSlip(sol.slip);
      expect(s.act(sol.action)!.verdict.correct, err).toBe(true);
    }
  });
});

describe('days with a meaning', () => {
  it('a circular on every working day without a memo of its own', () => {
    for (let day = 2; day <= 34; day++) {
      const { s } = at(day);
      if (s.plan.script?.flags?.sunday || [7, 14, 21, 28].includes(day)) continue;
      const own = (s.plan.script?.deskDocs ?? []).length;
      const circ = s.plan.deskDocs.filter((d) => d.type === 'circular');
      expect(circ.length, `day ${day}`).toBe(own ? 0 : 1);
    }
  });

  it('the day is shorter: the bell at half past four, four at most to see', () => {
    expect(TUNING.shift.endMinute).toBe(16 * 60 + 30);
    for (const day of [12, 18, 26]) expect(at(day).s.plan.quota).toBeLessThanOrEqual(4);
  });
});

describe('the Help button', () => {
  it('offered when the story has stood still two days, with a hint about something still open', () => {
    const g = Game.newGame(content, 'HELP', defaultFamily());
    g.debugJumpToDay(16, 'Evening');
    g.state.flags['progress:day'] = 16;
    expect(stuck(g)).toBe(false);
    expect(helpOffered(g)).toBeNull();
    g.state.flags['progress:day'] = 13;
    const h = helpOffered(g);
    expect(h).not.toBeNull();
    expect(g.state.assertions[h!.id]?.confirmed).toBeFalsy();
    expect(h!.hint.length).toBeGreaterThan(10);
    // Learning something moves the clock.
    g.learn(['clue.ostrel-heights']);
    expect(stuck(g)).toBe(false);
  });

  it('every hint names a board assertion; every assertion has a hint', () => {
    const ids = content.chapters.flatMap((c) => c.assertions.map((a) => a.id));
    for (const id of ids) expect(content.help.has(id), id).toBe(true);
    expect(nextHint(Game.newGame(content, 'H2', defaultFamily()))).not.toBeNull();
  });
});

describe('the night made clearer', () => {
  it('TONIGHT leads follow what he knows and go when done', () => {
    const g = Game.newGame(content, 'NIGHT14', defaultFamily());
    g.debugJumpToDay(13, 'Evening');
    const run = new NightRun(g);
    const ids = run.leads().map((l) => l.id);
    expect(ids).toContain('clerks.pim-drawer');
    expect(ids).toContain('lodge.board');
    expect(ids).not.toContain('oske.drawer');
    g.setFlag('item:key.oske', true);
    expect(run.leads().map((l) => l.id)).toContain('oske.drawer');
    expect(run.leads().map((l) => l.id)).not.toContain('lodge.board');
  });
});

describe('the prologue', () => {
  it('the baby has a baby’s line', () => {
    const baby = content.dialogues.get('prologue.traits.baby')?.lines ?? [];
    expect(baby.length).toBeGreaterThanOrEqual(3);
    expect(baby.some((l) => /lock-keeper|school|drew/.test(l.text))).toBe(false);
  });
});
