/**
 * Regressions from the Round 3 hand play-through (docs/BUGS.md B-020…): things a player saw on screen.
 */
import { describe, expect, it } from 'vitest';
import { buildContent } from '../../src/content/loader';
import { contentFiles } from '../../src/content/sources';
import { Game } from '../../src/sim/game';
import { defaultFamily } from '../../src/sim/state';
import { Rng } from '../../src/sim/rng/rng';
import { timelyGreeting } from '../../src/sim/shift/greeting';
import { pickSources } from '../../src/ui/slipChoices';
import { valueIsTrue } from '../../src/sim/cases/slip';
import { forgeryAvailable } from '../../src/sim/act5/act5';
import { solveCase } from '../../src/sim/cases/solve';
import { clearlyDifferent } from '../../src/sim/cases/generate';
import { officeToday, streetToday, writeJournal } from '../../src/sim/story/innerLife';

const content = buildContent(contentFiles());

describe('round 3 play-through regressions', () => {
  it('greetings follow the clock: no "Morning." after noon', () => {
    expect(timelyGreeting('Morning. Ta for seeing me.', 9 * 60)).toBe('Morning. Ta for seeing me.');
    expect(timelyGreeting('Morning. Ta for seeing me.', 13 * 60)).toBe('Afternoon. Ta for seeing me.');
    expect(timelyGreeting('Good morning. I trust THIS window is the right one.', 15 * 60)).toBe('Good afternoon. I trust THIS window is the right one.');
    expect(timelyGreeting('Morning! Big day.', 16 * 60)).toBe('Afternoon! Big day.');
    expect(timelyGreeting("Afternoon. I hope I'm in the right place.", 8 * 60 + 20)).toBe("Morning. I hope I'm in the right place.");
    expect(timelyGreeting('Hello. Our foreman gave me the morning off.', 16 * 60)).toBe('Hello. Our foreman gave me the morning off.');
  });

  it('a D-1 informant speaks of the deceased the right way round', () => {
    const g = Game.newGame(content, 'RELATION', defaultFamily());
    g.state.day = 3;
    const inverse: Record<string, string[]> = { Mother: ['son', 'daughter'], Father: ['son', 'daughter'], Son: ['mother', 'father'], Daughter: ['mother', 'father'], Wife: ['husband'], Husband: ['wife'] };
    let checked = 0;
    for (let k = 0; k < 40; k++) {
      const c = g.generator.generate(new Rng(`d1/${k}`), 3, 1, { form: 'D-1', outcome: 'APPROVE' });
      if (c.form !== 'D-1' || !c.petitioner) continue;
      const form = c.docs.find((d) => d.type === 'form_d1');
      const rel = form?.values.relation;
      if (!rel) continue;
      const said = /My (\w+), /.exec(c.petitioner.purpose)?.[1];
      if (!said) continue;
      expect(inverse[rel], `${rel} → "${c.petitioner.purpose}"`).toContain(said);
      checked++;
    }
    expect(checked).toBeGreaterThan(5);
  });

  it('a seal never covers a field (the booklet seal hid its address)', () => {
    for (const t of content.docTypes) {
      if (!t.seal) continue;
      const s = { x: t.seal.x - 12, y: t.seal.y - 12, w: 24, h: 24 };
      for (const f of t.fields) {
        const r = { x: f.x, y: f.y, w: f.w ?? 60, h: 11 };
        const overlap = s.x < r.x + r.w && r.x < s.x + s.w && s.y < r.y + r.h && r.y < s.y + s.h;
        expect(overlap, `${t.id}: seal over ${f.key}`).toBe(false);
      }
    }
  });

  it('the proof the rules need is always among the choices (the picker shows them all)', () => {
    // The desk picker used to cut the list at 24 rows; late in the game the right clause sat beyond it.
    for (const day of [10, 30]) {
      const g = Game.newGame(content, 'PICKALL', defaultFamily());
      g.debugJumpToDay(day, 'Desk');
      const s = g.startShift();
      for (let n = 0; n < 10; n++) {
        const c = s.next();
        if (!c) break;
        const sol = solveCase(s, c);
        if (sol.slip?.source) expect(pickSources(g, s).map((o) => o.value)).toContain(sol.slip.source);
        if (sol.slip) s.setSlip(sol.slip);
        s.act(sol.action);
      }
    }
  });

  it('nobody is their own relative, and a dead man never registers his own death', () => {
    // A shared template array made every child list itself (and its siblings, twice) as children.
    for (const seed of ['A', 'SWEEPE2E', 'RELATION', 'Q7']) {
      const g = Game.newGame(content, seed, defaultFamily());
      for (const c of g.population.citizens) {
        expect(c.childIds, `${seed} ${c.id}`).not.toContain(c.id);
        expect(c.parentIds, `${seed} ${c.id}`).not.toContain(c.id);
        expect(new Set(c.childIds).size, `${seed} ${c.id} duplicate children`).toBe(c.childIds.length);
      }
      g.state.day = 3;
      for (let k = 0; k < 20; k++) {
        const c = g.generator.generate(new Rng(`${seed}/d1/${k}`), 3, 1, { form: 'D-1' });
        if (c.form === 'D-1') expect(c.people.informant).not.toBe(c.people.deceased);
      }
    }
  });

  it('the face at the window is the applicant, not the dead man she applies for', () => {
    // Day 4: Moira Rook came for her drowned husband, and the window showed his face.
    const g = Game.newGame(content, 'FACES', defaultFamily());
    for (const day of [4, 8, 26, 29]) {
      g.debugJumpToDay(day, 'Desk');
      for (const c of g.planFor().cases) {
        const applicant = (c.people as Record<string, string | undefined>).applicant;
        if (applicant && c.petitioner && !c.petitioner.portraitKey) expect(c.petitioner.citizenId, c.id).toBe(applicant);
      }
    }
  });

  it("a drawn character's booklet shows the drawn face (Dorran Fisk's photo was a stranger's)", () => {
    const g = Game.newGame(content, 'FISKFACE', defaultFamily());
    let seen = 0;
    for (let day = 1; day <= 33; day++) {
      g.debugJumpToDay(day, 'Desk');
      for (const c of g.planFor().cases) {
        const key = c.petitioner?.portraitKey;
        if (!key) continue;
        for (const d of c.docs) {
          if (d.type !== 'id_booklet' || !d.photo || d.photoOf || d.roles?.subject !== c.petitioner!.citizenId) continue;
          expect(d.photoKey, `${c.id} ${d.id}`).toBe(key);
          seen++;
        }
      }
    }
    expect(seen).toBeGreaterThan(2);
  });

  it('an office in a district that does not exist may be corrected to "none" (Ada Merrin, OS 44)', () => {
    const g = Game.newGame(content, 'MERRIN', defaultFamily());
    g.debugJumpToDay(23, 'Desk');
    const c = g.planFor().cases.find((x) => x.id === 'd23.merrin')!;
    const issue = c.issues.find((i) => i.wrong === 'd23-card.office')!;
    expect(valueIsTrue(issue, null)).toBe(true);
    expect(valueIsTrue(issue, 'Provision Office, Mercy Street (OS 31)')).toBe(true);
    expect(valueIsTrue(issue, 'Provision Office No. 4, Bell Lane (OS 44)')).toBe(false);
  });

  it('no stranger carries a story name (a second Hester Vane came to the window on day 16)', () => {
    for (const seed of ['VANE', 'SWEEPE2E', 'A']) {
      const g = Game.newGame(content, seed, defaultFamily());
      const f = g.state.family;
      const reserved = new Set(content.citizens.map((c) => `${c.given} ${c.surname}`));
      for (const n of [f.protagonist, f.spouse, ...f.children.map((c) => c.given)]) reserved.add(`${n} ${f.surname}`);
      const strangers = g.population.citizens.filter((c) => /^c\d+$/.test(c.id));
      for (const c of strangers) expect(reserved.has(`${c.given} ${c.surname}`), `${seed} ${c.id} ${c.given} ${c.surname}`).toBe(false);
      // Everyone keeps their place in the town: ids and numbers are dealt as before.
      expect(strangers.length).toBeGreaterThan(500);
    }
  });

  it('the street does not say the same thing two mornings running (the lodger argument, days 22–26)', () => {
    const g = Game.newGame(content, 'STREET', defaultFamily());
    let prev = new Set<string>();
    const seen = new Map<string, number>();
    for (let day = 1; day <= 33; day++) {
      g.state.day = day;
      const lines = streetToday(g).lines;
      for (const l of lines) {
        expect(prev.has(l), `day ${day}: "${l.slice(0, 50)}" again`).toBe(false);
        seen.set(l, (seen.get(l) ?? 0) + 1);
      }
      prev = new Set(lines);
    }
    // The office's news is told once (Mr Fell and his stopwatch, days 29 and 30).
    const office = new Map<string, number>();
    for (let day = 1; day <= 35; day++) {
      g.state.day = day;
      for (const l of officeToday(g)) office.set(l, (office.get(l) ?? 0) + 1);
    }
    for (const [l, n] of office) expect(n, l.slice(0, 50)).toBe(1);
    // An arc's street scene is seen once.
    expect(seen.get('Two men arguing on the corner about whether a lodger counts as a household.') ?? 0).toBeLessThanOrEqual(1);
  });

  it('someone else in the photograph looks like someone else', () => {
    // Day 6: a "photo-other" booklet showed a grey bun much like the grey bun at the window.
    const g = Game.newGame(content, 'PHOTOS', defaultFamily());
    g.state.day = 6;
    let made = 0;
    for (let k = 0; k < 40; k++) {
      const c = g.generator.generate(new Rng(`photo/${k}`), 6, 1, { form: 'P-4', outcome: 'REJECT', error: 'photo-other' });
      if (c.intent.error !== 'photo-other' || !c.petitioner) continue;
      const b = c.docs.find((d) => d.type === 'id_booklet' && d.photoOf);
      if (!b?.photo) continue;
      expect(clearlyDifferent(b.photo, c.petitioner.portrait as never), c.id).toBe(true);
      made++;
    }
    expect(made).toBeGreaterThan(10);
  });

  it('asked about an innocent mismatch, the petitioner gives the innocent explanation', () => {
    // Day 9: "Wynn Pell" on the booklet, "Wynn Orrin" on the certificate — and the answer was a shrug.
    let asked = 0;
    for (let seed = 0; seed < 40 && asked < 3; seed++) {
      const g = Game.newGame(content, `HERRING${seed}`, defaultFamily());
      g.debugJumpToDay(9, 'Desk');
      const s = g.startShift();
      for (let n = 0; n < 12; n++) {
        const c = s.next();
        if (!c) break;
        // Round 7: the window's innocent mismatch is the redraw of 380 (old booklet Ostrel, new permit Hallow Junction).
        const book = c.docs.find((d) => d.type === 'id_booklet');
        const permit = c.docs[0];
        if (c.herrings?.includes('boundary-380') && permit && book && c.petitioner) {
          const t = s.thread({ kind: 'field', docId: book.id, field: 'district' }, { kind: 'field', docId: permit.id, field: c.form === 'RP' ? 'from' : 'district' });
          expect(t).not.toBeNull();
          const said = s.question(t!.id) ?? '';
          expect(content.petitionerLines.ask['herring-boundary-380'], said).toContain(said);
          asked++;
        }
        const sol = solveCase(s, c);
        if (sol.slip) s.setSlip(sol.slip);
        s.act(sol.action);
      }
    }
    expect(asked).toBeGreaterThan(0);
  });

  it('a story case leaves a card, even sent to the tray untouched (the Private Ledger was empty on day 10)', () => {
    const g = Game.newGame(content, 'CARDS', defaultFamily());
    for (let day = 1; day <= 10; day++) {
      g.debugJumpToDay(day, 'Desk');
      const s = g.startShift();
      for (let n = 0; n < 8; n++) {
        const c = s.next();
        if (!c) break;
        s.act('TRAY'); // no thread, no pen: the least a clerk can do
      }
    }
    const ids = g.state.notebook.map((n) => n.id);
    for (const id of ['case:d2.penhallow', 'case:d3.coyle', 'case:d4.rook']) expect(ids).toContain(id);
    const ents = new Set(g.state.notebook.flatMap((n) => n.entities));
    for (const e of ['person.penhallow', 'person.coyle', 'person.rook']) expect(ents.has(e), e).toBe(true);
    // An old save without them gets them back.
    g.state.notebook = [];
    g.state.history.push({ day: 3, processed: 1, correct: 1, wrong: 0, quota: 1, pay: 0, penalties: 0, standingDelta: 0, cases: [{ caseId: 'd3.coyle', stamp: 'REFER', correct: true, findings: [], tags: [] }], expenses: {} } as never);
    g.backfillCaseNotes();
    expect(g.state.notebook.map((n) => n.id)).toContain('case:d3.coyle');
  });

  it('nobody comes to the window twice in one day', () => {
    // Day 11: Rowan Leell at nine and Rowan Lell at noon, one man, two certificates that disagreed.
    for (const seed of ['TWICE1', 'TWICE2', 'SWEEPE2E']) {
      const g = Game.newGame(content, seed, defaultFamily());
      for (let day = 1; day <= 35; day++) {
        g.state.day = day;
        const plan = g.planFor();
        const seen = new Map<string, string>();
        for (const c of plan.cases) {
          if (c.authored) continue;
          for (const id of new Set([c.subjectId, ...Object.values(c.people ?? {})].filter((x): x is string => !!x))) {
            expect(seen.get(id), `${seed} day ${day}: ${id} in ${c.id} and ${seen.get(id)}`).toBeUndefined();
            seen.set(id, c.id);
          }
        }
      }
    }
  });

  it('the journal only remembers what he did (no lantern he never bought, no hand he never matched)', () => {
    // Day 20 said "I floated a lantern" with no lantern bought; day 19 "I know that hand" with no match made.
    const g = Game.newGame(content, 'JOURNAL', defaultFamily());
    g.state.day = 19;
    g.state.flags.seedReqArrived = true;
    expect(writeJournal(g)).not.toContain('I know that hand');
    g.state.day = 20;
    expect(writeJournal(g)).not.toContain('I floated a lantern');
    g.state.journal = [];
    g.state.flags.knowsSpouseHand = true;
    g.state.flags.floatedLantern = true;
    g.state.day = 19;
    expect(writeJournal(g)).toContain('I know that hand');
    g.state.day = 20;
    expect(writeJournal(g)).toContain('I floated a lantern');
  });

  it('a Q-9 petitioner asks for what the form asks for (no burial talk over "circumstances of death")', () => {
    const g = Game.newGame(content, 'QREQ', defaultFamily());
    g.state.day = 5;
    let checked = 0;
    for (let k = 0; k < 60; k++) {
      const c = g.generator.generate(new Rng(`q9req/${k}`), 5, 1, { form: 'Q-9' });
      const form = c.docs.find((d) => d.type === 'form_q9');
      if (c.form !== 'Q-9' || !form || !c.petitioner) continue;
      const burial = /buried|which ground/.test(c.petitioner.purpose);
      if (burial) expect(form.values.request, c.petitioner.purpose).toBe('Place of burial');
      checked++;
    }
    expect(checked).toBeGreaterThan(20);
  });

  it('the bereaved open quietly ("Ah. Finally." from a mother registering her daughter)', () => {
    const g = Game.newGame(content, 'SOMBER', defaultFamily());
    g.state.day = 6;
    const quiet = new Set([...(content.petitionerLines.greet.somber ?? []), ...(content.petitionerLines.greet.default ?? [])]);
    let n = 0;
    for (let k = 0; k < 60; k++) {
      const c = g.generator.generate(new Rng(`somber/${k}`), 6, 1, { form: k % 2 ? 'D-1' : 'Q-9' });
      if (!c.petitioner || (c.form !== 'D-1' && c.form !== 'Q-9')) continue;
      expect(quiet.has(c.petitioner.greet), c.petitioner.greet).toBe(true);
      n++;
    }
    expect(n).toBeGreaterThan(20);
  });

  it("Pim's blank H-2 carries its own revision: no guess once he has sent it", () => {
    const g = Game.newGame(content, 'BLANK', defaultFamily());
    expect(forgeryAvailable(g).blankH2).toBe(false);
    g.state.allies.push('pim');
    g.setFlag('heronStampFrom', 'pim');
    expect(forgeryAvailable(g).blankH2).toBe(true);
  });

  it('the family lives at 6 Bell Lane in the Register, as the family file says', () => {
    for (const seed of ['BELL1', 'BELL2', 'SWEEPE2E']) {
      const g = Game.newGame(content, seed, defaultFamily());
      const above = g.population.records.filter((r) => r.register === 'heron' && r.surname === g.state.family.maiden && r.address.includes('Bell Lane'));
      expect(above.length).toBeGreaterThan(1);
      for (const r of above) expect(r.address, seed).toBe('6 Bell Lane');
    }
  });

  it("a Q-9 says the inquirer's relation on the form and the lost one's aloud", () => {
    // The generated files wrote "Father" for a son asking after his father; the authored ones "Mother" for a mother.
    const g = Game.newGame(content, 'QNINE', defaultFamily());
    g.state.day = 5;
    const inverse: Record<string, string[]> = { Mother: ['son', 'daughter'], Father: ['son', 'daughter'], Son: ['mother', 'father'], Daughter: ['mother', 'father'], Wife: ['husband'], Husband: ['wife'] };
    let checked = 0;
    for (let k = 0; k < 40; k++) {
      const c = g.generator.generate(new Rng(`q9/${k}`), 5, 1, { form: 'Q-9' });
      const form = c.docs.find((d) => d.type === 'form_q9');
      const said = /My (\w+)\b/.exec(c.petitioner?.purpose ?? '')?.[1];
      if (c.form !== 'Q-9' || !form?.values.relation || !said) continue;
      expect(inverse[form.values.relation], `${form.values.relation} → "${c.petitioner?.purpose}"`).toContain(said);
      checked++;
    }
    expect(checked).toBeGreaterThan(3);
  });
});
