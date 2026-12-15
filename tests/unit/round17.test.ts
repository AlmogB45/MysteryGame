/**
 * Round 17 (docs/ROUND17.md): the thread and the pen made good; cases with more in them; a one-page Lawbook and
 * the office wall; instruments for forgeries the eye can't see; trouble at the window.
 */
import { describe, expect, it } from 'vitest';
import { buildContent } from '../../src/content/loader';
import { contentFiles } from '../../src/content/sources';
import { Game } from '../../src/sim/game';
import { defaultFamily } from '../../src/sim/state';
import { Rng } from '../../src/sim/rng/rng';
import type { Case } from '../../src/sim/cases/types';
import type { Shift } from '../../src/sim/shift/shift';
import type { XRef } from '../../src/sim/cases/crossref';
import { relevantSources, relevantValues, pickSources } from '../../src/ui/slipChoices';

const content = buildContent(contentFiles());
const field = (docId: string, f: string): XRef => ({ kind: 'field', docId, field: f });

function serve(s: Shift, c: Case): void {
  s.queue = [c];
  s.index = -1;
  s.next();
}

function at(day: number, seed = 'R17') {
  const g = Game.newGame(content, seed, defaultFamily());
  g.debugJumpToDay(day, 'Desk');
  const s = g.startShift();
  return { g, s };
}

describe('the pen’s slip offers what bears on the entry (phase 1)', () => {
  it('a misspelt name on a permit: the booklet and the thread first, its true name offered, no page that only explains', () => {
    const { g, s } = at(5);
    const c = g.generator.generate(new Rng('slip1'), 5, 1, { form: 'RP', outcome: 'AMEND', error: 'permit-name' });
    serve(s, c);
    const permit = c.docs.find((d) => d.type.startsWith('permit_'))!;
    const book = c.docs.find((d) => d.type === 'id_booklet')!;
    const entry = `${permit.id}.name`;
    // Before any thread: the booklet is the first proof offered; the long list is far longer.
    const before = relevantSources(g, s, entry);
    expect(before[0]?.value).toBe(book.id);
    expect(before.length).toBeLessThanOrEqual(5);
    expect(pickSources(g, s).length).toBeGreaterThan(before.length * 3);
    expect(before.some((c) => /explains|two powers|What a stamp does/i.test(c.label))).toBe(false);
    // A thread of his own from the entry goes first.
    s.thread(field(permit.id, 'name'), field(book.id, 'name'));
    const after = relevantSources(g, s, entry);
    expect(after[0]?.value).toMatch(/^thread:/);
    expect(after[0]?.label).toMatch(/they disagree/);
    // The true value: the booklet's spelling, not the permit's own.
    const values = relevantValues(g, s, entry)!;
    expect(values.map((v) => v.value)).toContain(book.values.name);
    expect(values.map((v) => v.value)).not.toContain(permit.values.name);
  });

  it('a seal has no value to choose; a date offers the calendar', () => {
    const { g, s } = at(9);
    const c = g.generator.generate(new Rng('slip2'), 9, 1, { form: 'RP', outcome: 'REJECT', error: 'permit-expired' });
    serve(s, c);
    const permit = c.docs.find((d) => d.type.startsWith('permit_'))!;
    expect(relevantValues(g, s, `${permit.id}._seal`)).toBeNull();
    expect(relevantSources(g, s, `${permit.id}.expiry`).map((x) => x.value)).toContain('calendar');
  });
});
