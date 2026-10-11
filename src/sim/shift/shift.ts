/**
 * One working shift at the desk: the queue, the clock, findings, terminal queries, stamps, calls.
 * Not serialized (saves happen at day boundaries); the Game applies its outcome to the state.
 */
import { TUNING } from '../tuning';
import { crossReference, type XRef, type XResult } from '../cases/crossref';
import { ledgerExtract } from '../cases/docs';
import type { Case, CaseEffects, Doc, Finding, Stamp, Verdict } from '../cases/types';
import type { LedgerQuery, QueryResult } from '../ledger/ledger';
import { clearanceAtLeast } from '../ledger/ledger';
import type { DayPlan } from '../story/director';
import type { CaseRecord, DayReport } from '../state';
import type { Game } from '../game';
import { evalCondition } from '../conditions';
import { Rng } from '../rng/rng';

export interface StampResult {
  verdict: Verdict;
  response: string;
  calls: string[];
  /** Coins left on the counter. */
  tip: number;
  /** A clean run just reached a multiple of streakEvery. */
  streakBonus: number;
  streak: number;
}

export class Shift {
  clock = TUNING.shift.startMinute;
  index = -1;
  queue: Case[];
  verdicts: Verdict[] = [];
  findings = new Map<string, Finding[]>();
  /** Reference documents printed/received during the shift, per case ('' = whole shift). */
  references = new Map<string, Doc[]>();
  warnings = 0;
  standingDelta = 0;
  /** Correct verdicts in a row. */
  streak = 0;
  bestStreak = 0;
  tips = 0;
  bribes = 0;
  streakBonus = 0;
  /** Findings already put to the petitioner, per case. */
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
      this.queue.push(this.game.director.extraCase(this.plan.day, this.game.state.seed, this.game.act, this.extraCount++));
    }
    const c = this.current;
    if (c) {
      this.game.learn(c.learn ?? []);
      this.game.bus.emit('case.opened', { caseId: c.id });
    }
    return c;
  }

  /** Documents on the desk for the current case (its papers + reference slips). */
  deskDocs(): Doc[] {
    const c = this.current;
    if (!c) return this.references.get('') ?? [];
    return [...c.docs, ...(this.references.get(c.id) ?? []), ...(this.references.get('') ?? [])];
  }

  crossRef(refs: XRef[]): XResult {
    const c = this.current;
    if (!c) return { result: 'wrong', text: 'There is nothing to compare.' };
    const res = crossReference(this.game.content, c, this.deskDocs(), refs, this.plan.date);
    if (res.result === 'wrong') {
      this.tick(TUNING.shift.wrongAssertionMinutes);
      if (TUNING.standing.wrongAssertion) {
        this.game.adjust('standing', TUNING.standing.wrongAssertion, 'wrong assertion');
        this.standingDelta += TUNING.standing.wrongAssertion;
      }
    } else if (res.result === 'consistent') this.tick(TUNING.shift.consistentCheckMinutes);
    else this.tick(TUNING.shift.findingMinutes);
    if (res.finding) {
      const list = this.findings.get(c.id) ?? [];
      if (!list.some((f) => f.text === res.finding!.text)) {
        list.push(res.finding);
        this.findings.set(c.id, list);
        this.game.bus.emit('finding.added', { caseId: c.id, findingId: res.finding.id, text: res.finding.text });
      }
    }
    return res;
  }

  /** Findings on the current case not yet put to the petitioner. */
  unasked(): Finding[] {
    const c = this.current;
    if (!c?.petitioner) return [];
    return (this.findings.get(c.id) ?? []).filter((f) => !this.questioned.has(f.id));
  }

  /** Put a Finding to the petitioner. Returns their answer. */
  question(findingId: string): string | null {
    const c = this.current;
    const f = c ? (this.findings.get(c.id) ?? []).find((x) => x.id === findingId) : undefined;
    if (!c?.petitioner || !f || this.questioned.has(f.id)) return null;
    this.questioned.add(f.id);
    this.tick(TUNING.shift.questionMinutes);
    const rng = new Rng(`${this.game.state.seed}:${c.id}:${f.id}`);
    return this.game.generator.answer(rng, c.petitioner, f.kind);
  }

  /** Take the crowns folded into the papers. The verdict is still yours to make. */
  pocketBribe(): number {
    const c = this.current;
    const n = c?.petitioner?.bribe ?? 0;
    if (!c || !n || this.pocketed.has(c.id)) return 0;
    this.pocketed.add(c.id);
    this.bribes += n;
    this.game.adjust('money', n, 'bribe');
    this.game.adjust('scrutiny', TUNING.scrutiny.bribe, 'bribe');
    return n;
  }

  query(q: LedgerQuery): QueryResult {
    const res = this.game.ledger.query(q);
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
    if (qclass && this.game.state.flags.qQueriesForbidden) this.game.adjust('scrutiny', TUNING.scrutiny.qclassQuery, 'Q-class query');
    return res;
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

  stamp(stamp: Stamp): StampResult | null {
    const c = this.current;
    if (!c || this.verdicts.some((v) => v.caseId === c.id)) return null;
    const findings = this.findings.get(c.id) ?? [];
    const correct = c.expected.length === 0 || c.expected.includes(stamp);
    const cited = Math.min(TUNING.standing.maxCitedPerCase, findings.filter((f) => f.relevant || c.anyFindingCounts).length);
    const tag = c.tags[stamp] ?? null;
    const verdict: Verdict = { caseId: c.id, stamp, correct, cited, expected: c.expected, tag };
    this.verdicts.push(verdict);

    let tip = 0;
    let streakBonus = 0;
    if (correct) {
      const gain = TUNING.standing.correct + (stamp !== 'APPROVE' ? cited * TUNING.standing.citedFinding : 0);
      this.game.adjust('standing', gain, 'correct verdict');
      this.standingDelta += gain;
      this.streak++;
      this.bestStreak = Math.max(this.bestStreak, this.streak);
      if (this.streak % TUNING.rewards.streakEvery === 0) {
        streakBonus = TUNING.rewards.streakBonus;
        this.streakBonus += streakBonus;
        this.game.adjust('money', streakBonus, 'clean run');
      }
      // A coin on the counter from someone who got what they came for.
      if (c.petitioner?.tip && (stamp === 'APPROVE' || stamp === 'AMEND')) {
        tip = c.petitioner.tip;
        this.tips += tip;
        this.game.adjust('money', tip, 'tip');
      }
    } else {
      this.streak = 0;
      this.warnings++;
      if (this.warnings > TUNING.shift.freeWarningsPerDay) {
        this.game.adjust('standing', TUNING.standing.wrong, 'wrong verdict');
        this.standingDelta += TUNING.standing.wrong;
      }
    }
    // Disobeying a referral rule draws attention.
    if (c.expected.includes('REFER') && stamp !== 'REFER' && c.issues.some((i) => i.category === 'qclass')) {
      this.game.adjust('scrutiny', TUNING.scrutiny.disobeyRefer, 'kept a Q file');
    }
    if (tag) this.game.state.choices[`case:${c.id}`] = tag;
    this.game.applyCaseOutcome(c, stamp, correct);

    const effects: CaseEffects[] = [c.onStamp[stamp], c.onStamp.any].filter((e): e is CaseEffects => !!e);
    for (const e of effects) {
      this.game.applyEffects(e);
      if (e.call) this.queueCall(`${c.id}:${e.call}`, e.call);
    }
    for (const call of this.plan.script?.calls ?? []) {
      if (call.after === c.id) this.queueCall(call.id, call.dialogue, call.if, call.via);
      if (call.afterStamp === `${c.id}:${stamp}`) this.queueCall(call.id, call.dialogue, call.if, call.via);
    }
    this.game.bus.emit('case.closed', { caseId: c.id, stamp, correct });
    const response = c.petitioner?.after[stamp] ?? '';
    return { verdict, response, calls: [...this.dueCalls], tip, streakBonus, streak: this.streak };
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
    const pay = correct * TUNING.pay.perCorrect + (this.game.state.meters.standing >= TUNING.standing.bonusThreshold ? TUNING.pay.highStandingBonus : 0);
    const penalties = Math.max(0, this.warnings - TUNING.shift.freeWarningsPerDay) * TUNING.pay.wrongPenalty;
    this.game.adjust('money', pay - penalties, 'wages');
    const cases: CaseRecord[] = this.verdicts.map((v) => ({
      caseId: v.caseId,
      stamp: v.stamp,
      correct: v.correct,
      findings: (this.findings.get(v.caseId) ?? []).map((f) => f.text),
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
