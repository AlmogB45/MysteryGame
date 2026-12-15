/**
 * One working shift at the desk: the queue, the clock, threads, correction slips, terminal queries,
 * the two stamps and Oske's tray, calls. Not serialized (saves happen at day boundaries); the Game
 * applies its outcome to the state. See docs/DESK_REDESIGN.md.
 */
import { formatOfficial } from '../calendar/calendar';
import { TUNING } from '../tuning';
import type { XRef } from '../cases/crossref';
import { ledgerExtract } from '../cases/docs';
import type { Case, CaseEffects, Doc, Stamp, Verdict } from '../cases/types';
import type { LedgerQuery, QueryResult } from '../ledger/ledger';
import { clearanceAtLeast } from '../ledger/ledger';
import { recentlyServed, type DayPlan } from '../story/director';
import type { CaseRecord, DayReport } from '../state';
import type { Game } from '../game';
import { evalCondition } from '../conditions';
import { Rng } from '../rng/rng';
import { acceptedActions, legacyRuling, type Action } from '../cases/verdict';
import { contestableEnd, scoreSlip, type ContestOption, type CorrectionSlip, type SlipScore } from '../cases/slip';
import { pullThread, refFromKey, type Thread } from '../cases/thread';
import { refValue } from '../cases/crossref';
import { governedKey, isPermitForm } from '../cases/permits';
import { reaches } from '../rules/rules';
import { outcomeOf, reactionFor, type Tone } from '../story/reactions';
import { incidentFor, linesFor, type Incident, type IncidentKind } from '../story/incidents';

export interface ActResult {
  verdict: Verdict;
  /** The slip's score (contests). */
  score: SlipScore | null;
  /** A contest without a slip comes straight back. */
  bounced: boolean;
  /** Oske's tray on a case that wasn't his: safe, but noted. */
  passedTheBuck: boolean;
  response: string;
  /** The tone it is said in (Round 13): funny, angry, sad or neutral. */
  responseTone?: Tone;
  /** Round 17: they do something about it (the gun, ink at the glass, a faint…); the desk plays it, the game resolves it. */
  incident?: Incident;
  calls: string[];
  /** Coins left on the counter. */
  tip: number;
  /** A clean run just reached a multiple of streakEvery. */
  streakBonus: number;
  streak: number;
  /** A line for the clerk when something he did was noticed upstairs. */
  noted?: string;
  /** Oske was watching from his door (the watched morning): how it looked to him. */
  watched?: 'right' | 'wrong';
  /** Mr Fell's stopwatch: this case's minutes against its par. */
  fell?: FellEntry;
}

/** One line of Mr Fell's book. */
export interface FellEntry {
  caseId: string;
  minutes: number;
  par: number;
  tick: boolean;
}

export type DayMechanic = 'power-cut' | 'watched' | 'census' | 'stopwatch' | 'pocket';

export class Shift {
  clock = TUNING.shift.startMinute;
  index = -1;
  queue: Case[];
  verdicts: Verdict[] = [];
  /** Threads pulled on the desk, per case. */
  threads = new Map<string, Thread[]>();
  /** The correction slip clipped to the current case's request form. */
  slips = new Map<string, CorrectionSlip>();
  /** Reference documents printed/received during the shift, per case ('' = whole shift). */
  references = new Map<string, Doc[]>();
  warnings = 0;
  /** When the current case came to the window (Mr Fell times from the bell). */
  caseStarted = TUNING.shift.startMinute;
  /** Mr Fell's book for the day. */
  fellBook: FellEntry[] = [];

  /** The day's own way of working (Round 9, docs/ROUND9.md §2). */
  mechanic(m: DayMechanic): boolean {
    return !!this.plan.script?.mechanics.includes(m);
  }

  /** The power cut: the lights (and the terminal) are out until the generator at noon. */
  dark(): boolean {
    return this.mechanic('power-cut') && this.clock < TUNING.round9.noon;
  }

  /** Oske at his door, the morning after the warning, until noon. */
  watched(): boolean {
    return this.mechanic('watched') && this.clock < TUNING.round9.noon;
  }

  /** Mr Fell at the hatch (the pocket day): open a few minutes in every half hour, the latch heard first. */
  fellAtHatch(at = this.clock): 'open' | 'soon' | 'shut' {
    if (!this.mechanic('pocket')) return 'shut';
    const t = (at - TUNING.shift.startMinute) % TUNING.round9.hatchEvery;
    const open = TUNING.round9.hatchEvery - TUNING.round9.hatchOpen;
    return t >= open ? 'open' : t >= open - 2 ? 'soon' : 'shut';
  }

  /** The par Mr Fell allows a case: more papers, more minutes. */
  par(c: Case): number {
    return TUNING.round9.parBase + TUNING.round9.parPerPaper * Math.max(0, c.docs.filter((d) => !d.reference).length - 2) + (c.authored ? TUNING.round9.parStory : 0);
  }

  /** Pocket a paper (the pocket day): into his coat while the hatch is shut, or caught at it. */
  pocket(docId: string): 'pocketed' | 'caught' | null {
    const list = this.references.get('') ?? [];
    const d = list.find((x) => x.id === docId && x.pocket);
    if (!d) return null;
    this.references.set('', list.filter((x) => x !== d));
    if (this.fellAtHatch() === 'open') {
      this.game.adjust('scrutiny', TUNING.round9.pocketCaught, 'seen pocketing office paper');
      this.game.setFlag('pocketCaught', true);
      return 'caught';
    }
    this.game.setFlag(`pocketed:${d.pocket}`, true);
    return 'pocketed';
  }

  /** Wrong verdicts that cost only a warning today (one more while the permits are new). */
  get freeWarnings(): number {
    return TUNING.shift.freeWarningsPerDay + (this.plan.day <= TUNING.shift.learningDays ? 1 : 0);
  }
  standingDelta = 0;
  /** Correct verdicts in a row. */
  streak = 0;
  bestStreak = 0;
  tips = 0;
  bribes = 0;
  streakBonus = 0;
  bounces = 0;
  /** Round 17: how many times today someone did more than talk (incidents are capped per shift). */
  incidents = 0;
  /** Tests and developer mode: the next refusal ends in this (src/scenes/Dev.ts, e2e). */
  forcedIncident: IncidentKind | null = null;
  /** Threads already put to the petitioner. */
  private questioned = new Set<string>();
  /** Cases whose bribe was pocketed. */
  readonly pocketed = new Set<string>();
  private extraCount = 0;
  private dueCalls: string[] = [];
  private dueHatch: string[] = [];
  private firedCalls = new Set<string>();
  ended = false;

  constructor(
    private game: Game,
    readonly plan: DayPlan,
  ) {
    this.queue = [...plan.cases];
    this.clock = plan.shiftStart;
  }

  /** The content the shift runs under (for the solver and tests). */
  get content(): Game['content'] {
    return this.game.content;
  }

  /** The rules in force today. */
  rulesInForce(): ReturnType<Game['rules']> {
    return this.game.rules();
  }

  get current(): Case | null {
    return this.queue[this.index] ?? null;
  }

  get processed(): number {
    return this.verdicts.length;
  }

  get correctCount(): number {
    return this.verdicts.filter((v) => v.correct).length;
  }

  get endMinute(): number {
    return this.plan.shiftEnd ?? TUNING.shift.endMinute;
  }

  get over(): boolean {
    return this.ended || this.clock >= this.endMinute;
  }

  /** Advance the clock (scene calls this from real time; actions call it with their costs). */
  tick(minutes: number): void {
    this.clock = Math.min(this.endMinute, this.clock + minutes);
    for (const call of this.plan.script?.calls ?? []) {
      if (call.at !== undefined && this.clock >= call.at) this.queueCall(call.id, call.dialogue, call.if, call.via);
    }
  }

  private queueCall(id: string, dialogue: string, cond?: string, via: 'phone' | 'hatch' = 'phone'): void {
    if (this.firedCalls.has(id)) return;
    if (!evalCondition(cond, this.game.conditionEnv())) return;
    this.firedCalls.add(id);
    (via === 'hatch' ? this.dueHatch : this.dueCalls).push(dialogue);
  }

  /** Conversations through the hatch waiting for a quiet moment. */
  takeHatch(): string[] {
    const out = this.dueHatch;
    this.dueHatch = [];
    return out;
  }

  /** Calls waiting to ring. Taking them clears the queue. */
  takeCalls(): string[] {
    const out = this.dueCalls;
    this.dueCalls = [];
    return out;
  }

  hasCalls(): boolean {
    return this.dueCalls.length > 0;
  }

  /** Bring the next petitioner/case to the desk. */
  next(): Case | null {
    if (this.over) return null;
    if (this.current && !this.verdicts.some((v) => v.caseId === this.current?.id)) return this.current;
    this.index++;
    if (this.index >= this.queue.length) {
      // Keep the hall busy until the bell.
      const avoid = new Set([...recentlyServed(this.game.state, this.plan.day), ...this.queue.flatMap((q) => [q.subjectId, ...Object.values(q.people ?? {})]).filter((x): x is string => !!x)]);
      this.queue.push(this.game.director.extraCase(this.plan.day, this.game.state.seed, this.game.act, this.extraCount++, avoid));
    }
    const c = this.current;
    if (c) {
      this.caseStarted = this.clock;
      // (The day's plan is cached: a replayed day's bearer has the paper back in their pocket.)
      if (c.demand) {
        c.demand.asked = false;
        for (const d of c.docs) if (d.type === c.demand.paper) d.held = true;
      }
      this.game.learn(c.learn ?? []);
      this.game.bus.emit('case.opened', { caseId: c.id });
    }
    return c;
  }

  /** Documents on the desk for the current case (its papers + reference slips + the day's papers). */
  deskDocs(): Doc[] {
    const c = this.current;
    if (!c) return [...(this.references.get('') ?? [])];
    // (A paper still in the bearer's pocket is not on the desk until it is asked for: Round 18.)
    return [...c.docs.filter((d) => !d.held), ...(this.references.get(c.id) ?? []), ...(this.references.get('') ?? [])];
  }

  // ------------------------------------------------------------------ Round 18: the day's notices (D-093)

  /** What a notice asked and the clerk didn't do, case by case (for the evening's report). */
  noticeMisses: string[] = [];
  /** Cases whose bearer was looked up at the terminal (by name or number) this shift. */
  private lookedUp = new Set<string>();

  /** The paper today's notice demands of the bearer at the window, not yet asked for (null: nothing to ask). */
  demandWaiting(): { paper: string; title: string } | null {
    const d = this.current?.demand;
    if (!d || d.asked) return null;
    return { paper: d.paper, title: this.game.content.docTypeById.get(d.paper)?.title ?? 'paper' };
  }

  /**
   * ASK for the paper the notice demands. They hand it over (it comes out of their pocket onto the desk) or say they
   * have none. Returns what they say, and the paper (null if they have none, or nothing was demanded).
   */
  askForPaper(): { line: string; doc: Doc | null } | null {
    const c = this.current;
    const d = c?.demand;
    if (!c || !d || d.asked) return null;
    d.asked = true;
    this.tick(1);
    const rule = this.game.content.ruleById.get(d.ruleId);
    const rng = new Rng(`${this.game.state.seed}:${c.id}:demand`);
    const lines = (d.has ? rule?.demand?.has : rule?.demand?.none) ?? [];
    const line = lines.length ? this.game.text(rng.pick(lines)) : '';
    const doc = c.docs.find((x) => x.held && x.type === d.paper) ?? null;
    if (doc) doc.held = false;
    return { line, doc };
  }

  /** What a notice of the day says was skipped on this case (asked for nothing; looked nobody up), or null. */
  noticeSkipped(c: Case): string | null {
    if (c.demand && !c.demand.asked) return `${this.game.content.ruleById.get(c.demand.ruleId)?.title ?? 'The notice'}: recorded without asking for the ${this.game.content.docTypeById.get(c.demand.paper)?.title ?? 'paper'}.`;
    const look = this.game.analysisContext().params.lookups;
    if (look.length && !this.lookedUp.has(c.id) && isPermitForm(c.form) && !c.authored) {
      const id = c.subjectId ? this.game.population.byId.get(c.subjectId)?.district : undefined;
      const l = look.find((x) => reaches(x, id, c.form));
      if (l) return `${this.game.content.ruleById.get(l.ruleId)?.title ?? 'The notice'}: recorded without looking the bearer up.`;
    }
    return null;
  }

  // ------------------------------------------------------------------ the thread

  /** A story beat a thread just earned (her hand on a paper): the desk plays it. */
  pendingBeat: string | null = null;

  /** Pull a thread between two things on the desk. It says match, mismatch or can't compare. */
  thread(a: XRef, b: XRef): Thread | null {
    const c = this.current;
    if (!c) return null;
    const t = pullThread(this.game.content, c, this.deskDocs(), a, b, this.plan.date);
    const list = this.threads.get(c.id) ?? [];
    // One thread per pair: pulling it again replaces it.
    const same = list.findIndex((x) => (x.a === t.a && x.b === t.b) || (x.a === t.b && x.b === t.a));
    if (same >= 0) list.splice(same, 1);
    list.push(t);
    this.threads.set(c.id, list);
    this.tick(TUNING.shift.threadMinutes);
    // Anything threaded is copied into the notebook.
    for (const end of [t.a, t.b]) {
      const d = this.deskDocs().find((x) => x.id === end.split('.')[0]);
      if (d?.entities?.length) this.game.noteDoc(d);
    }
    // A signature against a known hand: the same hand may be a story.
    if (t.result === 'match') {
      const sig = [a, b].find((r) => r.kind === 'field' && r.field === '_sig');
      const hand = [a, b].find((r) => r.kind === 'hand');
      const d = sig?.kind === 'field' ? this.deskDocs().find((x) => x.id === sig.docId) : undefined;
      if (d && hand?.kind === 'hand') this.pendingBeat = this.game.handsMatched(d, hand.handId) ?? this.pendingBeat;
    }
    this.game.bus.emit('thread.pulled', { caseId: c.id, threadId: t.id, result: t.result });
    return t;
  }

  /**
   * The clerk held a paper on the desk under the lamp or the UV bulb (Round 14): the Handbook's pages about
   * what those lights show (void if altered, VOID in violet ink) can now be tied to it.
   */
  light(docId: string, mode: 'lamp' | 'uv' | 'loupe'): void {
    const d = this.deskDocs().find((x) => x.id === docId);
    if (!d) return;
    const lit = (d.lit ??= []);
    if (!lit.includes(mode)) {
      lit.push(mode);
      if (mode === 'lamp' && d.overwritten && Object.keys(d.overwritten).length) this.game.bus.emit('doc.revealed', { docId, what: 'overwritten' });
      if (mode === 'uv' && d.voided) this.game.bus.emit('doc.revealed', { docId, what: 'void' });
    }
  }

  /**
   * Round 17 (D-088): a drop of Stores' reagent on an entry. The Hall's ink goes blue-black; a forger's (the entry
   * washed out and written again) bleeds brown. Returns which, and marks the entry tested (the ink page answers then).
   */
  drop(docId: string, field: string): 'hall' | 'bleeds' | null {
    const d = this.deskDocs().find((x) => x.id === docId);
    if (!d || field.startsWith('_') || d.values[field] === undefined) return null;
    const t = (d.tested ??= []);
    if (!t.includes(field)) {
      t.push(field);
      this.tick(1);
    }
    return d.forgery?.kind === 'ink' && d.forgery.field === field ? 'bleeds' : 'hall';
  }

  currentThreads(): Thread[] {
    const c = this.current;
    return c ? (this.threads.get(c.id) ?? []) : [];
  }

  /** Take one thread off the desk (one that could compare nothing). */
  dropThread(id: string): void {
    const c = this.current;
    const list = c ? this.threads.get(c.id) : undefined;
    const i = list?.findIndex((t) => t.id === id) ?? -1;
    if (list && i >= 0) list.splice(i, 1);
  }

  clearThreads(): void {
    const c = this.current;
    if (c) this.threads.set(c.id, []);
  }

  // ------------------------------------------------------------------ the slip

  /** Clip (or unclip, with null) a correction slip to the current request. */
  setSlip(slip: CorrectionSlip | null): void {
    const c = this.current;
    if (!c) return;
    if (slip) this.slips.set(c.id, slip);
    else this.slips.delete(c.id);
  }

  currentSlip(): CorrectionSlip | null {
    const c = this.current;
    return c ? (this.slips.get(c.id) ?? null) : null;
  }

  /**
   * What the clerk could contest, from his own threads: either end of each mismatch he pulled (newest
   * first). Choosing one fills the whole slip — that end is wrong; the other end is the truth and, through
   * the thread, the proof. Which end is wrong is the whole question.
   */
  contestOptions(): ContestOption[] {
    const c = this.current;
    if (!c) return [];
    const desk = this.deskDocs();
    const out: ContestOption[] = [];
    for (const t of [...this.currentThreads()].reverse()) {
      if (t.result !== 'mismatch' || t.explained) continue;
      const pairs: [string, string][] = [
        [t.a, t.b],
        [t.b, t.a],
      ];
      // A thread from a permit's printed condition: the entry it governs (FROM, DISTRICT, UNTIL) is a
      // candidate too, with the other end as its truth (the booklet's District).
      const cond = [t.a, t.b].find((e) => e.endsWith('._cond'));
      if (cond) {
        const docId = cond.split('.')[0] as string;
        const doc = desk.find((d) => d.id === docId);
        const check = doc ? this.game.content.docTypeById.get(doc.type)?.condition?.check : undefined;
        const key = check ? governedKey(check) : null;
        const other = cond === t.a ? t.b : t.a;
        if (key && `${docId}.${key}` !== other) pairs.unshift([`${docId}.${key}`, other]);
      }
      for (const [end, other] of pairs) {
        if (!contestableEnd(end)) continue;
        const value = other.endsWith('._cond') ? null : refValue(this.game.content, c, desk, refFromKey(other), this.plan.date, refFromKey(end));
        out.push({ threadId: t.id, other, slip: { field: end, value, source: `thread:${t.id}` } });
      }
    }
    return out;
  }

  // ------------------------------------------------------------------ questioning

  /** Mismatches on the current case not yet put to the petitioner. */
  unasked(): Thread[] {
    const c = this.current;
    if (!c?.petitioner) return [];
    return this.currentThreads().filter((t) => t.result === 'mismatch' && !this.questioned.has(t.id));
  }

  /** Put a mismatch to the petitioner. Returns their answer. */
  question(threadId: string): string | null {
    const c = this.current;
    const t = this.currentThreads().find((x) => x.id === threadId);
    if (!c?.petitioner || !t || this.questioned.has(t.id)) return null;
    this.questioned.add(t.id);
    this.tick(TUNING.shift.questionMinutes);
    // The answer depends on what really is the matter with the papers there.
    // An innocent mismatch has an innocent explanation, and asking is how a clerk hears it: a married
    // name, Fennick's year-only births, the 380 boundary, an old P-4, the flood grace, quarter day.
    const herringFor = (ref: string): string | undefined => {
      const f = ref.split('.').pop() ?? '';
      const where: [string, RegExp][] = [
        ['married-name', /^name[AB]?$/],
        ['fennick-year', /^birth/],
        ['boundary-380', /^(district|address|from)$/],
        ['old-p4', /^_rev$/],
        ['flood-grace', /^expiry$/],
        ['ration-quarter-day', /^(deathDate|lostDate)$/],
      ];
      return where.find(([h, re]) => c.herrings?.includes(h) && re.test(f))?.[0];
    };
    const issue = c.issues.find((i) => [i.wrong, ...(i.alsoWrong ?? []), ...i.refs].some((r) => r === t.a || r === t.b))?.kind;
    const herring = herringFor(t.a) ?? herringFor(t.b);
    const kind = issue ?? (herring ? `herring-${herring}` : c.herrings?.length ? 'herring' : 'default');
    const rng = new Rng(`${this.game.state.seed}:${c.id}:${t.id}`);
    // Asked about the fault itself, a generated bearer says why it is so, in their own words (Round 9):
    // a tired clerk, a hungry family, the Coalgate market. A vignette keeps its own voice.
    const why = issue && !c.vignette && c.intent.error ? this.game.content.petitionerLines.motive[c.intent.error] : undefined;
    if (why?.length && !c.authored) return this.game.text(rng.pick(why));
    return this.game.generator.answer(rng, c.petitioner, kind);
  }

  /** Take the crowns folded into the papers. The verdict is still yours to make. */
  pocketBribe(): number {
    const c = this.current;
    const n = c?.petitioner?.bribe ?? 0;
    // Not with the Deputy Registrar standing at his door.
    if (!c || !n || this.pocketed.has(c.id) || this.watched()) return 0;
    this.pocketed.add(c.id);
    this.bribes += n;
    this.game.adjust('money', n, 'bribe');
    this.game.adjust('scrutiny', TUNING.scrutiny.bribe, 'bribe');
    return n;
  }

  // ------------------------------------------------------------------ the terminal

  query(q: LedgerQuery): QueryResult {
    const res = this.game.ledger.query(q);
    if (this.current) this.lookedUp.add(this.current.id);
    // A deed's seller, looked up by name (Round 16): the deed's page can now be tied to it.
    if (q.name) {
      const norm = (v: string) => v.replace(/\s+/g, '').toUpperCase();
      for (const d of this.current?.docs ?? []) if (d.type === 'deed' && norm(d.values.seller ?? '') === norm(q.name) && !d.checked?.includes('seller')) (d.checked ??= []).push('seller');
    }
    const restricted = res.restricted;
    const qclass = res.qclass;
    this.tick(restricted ? TUNING.shift.restrictedQueryMinutes : TUNING.shift.queryMinutes);
    this.game.state.queryLog.push({
      day: this.plan.day,
      minute: this.clock,
      query: [q.name, q.ledgerNo, q.district].filter(Boolean).join(' / '),
      restricted,
      qclass,
    });
    if (restricted) this.game.adjust('scrutiny', TUNING.scrutiny.restrictedQuery, 'restricted query');
    // The Closing Act's check — the bearer's own number, from the papers in front of him — is allowed,
    // whatever it turns up (Oske's memo of day 9 is about looking into the closed, not about this).
    if (qclass && this.game.state.flags.qQueriesForbidden && !this.closingCheck(q)) this.game.adjust('scrutiny', TUNING.scrutiny.qclassQuery * (this.watched() ? 2 : 1), this.watched() ? 'Q-class query, with Oske watching' : 'Q-class query');
    return res;
  }

  /**
   * Is this query the Closing Act's check: a Ledger number, and only that, printed on the current case's
   * papers? Or (Round 13) a Visitation Permit's host, by name, while the rule on visits to the closed stands?
   * (The spaces are taken out: the pattern used to be /s+/, which took out the letter s instead.)
   */
  closingCheck(q: LedgerQuery): boolean {
    const norm = (v: string) => v.replace(/\s+/g, '').toUpperCase();
    const docs = this.current?.docs ?? [];
    if (q.name && !q.ledgerNo) {
      // A deed's seller is the counter's own look-up too (Round 16).
      if (docs.some((d) => d.type === 'deed' && norm(d.values.seller ?? '') === norm(q.name ?? ''))) return true;
      const host = docs.find((d) => d.values.host)?.values.host;
      return !!host && norm(host) === norm(q.name) && this.game.rules().some((r) => r.refer.includes('hostDead'));
    }
    const no = q.ledgerNo ? norm(q.ledgerNo) : '';
    if (!no || q.name) return false;
    return docs.some((d) => Object.values(d.values).some((v) => typeof v === 'string' && norm(v) === no));
  }

  /** Print a Ledger extract for a record onto the desk. */
  print(recordKey: string): Doc | null {
    const rec = this.game.ledger.record(recordKey);
    if (!rec) return null;
    const have = this.game.state.archive.officialClearance;
    const doc = ledgerExtract(rec, (field) => {
      if (clearanceAtLeast(have, rec.clearance)) return false;
      return ['address', 'status', 'died', 'class'].includes(field);
    });
    this.tick(2);
    const key = this.current?.id ?? '';
    const list = this.references.get(key) ?? [];
    list.push(doc);
    this.references.set(key, list);
    return doc;
  }

  /** Put a document received mid-shift (tube, hand delivery) on the desk. */
  receive(doc: Doc, forWholeShift = true): void {
    const key = forWholeShift ? '' : (this.current?.id ?? '');
    const list = this.references.get(key) ?? [];
    list.push({ ...doc, reference: true });
    this.references.set(key, list);
  }

  // ------------------------------------------------------------------ the verdict

  /**
   * SO RECORDED, CONTESTED (with the slip clipped to the form), Oske's tray, or the Heron Seal.
   * A contest without a slip bounces: Standing −1 and the case stays open (returns a result with
   * `bounced` and no verdict recorded).
   */
  act(action: Action): ActResult | null {
    const c = this.current;
    if (!c || this.verdicts.some((v) => v.caseId === c.id)) return null;
    const slip = action === 'CONTEST' ? (this.slips.get(c.id) ?? null) : null;
    if (action === 'CONTEST' && !slip) {
      this.bounces++;
      this.game.adjust('standing', TUNING.verdict.bounce, 'contest without a slip');
      this.standingDelta += TUNING.verdict.bounce;
      const v: Verdict = { caseId: c.id, action, slip: null, slipResult: 'none', stamp: 'REJECT', correct: false, cited: 0, expected: c.expected, tag: null };
      return { verdict: v, score: null, bounced: true, passedTheBuck: false, response: '', calls: [], tip: 0, streakBonus: 0, streak: this.streak };
    }
    const accepted = acceptedActions(c);
    const ruling: Stamp = legacyRuling(action, c);
    let correct = accepted.includes(action);
    // Round 18 (D-093): recorded without doing what a notice of the day asks (ASK for the paper; look them up) is a
    // mistake, whatever the papers would have shown.
    const skipped = action === 'RECORD' ? this.noticeSkipped(c) : null;
    if (skipped) {
      correct = false;
      this.noticeMisses.push(skipped);
    }
    let score: SlipScore | null = null;
    let passedTheBuck = false;
    let gain = 0;
    if (action === 'TRAY') {
      this.tick(TUNING.verdict.trayMinutes);
      if (!correct) {
        // Always safe: no citation. But the Deputy Registrar notices who sends him their work.
        passedTheBuck = true;
        correct = true;
        gain = TUNING.verdict.trayUnneeded;
      } else gain = TUNING.standing.correct;
    } else if (action === 'CONTEST' && correct) {
      score = scoreSlip(c, slip, this.deskDocs(), this.currentThreads());
      gain = score.result === 'full' ? TUNING.verdict.full : score.result === 'partial' ? TUNING.verdict.partial : TUNING.verdict.wrongReason;
    } else if (correct) gain = TUNING.standing.correct;

    const cited = score?.result === 'full' ? 2 : score?.result === 'partial' ? 1 : 0;
    const tag = c.tags[ruling] ?? null;
    const verdict: Verdict = { caseId: c.id, action, slip, slipResult: score?.result ?? null, stamp: ruling, correct, cited, expected: c.expected, tag };
    this.verdicts.push(verdict);

    let tip = 0;
    let streakBonus = 0;
    if (correct) {
      if (gain) this.game.adjust('standing', gain, passedTheBuck ? "passed to Oske's tray" : 'correct verdict');
      this.standingDelta += gain;
      if (!passedTheBuck && score?.result !== 'wrong-reason') {
        this.streak++;
        this.bestStreak = Math.max(this.bestStreak, this.streak);
        if (this.streak % TUNING.rewards.streakEvery === 0) {
          streakBonus = TUNING.rewards.streakBonus;
          this.streakBonus += streakBonus;
          this.game.adjust('money', streakBonus, 'clean run');
        }
      }
      // A coin on the counter from someone who got what they came for.
      if (c.petitioner?.tip && (ruling === 'APPROVE' || ruling === 'AMEND') && !passedTheBuck) {
        tip = c.petitioner.tip;
        this.tips += tip;
        this.game.adjust('money', tip, 'tip');
      }
    } else {
      this.streak = 0;
      this.warnings++;
      if (this.warnings > this.freeWarnings) {
        this.game.adjust('standing', TUNING.standing.wrong, 'wrong verdict');
        this.standingDelta += TUNING.standing.wrong;
      }
      // With Oske at his door, a mistake is never only a warning, and it costs twice.
      if (this.watched()) {
        const n = TUNING.standing.wrong * (this.warnings > this.freeWarnings ? 1 : 2);
        this.game.adjust('standing', n, 'wrong verdict, with Oske watching');
        this.standingDelta += n;
      }
      // The citation spells out what was wrong, so the clerk knows it now: what the right action would
      // have taught (Penhallow's swapped digits) is learned anyway, and the Private Ledger is never left
      // with a blank nobody can fill.
      for (const r of c.expected) {
        const taught = c.onStamp[r]?.learn;
        if (taught?.length) this.game.learn(taught);
      }
      // A false contest against a closed file draws attention.
      if (action === 'CONTEST' && c.issues.some((i) => i.category === 'qclass')) this.game.adjust('scrutiny', TUNING.verdict.falseContestScrutiny, 'contested a Q file');
    }
    // Keeping a Q file at the counter that should have gone upstairs draws attention — except on
    // Remembrance Day, when the Deputy Registrar himself asks the counter to issue certificates. The
    // clerk is told, in the office's way (Scrutiny itself is never shown).
    let noted = skipped ?? '';
    if (c.expected.includes('REFER') && action !== 'TRAY' && c.issues.some((i) => i.category === 'qclass') && this.game.state.flags.certificatesDay !== this.plan.day) {
      this.game.adjust('scrutiny', TUNING.scrutiny.disobeyRefer, 'kept a Q file');
      noted = 'A Q file kept at the counter. Through the frosted glass, somebody writes something down.';
    }
    if (tag) this.game.state.choices[`case:${c.id}`] = tag;
    this.game.applyCaseOutcome(c, ruling, correct && !passedTheBuck, slip);

    const effects: CaseEffects[] = [c.onStamp[ruling], c.onStamp.any].filter((e): e is CaseEffects => !!e);
    for (const e of effects) {
      this.game.applyEffects(e);
      if (e.call) this.queueCall(`${c.id}:${e.call}`, e.call);
    }
    for (const call of this.plan.script?.calls ?? []) {
      if (call.after === c.id) this.queueCall(call.id, call.dialogue, call.if, call.via);
      if (call.afterStamp === `${c.id}:${ruling}`) this.queueCall(call.id, call.dialogue, call.if, call.via);
    }
    this.game.bus.emit('case.closed', { caseId: c.id, stamp: ruling, correct });
    // A story case leaves a card in the notebook, whatever was done with it (a tray is no less a case):
    // the Private Ledger is built from these. Its papers that teach something go in too.
    if (c.note) {
      // A petitioner with a story of their own leaves it on the board in his words.
      this.game.addNote({ id: `vig:${c.vignette ?? c.id}`, kind: 'note', title: c.note.title, summary: c.note.text, day: this.plan.day, entities: [...(c.learn ?? [])] });
      if (c.learn?.length) this.game.learn(c.learn);
    } else if (c.learn?.length) {
      const who = c.petitioner?.name ?? 'A file';
      const said = (c.petitioner?.purpose ?? '').split(/(?<=[.!?])\s/)[0] ?? '';
      this.game.addNote({ id: `case:${c.id}`, kind: 'note', title: `${who} (${formatOfficial(this.plan.date)})`, summary: said, day: this.plan.day, entities: [...c.learn] });
    }
    for (const d of c.docs) if (d.entities?.length) this.game.noteDoc(d);
    // What they say to it: matched to the decision and whether it was right, in their own tone (Round 13).
    const said = reactionFor(this.game, c, action, ruling, correct && !passedTheBuck);
    const response = said.text;
    // Round 17: now and then, more than words.
    const forced = this.forcedIncident;
    this.forcedIncident = null;
    const sex = c.subjectId ? this.game.population.byId.get(c.subjectId)?.sex : undefined;
    const incident = (forced && c.petitioner ? { kind: forced, line: this.game.text(linesFor(this.game.content.incidents[forced]?.start ?? [], sex)[0] ?? '') } : incidentFor(this.game, c, outcomeOf(c, action, correct && !passedTheBuck), said.tone, this.incidents)) ?? undefined;
    if (incident) this.incidents++;
    // Mr Fell's stopwatch: from the bell to the stamp, against the par.
    let fell: FellEntry | undefined;
    if (this.mechanic('stopwatch')) {
      const minutes = Math.max(1, Math.round(this.clock - this.caseStarted));
      const par = this.par(c);
      fell = { caseId: c.id, minutes, par, tick: minutes <= par };
      this.fellBook.push(fell);
    }
    const watched = this.watched() ? (correct && !passedTheBuck ? 'right' : 'wrong') : undefined;
    return { verdict, score, bounced: false, passedTheBuck, response, responseTone: said.tone, incident, calls: [...this.dueCalls], tip, streakBonus, streak: this.streak, noted, watched, fell };
  }

  /** End the shift (bell or player). Produces the day report and pays wages. */
  finish(): DayReport {
    this.ended = true;
    const quota = this.plan.quota;
    const correct = this.correctCount;
    const wrong = this.verdicts.filter((v) => !v.correct).length;
    const extra = Math.max(0, this.processed - quota);
    let standing = this.standingDelta;
    const notes: string[] = [];
    if (this.processed < quota) {
      this.game.adjust('standing', TUNING.standing.quotaMissed, 'quota missed');
      standing += TUNING.standing.quotaMissed;
      notes.push(`Quota missed (${this.processed} of ${quota}).`);
    } else if (extra > 0) {
      this.game.adjust('standing', extra * TUNING.standing.perExtraCase, 'quota exceeded');
      standing += extra * TUNING.standing.perExtraCase;
    }
    // Wages: a full correction pays a little more; a contest for the wrong reason less; the tray nothing.
    let pay = 0;
    for (const v of this.verdicts) {
      if (!v.correct) continue;
      if (v.action === 'TRAY' && !v.expected.includes('REFER') && v.expected.length) continue;
      pay += v.slipResult === 'full' ? TUNING.pay.perCorrect + TUNING.pay.fullCorrection : v.slipResult === 'wrong-reason' ? TUNING.pay.wrongReason : TUNING.pay.perCorrect;
    }
    if (this.game.state.meters.standing >= TUNING.standing.bonusThreshold) pay += TUNING.pay.highStandingBonus;
    const penalties = Math.max(0, this.warnings - this.freeWarnings) * TUNING.pay.wrongPenalty;
    this.game.adjust('money', pay - penalties, 'wages');
    if (this.bounces) notes.push(`${this.bounces} contest${this.bounces > 1 ? 's' : ''} sent back without a slip.`);
    // Mr Fell's book: a note to Corrow for a slow day, a word upstairs for a clean one.
    if (this.fellBook.length) {
      const crosses = this.fellBook.filter((f) => !f.tick).length;
      const ticks = this.fellBook.length - crosses;
      if (crosses >= TUNING.round9.fellCrosses) {
        this.game.adjust('scrutiny', TUNING.round9.fellScrutiny, "Mr Fell's book");
        notes.push(`Mr Fell's book: ${ticks} tick${ticks === 1 ? '' : 's'}, ${crosses} crosses. A note goes to Corrow.`);
      } else if (!crosses && ticks >= 3) {
        this.game.adjust('standing', TUNING.round9.fellCleanStanding, "Mr Fell's book");
        standing += TUNING.round9.fellCleanStanding;
        notes.push(`Mr Fell's book: ${ticks} ticks, a clean page. He says so upstairs.`);
      } else notes.push(`Mr Fell's book: ${ticks} tick${ticks === 1 ? '' : 's'}, ${crosses} cross${crosses === 1 ? '' : 'es'}.`);
    }
    // Round 18: what the day's notices asked and was not done (each counted wrong above).
    if (this.noticeMisses.length) notes.push(`Notices: ${this.noticeMisses.length} recorded without doing what a notice asked. ${[...new Set(this.noticeMisses)].join(' ')}`);
    const cases: CaseRecord[] = this.verdicts.map((v) => ({
      caseId: v.caseId,
      stamp: v.action,
      correct: v.correct,
      findings: (this.threads.get(v.caseId) ?? []).filter((t) => t.result === 'mismatch').map((t) => t.text),
      tags: v.tag ? [v.tag] : [],
    }));
    const report: DayReport = {
      day: this.plan.day,
      processed: this.processed,
      correct,
      wrong,
      quota,
      pay,
      penalties,
      standingDelta: standing,
      cases,
      expenses: {},
      notes,
      tips: this.tips,
      bribes: this.bribes,
      streakBonus: this.streakBonus,
      bestStreak: this.bestStreak,
    };
    return report;
  }
}
