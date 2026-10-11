import { describe, expect, it } from 'vitest';
import { buildContent } from '../../src/content/loader';
import { contentFiles } from '../../src/content/sources';
import { Game } from '../../src/sim/game';
import { defaultFamily } from '../../src/sim/state';
import { Rng } from '../../src/sim/rng/rng';
import { difference, misspell, transposeDigits } from '../../src/sim/cases/compare';
import { analyzeCase } from '../../src/sim/cases/analyze';
import type { FormCode, Stamp, Case } from '../../src/sim/cases/types';
import type { XRef } from '../../src/sim/cases/crossref';

const content = buildContent(contentFiles());

function newGame(seed = 'CASESEED') {
  const g = Game.newGame(content, seed, defaultFamily());
  g.state.day = 3;
  return g;
}

describe('compare', () => {
  it('classifies slips as clerical and other values as substantive', () => {
    const rng = new Rng('cmp');
    for (let i = 0; i < 200; i++) {
      const name = rng.pick(['Edda Marrow', 'Aurel Penhallow', 'Bo Bly', 'Wilhelmina Fairweather-Holt']);
      expect(difference('name', name, misspell(rng, name))).toBe('clerical');
      const no = 'OS 4471-0923';
      expect(difference('ledgerNo', no, transposeDigits(rng, no))).toBe('clerical');
    }
    expect(difference('name', 'Edda Marrow', 'Ruth Coyle')).toBe('substantive');
    expect(difference('ledgerNo', 'OS 4471-0923', 'OS 1234-5678')).toBe('substantive');
    expect(difference('birth', '14.XI.372', '15.XI.372')).toBe('clerical');
    expect(difference('birth', '14.XI.372', '14.XI.365')).toBe('substantive');
  });
});

describe('case generation', () => {
  const forms: FormCode[] = ['L-12', 'R-3', 'D-1', 'P-4', 'Q-9', 'M-7'];
  const outcomes: Stamp[] = ['APPROVE', 'AMEND', 'REJECT', 'REFER'];

  it('produces cases whose analysis matches their intended verdict', () => {
    const g = newGame();
    let made = 0;
    for (const form of forms) {
      for (const outcome of outcomes) {
        for (let k = 0; k < 6; k++) {
          const c = g.generator.generate(new Rng(`${form}/${outcome}/${k}`), 3, 1, { form, outcome });
          if (c.intent.outcome !== outcome || c.form !== form) continue; // generator fell back
          made++;
          const a = analyzeCase(c, g.analysisContext());
          expect(a.expected[0], `${c.form} ${c.intent.error}`).toBe(outcome);
          expect(c.expected).toEqual(a.expected);
        }
      }
    }
    expect(made).toBeGreaterThan(60);
  });

  it('random daily mixes are always solvable and varied', () => {
    const g = newGame('MIX');
    const seen = new Set<string>();
    for (let i = 0; i < 120; i++) {
      const c = g.generator.generate(new Rng(`mix${i}`), 3, 1);
      expect(c.expected.length).toBeGreaterThan(0);
      seen.add(`${c.form}:${c.expected[0]}`);
      expect(c.docs.length).toBeGreaterThan(0);
      if (c.petitioner) expect(c.petitioner.greet.length).toBeGreaterThan(0);
    }
    expect(seen.size).toBeGreaterThan(10);
  });

  it('AMEND/REJECT issues on papers can be found by cross-referencing', () => {
    const g = newGame('XREF');
    const shift = g.startShift();
    let checked = 0;
    for (let i = 0; i < 80; i++) {
      const c = g.generator.generate(new Rng(`xr${i}`), 3, 1, { outcome: i % 2 ? 'AMEND' : 'REJECT' });
      const fieldIssue = c.issues.find((iss) => iss.refs.filter((r) => /^[a-z]+\d+\.[\w]+$/.test(r) && !r.endsWith('._rev') && !r.endsWith('._seal')).length >= 1 && iss.refs.length >= 2);
      if (!fieldIssue) continue;
      // Simulate: print the ledger extract for any ledger ref, then compare the two refs.
      shift.queue = [c];
      shift.index = -1;
      shift.next();
      const refs: XRef[] = [];
      for (const r of fieldIssue.refs) {
        if (r === 'calendar') refs.push({ kind: 'calendar' });
        else if (r === 'face') refs.push({ kind: 'face' });
        else if (r.startsWith('rule:')) refs.push({ kind: 'rule', ruleId: r.slice(5) });
        else if (r.startsWith('ledger:')) {
          const [key, attr] = r.slice(7).split('.') as [string, string];
          const slip = shift.print(key)!;
          const fieldKey = { name: 'name', ledgerNo: 'ledgerNo', birth: 'birth', address: 'address', status: 'status', recordClass: 'class', deathDate: 'died', district: 'district' }[attr];
          if (!fieldKey) continue;
          refs.push({ kind: 'field', docId: slip.id, field: fieldKey });
        } else {
          const [docId, field] = r.split('.') as [string, string];
          refs.push({ kind: 'field', docId, field });
        }
      }
      if (refs.length < 2) continue;
      const res = shift.crossRef(refs);
      expect(['finding', 'explained'], `${c.form} ${c.intent.error}: ${res.text}`).toContain(res.result);
      if (res.result === 'finding') expect(res.finding?.relevant).toBe(true);
      checked++;
    }
    expect(checked).toBeGreaterThan(20);
  });

  it('new faults: a photograph of a stranger, a false seal, an expired permit', () => {
    const g = newGame('NEWFAULTS');
    g.state.day = 12;
    const shift = g.startShift();
    for (const [form, error, kind] of [['R-3', 'photo-other', 'photo'], ['L-12', 'forged-seal', 'forged-seal'], ['R-3', 'permit-expired', 'expired']] as const) {
      const c = g.generator.generate(new Rng(`nf-${error}`), 12, 2, { form, outcome: 'REJECT', error });
      expect(c.intent.error, `${form} ${error}`).toBe(error);
      expect(c.expected).toEqual(['REJECT']);
      const issue = c.issues.find((i) => i.kind === kind);
      expect(issue, `${error} → ${kind}`).toBeTruthy();
      shift.queue = [c];
      shift.index = -1;
      shift.next();
      if (error === 'photo-other') {
        const id = c.docs.find((d) => d.type === 'id_booklet')!;
        expect(shift.crossRef([{ kind: 'field', docId: id.id, field: '_photo' }, { kind: 'face' }]).result).toBe('finding');
      }
      if (error === 'forged-seal') {
        const sealed = c.docs.find((d) => d.sealForged)!;
        const res = shift.crossRef([{ kind: 'field', docId: sealed.id, field: '_seal' }]);
        expect(res.result).toBe('finding');
        expect(res.finding?.relevant).toBe(true);
      }
    }
  });
});

describe('shift', () => {
  it('a perfect clerk processes a full day correctly and gets paid', () => {
    const g = newGame('SHIFT');
    g.state.day = 2;
    const s = g.startShift();
    let c: Case | null;
    let n = 0;
    const money0 = g.state.meters.money;
    while ((c = s.next()) && n < 8) {
      const res = s.stamp(c.expected[0] as Stamp);
      expect(res?.verdict.correct).toBe(true);
      s.tick(40);
      n++;
    }
    const report = g.finishShift();
    expect(report.correct).toBe(report.processed);
    expect(g.state.meters.money).toBeGreaterThan(money0);
    expect(g.state.phase).toBe('evening');
  });

  it('wrong stamps after two warnings cost standing', () => {
    const g = newGame('WRONG');
    const s = g.startShift();
    const st0 = g.state.meters.standing;
    for (let i = 0; i < 4; i++) {
      const c = s.next()!;
      const wrong = (['APPROVE', 'AMEND', 'REJECT', 'REFER'] as Stamp[]).find((x) => !c.expected.includes(x))!;
      s.stamp(wrong);
    }
    expect(s.warnings).toBe(4);
    expect(g.state.meters.standing).toBeLessThan(st0);
  });
});
