import { describe, expect, it } from 'vitest';
import { buildContent } from '../../src/content/loader';
import { contentFiles } from '../../src/content/sources';
import { Game } from '../../src/sim/game';
import { defaultFamily } from '../../src/sim/state';
import { Rng } from '../../src/sim/rng/rng';
import { difference, misspell, transposeDigits } from '../../src/sim/cases/compare';
import { analyzeCase } from '../../src/sim/cases/analyze';
import type { FormCode, Stamp, Case } from '../../src/sim/cases/types';
import { solveCase, actPerfectly } from '../../src/sim/cases/solve';
import { refFromKey } from '../../src/sim/cases/thread';
import { actWrongly } from './playthrough';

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
          const a = analyzeCase(c, g.analysisContext(), { handbook: true });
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

  it('every fault a contest needs can be found with the thread and proved by a reachable source', () => {
    const g = newGame('XREF');
    const shift = g.startShift();
    let checked = 0;
    for (let i = 0; i < 80; i++) {
      const c = g.generator.generate(new Rng(`xr${i}`), 12, 2, { outcome: i % 2 ? 'AMEND' : 'REJECT' });
      shift.queue = [c];
      shift.index = -1;
      shift.next();
      const sol = solveCase(shift, c);
      if (sol.action !== 'CONTEST') continue; // Q files go to the tray

      expect(sol.slip?.source, `${c.form} ${c.intent.error}: no reachable source`).toBeTruthy();
      // The thread between the faulty entry and its proof reports a mismatch (where both are fields).
      const issue = sol.issue!;
      const src = sol.slip!.source!;
      const srcDoc = shift.deskDocs().find((d) => d.id === src);
      const wrongField = issue.wrong!.includes('.') ? issue.wrong!.split('.')[1]! : '';
      if (srcDoc && issue.truth && !wrongField.startsWith('_')) {
        const t = g.content.docTypeById.get(srcDoc.type)?.fields.find((f) => difference(issue.truthAttr ?? 'text', srcDoc.values[f.key] ?? '', issue.truth!) === 'same');
        if (t) {
          const th = shift.thread(refFromKey(issue.wrong!), { kind: 'field', docId: srcDoc.id, field: t.key });
          expect(th?.result, `${c.form} ${c.intent.error}: ${th?.text}`).toBe('mismatch');
        }
      }
      shift.setSlip(sol.slip);
      const r = shift.act('CONTEST')!;
      expect(r.score?.result, `${c.form} ${c.intent.error}`).toBe('full');
      checked++;
    }
    expect(checked).toBeGreaterThan(60);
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
        expect(shift.thread({ kind: 'field', docId: id.id, field: '_photo' }, { kind: 'face' })?.result).toBe('mismatch');
      }
      if (error === 'forged-seal') {
        const sealed = c.docs.find((d) => d.sealForged)!;
        const genuine = c.docs.find((d) => d.sealed && !d.sealForged && d.type !== 'id_booklet') ?? c.docs.find((d) => d.sealed && !d.sealForged);
        if (genuine) expect(shift.thread({ kind: 'field', docId: sealed.id, field: '_seal' }, { kind: 'field', docId: genuine.id, field: '_seal' })?.result).not.toBe('match');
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
      expect(c.id).toBeTruthy();
      const res = actPerfectly(s);
      expect(res?.verdict.correct).toBe(true);
      s.tick(40);
      n++;
    }
    const report = g.finishShift();
    expect(report.correct).toBe(report.processed);
    expect(g.state.meters.money).toBeGreaterThan(money0);
    expect(g.state.phase).toBe('evening');
  });

  it('wrong actions after two warnings cost standing', () => {
    const g = newGame('WRONG');
    const s = g.startShift();
    const st0 = g.state.meters.standing;
    for (let i = 0; i < 4; i++) {
      s.next();
      actWrongly(s);
    }
    expect(s.warnings).toBe(4);
    expect(g.state.meters.standing).toBeLessThan(st0);
  });
});
