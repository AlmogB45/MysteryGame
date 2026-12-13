/**
 * Round 13 (docs/ROUND13.md): what people say to the clerk's decision — matched to the decision and whether it
 * was right, in four tones — more kinds of people, and a new way for a permit to go to the tray: a visit to
 * someone the Ledger has closed.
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
import { outcomeOf, reactionFor } from '../../src/sim/story/reactions';
import { REACTION_OUTCOMES, TONES } from '../../src/content/schemas';

const content = buildContent(contentFiles());

function serve(s: Shift, c: Case): void {
  s.queue = [c];
  s.index = -1;
  s.next();
}

function at(day: number, seed = 'R13') {
  const g = Game.newGame(content, seed, defaultFamily());
  g.debugJumpToDay(day, 'Desk');
  const s = g.startShift();
  return { g, s };
}

const pool = (o: string, extra: string[] = []): Set<string> => {
  const R = content.reactions;
  const lines = new Set<string>(extra);
  for (const t of TONES) for (const l of R.byOutcome[o as (typeof REACTION_OUTCOMES)[number]]?.[t] ?? []) lines.add(l);
  return lines;
};

describe('reactions: matched to the decision', () => {
  it('every outcome has lines in every tone, and every personality leans somewhere', () => {
    for (const o of REACTION_OUTCOMES) for (const t of TONES) expect(content.reactions.byOutcome[o]?.[t]?.length ?? 0, `${o}.${t}`).toBeGreaterThanOrEqual(2);
    expect(content.personalities.length).toBeGreaterThanOrEqual(15);
    for (const p of content.personalities) expect(Object.keys(p.tones).length, p.id).toBe(4);
  });

  it('the outcome follows what was done and whether it was right', () => {
    const clean = { expected: ['APPROVE'] } as unknown as Case;
    const bad = { expected: ['AMEND'] } as unknown as Case;
    const upstairs = { expected: ['REFER'] } as unknown as Case;
    expect(outcomeOf(clean, 'RECORD', true)).toBe('recorded');
    expect(outcomeOf(bad, 'RECORD', false)).toBe('waved-through');
    expect(outcomeOf(bad, 'CONTEST', true)).toBe('caught');
    expect(outcomeOf(clean, 'CONTEST', false)).toBe('contested-clean');
    expect(outcomeOf(upstairs, 'TRAY', true)).toBe('trayed');
    expect(outcomeOf(clean, 'TRAY', true)).toBe('trayed-needless');
  });

  it('a good permit contested gets indignation, not thanks; recorded, it gets thanks', () => {
    const { g, s } = at(6);
    const c = g.generator.generate(new Rng('clean'), 6, 2, { form: 'RP', outcome: 'APPROVE' });
    serve(s, c);
    const permit = c.docs[0]!;
    s.setSlip({ field: `${permit.id}.name`, value: 'Nobody', source: null });
    const res = s.act('CONTEST')!;
    expect(res.verdict.correct).toBe(false);
    expect(pool('contested-clean').has(res.response), res.response).toBe(true);
    expect(TONES).toContain(res.responseTone);

    const t = at(6, 'R13b');
    const c2 = t.g.generator.generate(new Rng('clean2'), 6, 2, { form: 'RP', outcome: 'APPROVE' });
    serve(t.s, c2);
    const r2 = t.s.act('RECORD')!;
    const pers = content.personalities.find((p) => p.id === c2.petitioner?.personality)?.after.APPROVE ?? [];
    expect(pool('recorded', pers).has(r2.response), r2.response).toBe(true);
  });

  it('the same decision on the same case says the same thing; different people answer in all four tones', () => {
    const { g } = at(12);
    const tones = new Set<string>();
    const lines = new Set<string>();
    for (let i = 0; i < 80; i++) {
      const c = g.generator.generate(new Rng(`t${i}`), 12, 2, { form: 'RP', outcome: 'APPROVE' });
      if (c.authored || c.vignette) continue;
      const a = reactionFor(g, c, 'RECORD', 'APPROVE', true);
      expect(reactionFor(g, c, 'RECORD', 'APPROVE', true)).toEqual(a);
      tones.add(a.tone);
      lines.add(a.text);
    }
    expect([...tones].sort()).toEqual([...TONES].sort());
    expect(lines.size).toBeGreaterThan(20);
  });

  it('a caught fault often gets words about that fault', () => {
    const { g } = at(12);
    const faultLines = new Set(Object.values(content.reactions.byFault['permit-name'] ?? {}).flat());
    let fault = 0;
    for (let i = 0; i < 60; i++) {
      const c = g.generator.generate(new Rng(`f${i}`), 12, 2, { form: 'RP', outcome: 'AMEND', error: 'permit-name' });
      if (faultLines.has(reactionFor(g, c, 'CONTEST', 'AMEND', true).text)) fault++;
    }
    expect(fault).toBeGreaterThan(15);
  });

  it('every new kind of person turns up at the window', () => {
    const { g } = at(20);
    const seen = new Set<string>();
    for (let i = 0; i < 400; i++) {
      const c = g.generator.generate(new Rng(`p${i}`), 20, 3, {});
      if (c.petitioner?.personality) seen.add(c.petitioner.personality);
    }
    for (const id of ['joker', 'pompous', 'grieving', 'suspicious', 'pedant', 'docker', 'devout', 'student']) expect(seen, id).toContain(id);
  });
});

describe('a visit to the closed (host-dead)', () => {
  it('a Visitation Permit to someone the Ledger closed goes in the tray; the host looked up by name costs nothing', () => {
    const { g, s } = at(18);
    g.state.flags.qQueriesForbidden = true;
    const c = g.generator.generate(new Rng('hd'), 18, 3, { form: 'VP', outcome: 'REFER', error: 'host-dead' });
    expect(c.expected).toEqual(['REFER']);
    expect(c.issues.map((i) => i.kind)).toEqual(['host-dead']);
    serve(s, c);
    const host = c.docs.find((d) => d.values.host)!.values.host!;
    const before = g.state.meters.scrutiny;
    const found = s.query({ name: host }).records.filter((r) => `${r.given} ${r.surname}` === host);
    expect(found).toHaveLength(1);
    expect(found[0]!.status).toBe('dead');
    expect(found[0]!.qclass).toBeTruthy();
    expect(g.state.meters.scrutiny).toBe(before);
    // Another name entirely is not the Closing Act's check.
    expect(s.closingCheck({ name: 'Somebody Else' })).toBe(false);
    const res = s.act('TRAY')!;
    expect(res.verdict.correct).toBe(true);
    expect(res.passedTheBuck).toBe(false);
    expect(content.petitionerLines.afterFault['host-dead REFER']).toContain(res.response);
  });

  it('not before its memo; and a living host never shares a closed name by chance', () => {
    const early = at(10);
    const e = early.g.generator.generate(new Rng('early'), 10, 2, { form: 'VP', outcome: 'REFER' });
    expect(e.intent.error).not.toBe('host-dead');
    const { g } = at(22);
    for (let i = 0; i < 150; i++) {
      const c = g.generator.generate(new Rng(`vp${i}`), 22, 3, { form: 'VP' });
      if (c.intent.error === 'host-dead') continue;
      expect(analyzeCase(c, g.analysisContext(), { handbook: true }).issues.some((x) => x.kind === 'host-dead'), c.docs[0]?.values.host).toBe(false);
    }
  });

  it('the Closing Act look-up matches a number however it is spaced', () => {
    const { g, s } = at(6);
    const c = g.generator.generate(new Rng('sp'), 6, 2, { form: 'RP', outcome: 'APPROVE' });
    serve(s, c);
    const no = c.docs.find((d) => d.values.ledgerNo)!.values.ledgerNo!;
    expect(s.closingCheck({ ledgerNo: no.replace(/-/g, ' - ') })).toBe(s.closingCheck({ ledgerNo: no }));
    expect(s.closingCheck({ ledgerNo: no })).toBe(true);
  });
});
