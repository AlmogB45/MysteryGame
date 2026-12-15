/**
 * Round 7 fairness check: a "deductive player" who plays every procedural permit case using only what
 * a player can see and the rules the Handbook states — no Ledger, no peeking at the answer:
 *
 *   1. a booklet whose Class is Q goes in the tray; so does one whose number the terminal shows CLOSED
 *      (the Closing Act's look-up, from the day its memo is in force: one query of the number on the papers);
 *   2. every entry the permit shares with the booklet is threaded to it (name, number, born; FROM or
 *      DISTRICT to the booklet's District);
 *   3. the permit's CONDITIONS are threaded to what they govern (the booklet's date of birth, the
 *      booklet's District, the card's UNTIL);
 *   4. the permit's heading to the specimen page (Round 17: is it the Hall's stock?); both expiries to the calendar; the photograph to the face; the permit's seal to the seals page
 *      (from the day it is in force); places to the map; Ledger numbers to the prefix table; dates of
 *      birth to every sanction in force; the "every permit with a booklet" page to the permit;
 *   5. if a thread disagrees (and isn't explained), CONTEST — choosing the permit's end wherever the
 *      permit and the booklet disagree (the booklet is the authority), else the paper's own end;
 *      otherwise SO RECORDED.
 *
 * Reports how often this player is right, and every case it gets wrong (an unfair or ambiguous case).
 *
 *   npx tsx tools/permit-player.ts [seeds=4]
 */
import { nodeContentFiles } from './node-content';
import { buildContent } from '../src/content/loader';
import { Game } from '../src/sim/game';
import { defaultFamily } from '../src/sim/state';
import { acceptedActions } from '../src/sim/cases/verdict';
import { scoreSlip, contestableEnd } from '../src/sim/cases/slip';
import { boundaryExplained, isPermitForm } from '../src/sim/cases/permits';
import { solveCase } from '../src/sim/cases/solve';
import { requestDoc, docType, districtName } from '../src/sim/cases/analyze';
import { reaches } from '../src/sim/rules/rules';
import { addDays, compareDates, formatOfficial, parseOfficial } from '../src/sim/calendar/calendar';
import type { XRef } from '../src/sim/cases/crossref';

const content = buildContent(nodeContentFiles());
const seeds = Number(process.argv[2] ?? 4);
const F = (docId: string, field: string): XRef => ({ kind: 'field', docId, field });
let n = 0,
  right = 0,
  exact = 0;
const wrong: string[] = [];
const byKind = new Map<string, [number, number]>();

for (let s = 0; s < seeds; s++) {
  for (let day = 1; day <= 35; day++) {
    const g = Game.newGame(content, `PLAYER${s}`, defaultFamily());
    g.debugJumpToDay(day, 'Desk');
    const shift = g.startShift();
    const rules = g.rules();
    // The day's planned cases only (the queue tops itself up until the bell).
    const planned = shift.queue.length;
    for (let i = 0; i < planned; i++) {
      const c = shift.next();
      if (!c) break;
      if (c.authored || !isPermitForm(c.form)) {
        const sol = solveCase(shift, c);
        if (sol.slip) shift.setSlip(sol.slip);
        shift.act(sol.action);
        continue;
      }
      n++;
      const kind = (c.intent.error ?? 'clean') + (c.herrings?.length ? `+${c.herrings.join(',')}` : '');
      const permit = requestDoc(c)!;
      const book = c.docs.find((d) => d.type === 'id_booklet');
      const t = docType(content, permit)!;
      let action: 'RECORD' | 'CONTEST' | 'TRAY' = 'RECORD';
      // Round 18 (D-093): the day's notices, by the district on the booklet and the kind of permit. ASK for a paper
      // demanded; the tray's go to the tray; a bearer to be looked up is looked up by name, and the record printed.
      const P = g.analysisContext().params;
      const from = content.districts.find((d) => d.name.toLowerCase() === (book?.values.district ?? '').toLowerCase())?.id;
      for (const d of P.demands) if (reaches(d, from, c.form)) shift.askForPaper();
      const trayIt = P.trays.some((d) => reaches(d, from, c.form));
      let extract: string | null = null;
      if (book && P.lookups.some((d) => reaches(d, from, c.form))) {
        const rec = shift.query({ name: book.values.name ?? '' }).records.find((r) => `${r.given} ${r.surname}` === book.values.name && formatOfficial(r.birth) === book.values.birth);
        if (rec) extract = shift.print(rec.key)?.id ?? null;
      }
      // Visits to the closed (Round 13): the host, by name, at the terminal; DECEASED and CLASS Q, and the only one
      // of that name, goes to the tray.
      const host = c.form === 'VP' && rules.some((r) => r.refer.includes('hostDead')) ? permit.values.host : undefined;
      const hostRecs = host ? shift.query({ name: host }).records.filter((r) => `${r.given} ${r.surname}` === host) : [];
      const hostClosed = hostRecs.length === 1 && hostRecs[0]!.status === 'dead' && !!hostRecs[0]!.qclass;
      if ((book?.values.class ?? '').toUpperCase() === 'Q' || hostClosed || trayIt) action = 'TRAY';
      else {
        const pairs: [XRef, XRef][] = [];
        if (book) {
          for (const k of ['name', 'ledgerNo', 'birth']) pairs.push([F(permit.id, k), F(book.id, k)]);
          if (permit.values.from && c.form === 'RP') pairs.push([F(permit.id, 'from'), F(book.id, 'district')]);
          if (c.form === 'PP') pairs.push([F(permit.id, 'district'), F(book.id, 'district')]);
          // The census drive (Round 9): HOUSEHOLD against the enumerator's return.
          const census = c.docs.find((d) => d.type === 'census_return');
          if (census) pairs.push([F(permit.id, 'household'), F(census.id, 'persons')]);
          pairs.push([F(book.id, 'expiry'), { kind: 'calendar' }], [F(book.id, '_photo'), { kind: 'face' }]);
          if (t.condition?.check === 'min-age') pairs.push([F(permit.id, '_cond'), F(book.id, 'birth')]);
          if (t.condition?.check === 'from-district' || t.condition?.check === 'own-district') pairs.push([F(permit.id, '_cond'), F(book.id, 'district')]);
          for (const r of rules.filter((r) => r.check === 'map')) pairs.push([{ kind: 'rule', ruleId: r.id }, F(book.id, 'district')]);
          for (const r of rules.filter((r) => r.bar)) pairs.push([{ kind: 'rule', ruleId: r.id }, F(book.id, 'birth')]);
        } else for (const r of rules.filter((r) => Object.keys(r.requires).includes(c.form))) pairs.push([{ kind: 'rule', ruleId: r.id }, F(permit.id, '_form')]);
        if (t.condition?.check === 'visit-length') pairs.push([F(permit.id, '_cond'), F(permit.id, 'expiry')]);
        // Round 17: the Dog Licence's breed against its condition (the Board's list).
        if (t.condition?.check === 'breed') pairs.push([F(permit.id, '_cond'), F(permit.id, 'breed')]);
        pairs.push([F(permit.id, 'expiry'), { kind: 'calendar' }]);
        for (const r of rules.filter((r) => r.check === 'map')) for (const k of ['to', 'visiting']) if (permit.values[k]) pairs.push([{ kind: 'rule', ruleId: r.id }, F(permit.id, k)]);
        for (const r of rules.filter((r) => r.check === 'prefix')) pairs.push([{ kind: 'rule', ruleId: r.id }, F(permit.id, 'ledgerNo')]);
        for (const r of rules.filter((r) => r.id === 'core.seals')) pairs.push([{ kind: 'rule', ruleId: r.id }, F(permit.id, '_seal')]);
        if (book) pairs.push([F(permit.id, '_seal'), F(book.id, '_seal')]);
        // Law 7 (Round 16): the seller looked up by name, then the deed's seller, witness and date tied to its page.
        const deed = c.docs.find((d) => d.type === 'deed');
        if (deed) {
          shift.query({ name: deed.values.seller ?? '' });
          for (const r of rules.filter((r) => r.check === 'deed')) for (const k of ['seller', 'witness', 'deedDate']) pairs.push([{ kind: 'rule', ruleId: r.id }, F(deed.id, k)]);
          if (book) pairs.push([F(deed.id, 'name'), F(book.id, 'name')]);
          // Round 17: the registration copies the deed's seller and property.
          for (const k of ['seller', 'propertyAddress']) pairs.push([F(permit.id, k), F(deed.id, k)]);
        }
        // Round 17: the permit laid beside its specimen (the heading tied to the page on the Hall's stock).
        for (const r of rules.filter((r) => r.check === 'forgery')) pairs.push([{ kind: 'rule', ruleId: r.id }, F(permit.id, '_form')]);
        // Round 17 (D-088): the loupe over the permit, then its heading to the microprint page; a drop of reagent on
        // each entry that matters, then each to the ink page.
        if (g.hasTool('loupe')) shift.light(permit.id, 'loupe');
        for (const r of rules.filter((r) => r.check === 'microprint')) pairs.push([{ kind: 'rule', ruleId: r.id }, F(permit.id, '_form')]);
        if (g.hasTool('reagent')) for (const k of ['name', 'expiry', 'birth']) if (permit.values[k] !== undefined) shift.drop(permit.id, k);
        for (const r of rules.filter((r) => r.check === 'ink')) for (const k of ['name', 'expiry', 'birth']) if (permit.values[k] !== undefined) pairs.push([{ kind: 'rule', ruleId: r.id }, F(permit.id, k)]);
        // Round 14: every permit under the lamp and the violet bulb, then tied to the pages about what they show;
        // its VALID UNTIL to the page on outlasting the booklet; where it goes to any notice that closes a district.
        if (g.hasTool('magnifier')) shift.light(permit.id, 'lamp');
        if (g.hasTool('uv')) shift.light(permit.id, 'uv');
        for (const r of rules.filter((r) => r.check === 'altered')) for (const k of Object.keys(permit.values)) pairs.push([{ kind: 'rule', ruleId: r.id }, F(permit.id, k)]);
        for (const r of rules.filter((r) => r.check === 'void')) pairs.push([{ kind: 'rule', ruleId: r.id }, F(permit.id, '_form')]);
        for (const r of rules.filter((r) => r.check === 'outlast')) pairs.push([{ kind: 'rule', ruleId: r.id }, F(permit.id, 'expiry')]);
        for (const r of rules.filter((r) => r.check === 'closed')) for (const k of ['to', 'visiting']) if (permit.values[k]) pairs.push([{ kind: 'rule', ruleId: r.id }, F(permit.id, k)]);
        // Round 18: the notice tied to the permit (is the paper it demands here?); the paper read against the booklet
        // and the calendar; the booklet's and the permit's numbers against the Ledger's printed record.
        for (const r of rules.filter((r) => r.demand)) pairs.push([{ kind: 'rule', ruleId: r.id }, F(permit.id, '_form')]);
        for (const d of shift.deskDocs().filter((d) => P.demands.some((m) => m.paper === d.type))) {
          if (book) pairs.push([F(d.id, 'name'), F(book.id, 'name')]);
          pairs.push([F(d.id, 'expiry'), { kind: 'calendar' }]);
        }
        if (extract) for (const d of [book, permit]) if (d) pairs.push([F(d.id, 'ledgerNo'), F(extract, 'ledgerNo')]);
        for (const [a, b] of pairs) shift.thread(a, b);
        // The Handbook's Exceptions, as a reader of it knows them: the redraw of 380 (an old booklet says
        // Ostrel for Sallow Street and the Towpath) and the flood grace (a Saltmere booklet a little out of date).
        const grace = g.analysisContext().params.grace;
        const innocent = (o: { slip: { field: string }; other: string }): boolean => {
          const ends = [o.slip.field, o.other];
          // (Only Ostrel against Hallow Junction: the redraw moved those streets between those two districts, B-149.)
          const val = (e: string) => c.docs.find((d) => e.startsWith(`${d.id}.`))?.values[e.slice(e.indexOf('.') + 1)] ?? '';
          if (book && ends.includes(`${book.id}.district`) && ends.some((e) => e === `${permit.id}.from` || e === `${permit.id}.district`) && boundaryExplained(val(ends[0]!), val(ends[1]!), book.values.address ?? '')) return true;
          if (book && ends.includes(`${book.id}.expiry`)) {
            const gr = grace.find((x) => districtName(x.district).toLowerCase() === (book.values.district ?? '').toLowerCase());
            const exp = parseOfficial(book.values.expiry ?? '');
            if (gr && exp && compareDates(addDays(exp, gr.days), g.analysisContext().today) >= 0) return true;
          }
          return false;
        };
        const opts = shift.contestOptions().filter((o) => !innocent(o));
        if (opts.length) {
          action = 'CONTEST';
          // A fault of the booklet's own, shown without the permit (the calendar, the face, the map), first;
          // then, where the two papers disagree, the permit's end (the booklet is the authority).
          // (A paper a notice demands is the one at fault when it and the booklet disagree: the booklet is the authority.)
          const papers = shift.deskDocs().filter((d) => P.demands.some((m) => m.paper === d.type)).map((d) => d.id);
          const paper = opts.find((o) => papers.some((id) => o.slip.field.startsWith(`${id}.`)));
          const own = paper ?? opts.find((o) => book && o.slip.field.startsWith(book.id) && !o.other.startsWith(permit.id) && !papers.some((id) => o.other.startsWith(`${id}.`)));
          const pick = own ?? opts.find((o) => o.slip.field.startsWith(permit.id) && o.other.startsWith(book?.id ?? '#')) ?? opts.find((o) => o.slip.field.startsWith(permit.id)) ?? opts.find((o) => contestableEnd(o.slip.field)) ?? opts[0]!;
          shift.setSlip(pick.slip);
        }
      }
      const slip = shift.currentSlip();
      const score = action === 'CONTEST' ? scoreSlip(c, slip, shift.deskDocs(), shift.currentThreads()).result : null;
      const res = shift.act(action);
      const ok = !!res?.verdict.correct;
      const k = byKind.get(kind) ?? [0, 0];
      byKind.set(kind, [k[0] + 1, k[1] + (ok ? 1 : 0)]);
      if (ok) right++;
      if (ok && (action !== 'CONTEST' || score === 'full')) exact++;
      else wrong.push(`seed ${s} day ${day} ${c.form} ${kind}: played ${action}${score ? ` (${score})` : ''}, wanted ${acceptedActions(c).join('/')} — ${c.issues[0]?.text ?? 'no fault'}`);
    }
  }
}
console.log(`permit cases: ${n}; right action ${right} (${((100 * right) / n).toFixed(1)}%); right and EXACT ${exact} (${((100 * exact) / n).toFixed(1)}%)`);
for (const [k, [a, b]] of [...byKind].sort((x, y) => y[1][0] - x[1][0])) console.log(`  ${k.padEnd(34)} ${b}/${a}`);
for (const w of wrong.slice(0, 40)) console.log('  ✗', w);
