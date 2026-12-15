/**
 * The `Game` facade: the only entry point scenes and tests use to drive the simulation.
 * Pure TypeScript (no Phaser). Holds the serializable state plus derived, regenerated data.
 */
import type { Content } from '../content/loader';
import type { Dialogue, Effects } from '../content/schemas';
import { render, type TemplateContext } from '../content/template';
import { EventBus } from './bus';
import { buildTemplateContext } from './family/family';
import { createInitialState, type FamilyConfig, type GameState, type MeterName, type DayReport } from './state';
import { dayToDate, formatOfficial } from './calendar/calendar';
import { generatePopulation } from './population/generate';
import type { Population } from './population/types';
import { LedgerView } from './ledger/ledger';
import { CaseGenerator } from './cases/generate';
import { StoryDirector, type DayPlan } from './story/director';
import { activeRules, mergeParams } from './rules/rules';
import type { AnalysisContext } from './cases/analyze';
import { correctionAttrOf, districtIdByName, requestDoc } from './cases/analyze';
import { Shift } from './shift/shift';
import type { Case, CaseEffects, Stamp } from './cases/types';
import type { CorrectionSlip } from './cases/slip';
import { evalCondition, type ConditionEnv } from './conditions';
import type { Rule } from '../content/schemas';
import { applyNight, gameOverReason, householdBudget, type GameOverReason, type NightReport } from './economy/night';
import { Murmur } from './feed/feed';
import { Deduction, GATE_THRESHOLD } from './deduction/deduction';
import { Archive } from './archives/archive';
import type { NightRun } from './night/night';
import { compareHands, type HandComparison } from './deduction/hands';
import type { Doc } from './cases/types';
import type { BudgetChoice, NotebookItem } from './state';
import { TUNING } from './tuning';
import { activeArcs } from './story/innerLife';
import { resolveIncident, type IncidentKind } from './story/incidents';

export const ACT_DAYS: { act: number; first: number; last: number }[] = [
  { act: 1, first: 1, last: 7 },
  { act: 2, first: 8, last: 15 },
  { act: 3, first: 16, last: 23 },
  { act: 4, first: 24, last: 31 },
  { act: 5, first: 32, last: 36 },
];
export const LAST_DAY = 36;
export const EPILOGUE_DAY = 37;

export function actForDay(day: number): number {
  if (day >= EPILOGUE_DAY) return 6;
  return ACT_DAYS.find((a) => day >= a.first && day <= a.last)?.act ?? 1;
}

/** Tools the desk can show; unlocked by day scripts (`unlock:`) or effects. */
export const TOOLS = ['stamps', 'crossref', 'rulebook', 'terminal', 'magnifier', 'phone', 'tube', 'carbon', 'handwriting', 'uv', 'maps', 'seal', 'fiche', 'typewriter', 'heron', 'loupe', 'reagent'] as const;

const METER_RANGE: Record<MeterName, [number, number]> = {
  standing: [0, 100],
  scrutiny: [0, 100],
  money: [-999, 99999],
  fatigue: [0, 100],
  health: [0, 100],
};

export class Game {
  readonly bus = new EventBus();
  state: GameState;
  private ctxCache: { key: string; ctx: TemplateContext } | null = null;
  private _pop: Population | null = null;
  private _ledger: LedgerView | null = null;
  private _director: StoryDirector | null = null;
  private _generator: CaseGenerator | null = null;
  private plans = new Map<number, DayPlan>();
  /** Day currently being planned (tags Ledger slips introduced by generation). */
  private planning: number | null = null;
  shift: Shift | null = null;
  /** Tonight at the Customs House, while he is there (not saved: a night is one sitting). */
  night: NightRun | null = null;
  private _murmur: Murmur | null = null;
  private _deduction: Deduction | null = null;
  private _archive: Archive | null = null;

  constructor(
    readonly content: Content,
    state: GameState,
  ) {
    this.state = state;
  }

  static newGame(content: Content, seed: string, family: FamilyConfig): Game {
    return new Game(content, createInitialState(seed, family));
  }

  // ------------------------------------------------------------------ basics

  get day(): number {
    return this.state.day;
  }

  get act(): number {
    return actForDay(this.state.day);
  }

  get today() {
    return dayToDate(this.state.day);
  }

  describeAct(s: GameState = this.state): string {
    const a = actForDay(s.day);
    const date = formatOfficial(dayToDate(Math.min(s.day, LAST_DAY)));
    return a >= 6 ? 'Epilogue' : `Act ${['I', 'II', 'III', 'IV', 'V'][a - 1]} · Day ${s.day} · ${date}`;
  }

  conditionEnv(): ConditionEnv {
    return { state: this.state, act: this.act };
  }

  test(cond: string | undefined): boolean {
    return evalCondition(cond, this.conditionEnv());
  }

  /** Template context for the player's family (cached; flags are live). */
  templateContext(vars?: Record<string, string | number>): TemplateContext {
    const key = JSON.stringify(this.state.family) + this.state.seed;
    if (!this.ctxCache || this.ctxCache.key !== key) {
      this.ctxCache = { key, ctx: buildTemplateContext(this.state.seed, this.state.family) };
    }
    // Flags named "var:x" are text the story wrote down (e.g. the letter she received): {@x}.
    const stateVars: Record<string, string | number> = {};
    for (const [k, v] of Object.entries(this.state.flags)) if (k.startsWith('var:') && (typeof v === 'string' || typeof v === 'number')) stateVars[k.slice(4)] = v;
    return { ...this.ctxCache.ctx, flags: this.state.flags, vars: { ...this.ctxCache.ctx.vars, ...stateVars, ...vars } };
  }

  /** Render authored text with the family's names. */
  text(src: string, vars?: Record<string, string | number>): string {
    return render(src, this.templateContext(vars));
  }

  // ------------------------------------------------------------------ world

  get population(): Population {
    if (!this._pop) this._pop = generatePopulation(this.content, this.state.seed, this.state.family);
    return this._pop;
  }

  get ledger(): LedgerView {
    if (!this._ledger) this._ledger = new LedgerView(this.population, this.state.amendments);
    return this._ledger;
  }

  rules(day = this.state.day): Rule[] {
    const extra = Object.keys(this.state.flags)
      .filter((k) => k.startsWith('rule+') && this.state.flags[k])
      .map((k) => k.slice(5));
    const suppressed = Object.keys(this.state.flags)
      .filter((k) => k.startsWith('rule-') && this.state.flags[k])
      .map((k) => k.slice(5));
    return activeRules(this.content, day, extra, suppressed);
  }

  analysisContext(): AnalysisContext {
    const rules = this.rules();
    return {
      content: this.content,
      pop: this.population,
      day: this.state.day,
      today: this.today,
      rules,
      params: mergeParams(rules),
      civic: (id) => this.ledger.civic(id),
    };
  }

  get generator(): CaseGenerator {
    if (!this._generator) {
      this._generator = new CaseGenerator(
        this.content,
        this.population,
        () => this.analysisContext(),
        {
          mark: () => this.state.amendments.length,
          rollback: (m) => {
            this.state.amendments.length = m;
            this.ledger.invalidate();
          },
          error: (citizenId, field, to) => {
            const rec = this.ledger.civic(citizenId);
            this.state.amendments.push({ day: this.state.day, citizenId, field, from: rec ? String((rec as unknown as Record<string, unknown>)[field] ?? '') : '', to, by: 'story', source: this.planning !== null ? `plan:${this.planning}` : undefined });
            this.ledger.invalidate();
          },
        },
        () => this.templateContext(),
      );
    }
    return this._generator;
  }

  get director(): StoryDirector {
    if (!this._director) {
      this._director = new StoryDirector(this.content, this.population, () => this.ledger, this.generator, () => this.analysisContext(), () => this.templateContext());
    }
    return this._director;
  }

  get murmur(): Murmur {
    if (!this._murmur) {
      this._murmur = new Murmur(this.content, this.population, this.state.seed, () => this.state, () => this.ledger, () => this.director, () => this.templateContext(), () => this.conditionEnv());
    }
    return this._murmur;
  }

  get deduction(): Deduction {
    if (!this._deduction) {
      this._deduction = new Deduction(
        this.content,
        () => this.state,
        () => this.conditionEnv(),
        () => this.templateContext(),
        (e) => this.applyEffects(e),
        (ids) => {
          this.state.flags['progress:day'] = this.state.day;
          this.bus.emit('assertion.confirmed', { ids });
        },
      );
    }
    return this._deduction;
  }

  get archive(): Archive {
    if (!this._archive) {
      this._archive = new Archive(
        this.content,
        () => this.state,
        () => this.conditionEnv(),
        (d, why) => this.adjust('scrutiny', d, why),
        (ids) => this.learn(ids),
        (e) => this.applyEffects(e),
      );
    }
    return this._archive;
  }

  /** Copy a desk document into the notebook (costs a few minutes at the desk). */
  noteDoc(d: Doc, title?: string, free = true): boolean {
    const t = this.content.docTypeById.get(d.type);
    const label = title ?? d.noteTitle ?? `${t?.title ?? d.type}${d.values.name ? `: ${d.values.name}` : ''}`;
    const summary = d.body ?? Object.entries(d.values).map(([k, v]) => `${t?.fields.find((f) => f.key === k)?.label ?? k}: ${v}`).join(' · ');
    const ok = this.addNote({ id: `doc:${d.id}:${this.state.day}`, kind: 'document', title: label, summary, day: this.state.day, entities: d.entities ?? [] });
    if (ok && this.shift && !free) this.shift.tick(TUNING.shift.noteMinutes);
    return ok;
  }

  compareHands(questioned: string, reference: string): HandComparison {
    const r = compareHands(this.content, questioned, reference);
    if (r.same) this.learn([`hand.${questioned}`].filter((x) => this.content.entities.has(x)));
    return r;
  }

  /**
   * A thread from a signed paper to a known hand found them the same: record it, note it, and return the
   * story beat to play the first time (her hand on the seed requisition, Pim's smudge…).
   */
  handsMatched(d: Doc, referenceId: string): string | null {
    const hand = d.signature?.hand;
    if (!hand) return null;
    const res = this.compareHands(hand, referenceId);
    if (!res.same) return null;
    const first = !this.state.flags[`handMatch:${hand}`];
    this.setFlag(`handMatch:${hand}:${d.id}`);
    this.setFlag(`handMatch:${hand}`);
    const ref = this.content.hands.get(referenceId);
    this.addNote({ id: `finding:hand:${d.id}`, kind: 'finding', title: `Same hand: ${this.text(ref?.name ?? referenceId)}`, summary: `${this.text(d.noteTitle ?? d.title ?? '')} — written by the same hand as ${this.text(ref?.name ?? referenceId)}.`, day: this.state.day, entities: d.entities ?? [] });
    const beat = d.beatOn !== 'arrive' && d.beat ? d.beat : `hand.${hand}`;
    const once = d.beat ? !this.state.flags[`beat:${d.beat}`] : first;
    if (d.beat) this.setFlag(`beat:${d.beat}`);
    return once && this.content.dialogues.has(beat) ? beat : null;
  }

  /** Known hands the clerk carries samples of (pocket notebook). */
  knownHands(): string[] {
    const s = this.state;
    return [...this.content.hands.values()]
      .filter((x) => {
        if (x.id === 'spouse') return s.lettersRead.some((l) => l.startsWith('wife.'));
        if (x.id === 'oske') return true;
        if (x.id === 'pim') return s.day >= 9;
        if (x.id === 'carrow') return !!s.flags.knowsCarrowHand;
        if (x.id === 'wynn') return !!s.flags.metWynn;
        return x.id === 'clerk';
      })
      .map((x) => x.id);
  }

  /** End-of-act soft gate (evening of an act's last day). Returns assisted assertion ids, if any. */
  actGateCheck(): { act: number; assisted: string[] } | null {
    const a = this.act;
    const last = ACT_DAYS.find((x) => x.act === a)?.last;
    if (last !== this.state.day || GATE_THRESHOLD[a] === undefined) return null;
    if (this.state.flags[`gateChecked:act${a}`]) return null;
    this.state.flags[`gateChecked:act${a}`] = true;
    return { act: a, assisted: this.deduction.assist(a) };
  }

  /** Request an archive file by pneumatic tube from the desk. */
  requestTube(ref: string): { arrives: string } | null {
    const minute = this.shift?.clock ?? 8 * 60;
    const r = this.archive.request(ref, this.state.day, minute);
    if (!r) return null;
    const d = Math.floor(r.arrivesAt / 1440);
    const m = r.arrivesAt % 1440;
    return { arrives: d > this.state.day ? `tomorrow morning (${formatOfficial(dayToDate(d))})` : `about ${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}` };
  }

  /**
   * A conversation he has just had, for the evening board: one that taught him something (or carries a
   * `note`) leaves a card quoting it. The lore he hears in the day is gathered there by night.
   */
  heard(dialogueId: string): void {
    const d = this.content.dialogues.get(dialogueId);
    if (!d) return;
    const note = d.effects?.note;
    if (note === false) return;
    const learn = [...(note?.learn ?? []), ...(d.effects?.learn ?? [])];
    if (!note && !learn.length) return;
    const lines = d.lines.filter((l) => !l.if || this.test(l.if));
    const name = (who: string) => {
      const sp = this.content.speakers.get(who);
      return sp ? this.text(sp.name) : who;
    };
    const voices = [...new Set(lines.map((l) => l.who).filter((w) => w !== 'narrator' && w !== 'clerk' && w !== 'protagonist'))];
    const quoted = lines
      .map((l) => {
        const t = this.text(l.text);
        return l.who === 'narrator' || l.who === 'clerk' || l.who === 'protagonist' || voices.length < 2 ? t : `${name(l.who)}: ${t}`;
      })
      .join(' ');
    const title = note ? this.text(note.title) : voices.length ? `What ${voices.map(name).slice(0, 2).join(' and ')} said` : 'What he saw';
    this.addNote({ id: `heard:${dialogueId}`, kind: 'note', title, summary: note?.text ? this.text(note.text) : quoted, day: this.state.day, entities: [...new Set(learn)] });
  }

  /** Add an item to the notebook (the Private Ledger's inbox). Returns false if already there. */
  addNote(item: NotebookItem): boolean {
    if (this.state.notebook.some((n) => n.id === item.id)) return false;
    this.state.notebook.push(item);
    this.learn(item.entities);
    return true;
  }

  /** Pin a Murmur post to the notebook; sensitive posts draw a little attention. */
  pinPost(id: string): NotebookItem | null {
    const item = this.murmur.pin(id, this.state.day);
    if (!item) return null;
    if (this.addNote(item) && item.entities.length) this.adjust('scrutiny', TUNING.scrutiny.pinCensored, 'pinned a post');
    return item;
  }

  readPost(id: string): string[] {
    const fresh = this.murmur.read(id);
    this.learn(fresh);
    return fresh;
  }

  /** The plan for a day (cached so repeated calls agree). Planning may register Ledger slips. */
  planFor(day = this.state.day): DayPlan {
    let p = this.plans.get(day);
    if (!p) {
      // Idempotent: drop slips a previous planning of this day (before a reload) introduced.
      const tag = `plan:${day}`;
      const am = this.state.amendments;
      for (let i = am.length - 1; i >= 0; i--) if (am[i]!.source === tag) am.splice(i, 1);
      this.ledger.invalidate();
      this.planning = day;
      try {
        p = this.director.plan(day, this.state.seed, actForDay(day), this.conditionEnv());
      } finally {
        this.planning = null;
      }
      this.plans.set(day, p);
    }
    return p;
  }

  dialogue(id: string): Dialogue | undefined {
    return this.content.dialogues.get(id);
  }

  // ------------------------------------------------------------------ meters & effects

  adjust(meter: MeterName, delta: number, reason: string): void {
    if (!delta) return;
    // Inspection days double the consequences at the desk.
    const mods = this.state.phase === 'shift' ? this.shift?.plan.event?.shift : undefined;
    if (mods && meter === 'standing' && mods.standingMultiplier) delta *= mods.standingMultiplier;
    if (mods && meter === 'scrutiny' && mods.scrutinyMultiplier && delta > 0) delta *= mods.scrutinyMultiplier;
    const from = this.state.meters[meter];
    const [lo, hi] = METER_RANGE[meter];
    const to = Math.max(lo, Math.min(hi, Math.round(from + delta)));
    this.state.meters[meter] = to;
    if (to !== from) this.bus.emit('meter.changed', { meter, from, to, reason });
  }

  setFlag(flag: string, value: boolean | number | string = true): void {
    this.state.flags[flag] = value;
    this.bus.emit('flag.set', { flag, value });
  }

  /**
   * Oske's letter among the day's papers (Round 16, D-082): put in his tray, or opened (a liberty: Scrutiny, and
   * what it says is known and noted). Once only: a day replayed from its start in the same session (plans are
   * cached per day) must not charge the opening twice. Returns false when it had already been dealt with.
   */
  trayLetter(id: string, how: 'delivered' | 'opened'): boolean {
    const letter = this.content.trayLetters.find((l) => l.id === id);
    if (!letter || this.state.flags[`tray:${id}`]) return false;
    this.setFlag(`tray:${id}`, how);
    if (how === 'opened') {
      this.adjust('scrutiny', TUNING.round16.trayLetterScrutiny, 'opened a letter in the tray');
      this.learn(letter.learn);
      this.addNote({ id: `tray:${id}`, kind: 'note', title: this.text(letter.title), summary: this.text(letter.body), day: this.state.day, entities: letter.learn });
    }
    return true;
  }

  /** Round 17 (D-089): how trouble at the window ended (the shutter, the bell, the blotter): its cost, and the words for it. */
  resolveIncident(kind: IncidentKind, response: string, caseId: string, sex?: 'm' | 'f'): string {
    return resolveIncident(this, kind, response, caseId, sex);
  }

  /** Whether today's letter for Oske still lies on the desk (not yet in his tray, not opened). */
  trayLetterWaiting(docId: string): boolean {
    return !this.state.flags[`tray:${docId.replace(/^tray-/, '')}`];
  }

  unlock(tools: string[]): void {
    for (const t of tools) if (!this.state.unlockedTools.includes(t)) this.state.unlockedTools.push(t);
  }

  hasTool(t: string): boolean {
    return this.state.unlockedTools.includes(t);
  }

  learn(entities: string[]): void {
    const fresh = entities.filter((e) => !this.state.knowledge.includes(e));
    if (!fresh.length) return;
    this.state.knowledge.push(...fresh);
    // The story moved (Round 14): the Help button waits on this.
    this.state.flags['progress:day'] = this.state.day;
    this.bus.emit('knowledge.learned', { entityIds: fresh });
  }

  applyEffects(e: Effects | CaseEffects | undefined): void {
    if (!e) return;
    for (const [k, v] of Object.entries(e.flags ?? {})) this.setFlag(k, v);
    if (e.standing) this.adjust('standing', e.standing, 'effect');
    if (e.scrutiny) this.adjust('scrutiny', e.scrutiny, 'effect');
    if (e.money) this.adjust('money', e.money, 'effect');
    const ex = e as Effects;
    if (ex.fatigue) this.adjust('fatigue', ex.fatigue, 'effect');
    if (ex.health) this.adjust('health', ex.health, 'effect');
    for (const [who, d] of Object.entries(e.relationship ?? {})) this.state.relationships[who] = (this.state.relationships[who] ?? 0) + d;
    if (e.learn) this.learn(e.learn);
    if (ex.unlock) this.unlock(ex.unlock);
    if (ex.ally && !this.state.allies.includes(ex.ally)) this.state.allies.push(ex.ally);
    for (const c of ex.collect ?? []) if (!this.state.collections.includes(c)) this.state.collections.push(c);
    for (const a of ex.amend ?? []) this.amendLedger(a.citizen, a.field, a.to, 'story');
    if (e.toast) this.bus.emit('toast', { text: this.text(e.toast) });
  }

  amendLedger(citizenId: string, field: string, to: string, by: 'player' | 'story'): void {
    const rec = this.ledger.civic(citizenId);
    const from = rec ? String((rec as unknown as Record<string, unknown>)[field] ?? '') : '';
    this.state.amendments.push({ day: this.state.day, citizenId, field, from, to, by });
    this.ledger.invalidate();
  }

  /** The Ledger changes when a request is granted. */
  /**
   * A record filed as written (SO RECORDED), or filed with a slip's correction (a CONTESTED slip-of-the-pen),
   * changes the Ledger.
   */
  applyCaseOutcome(c: Case, stamp: Stamp, correct: boolean, _slip: CorrectionSlip | null = null): void {
    if (!correct || (stamp !== 'APPROVE' && stamp !== 'AMEND')) return;
    const req = requestDoc(c) ?? c.docs.find((d) => d.type.startsWith('form_'));
    if (!req) return;
    switch (c.form) {
      case 'RP': {
        // A Residence Permit recorded: the bearer lives at the new address now.
        const id = c.people.subject;
        if (!id) break;
        this.amendLedger(id, 'address', req.values.newAddress ?? '', 'player');
        const d = districtIdByName(req.values.to ?? '');
        if (d) this.amendLedger(id, 'district', d, 'player');
        break;
      }
      case 'L-12': {
        const attr = correctionAttrOf(req.values.field ?? '');
        const id = c.people.subject;
        if (!id || !attr) break;
        if (attr === 'name') {
          const [g, ...s] = (req.values.correctValue ?? '').split(' ');
          if (g) this.amendLedger(id, 'given', g, 'player');
          if (s.length) this.amendLedger(id, 'surname', s.join(' '), 'player');
        } else this.amendLedger(id, 'birth', req.values.correctValue ?? '', 'player');
        break;
      }
      case 'R-3': {
        const id = c.people.subject;
        if (!id) break;
        this.amendLedger(id, 'address', req.values.newAddress ?? '', 'player');
        const d = districtIdByName(req.values.newDistrict ?? '');
        if (d) this.amendLedger(id, 'district', d, 'player');
        break;
      }
      case 'M-7': {
        // The marriage is in the Ledger now (a note on each party's record), so the town can't marry
        // them again next month (Wanda Quill wed twice in a month).
        const a = c.people.partyA,
          b = c.people.partyB;
        const nameOf = (id: string) => {
          const r = this.ledger.civic(id);
          return r ? `${r.given} ${r.surname}` : '';
        };
        if (a && b) {
          this.amendLedger(a, 'note', `Married to ${nameOf(b)}, ${formatOfficial(this.today)}.`, 'player');
          this.amendLedger(b, 'note', `Married to ${nameOf(a)}, ${formatOfficial(this.today)}.`, 'player');
        }
        break;
      }
      case 'D-1': {
        const id = c.people.deceased;
        if (!id) break;
        this.amendLedger(id, 'status', 'dead', 'player');
        this.amendLedger(id, 'deathDate', req.values.deathDate ?? '', 'player');
        break;
      }
    }
  }

  // ------------------------------------------------------------------ day flow

  /** Morning of the current day: apply the script's unlocks and flags. */
  /**
   * Every story case already decided has its card in the notebook (older saves were made before cases
   * left one, and a case sent to the tray used to leave nothing to pin).
   */
  backfillCaseNotes(): void {
    for (const r of this.state.history) {
      const script = this.content.days.get(r.day);
      for (const rec of r.cases) {
        const a = script?.cases?.find((x) => x.id === rec.caseId);
        if (!a?.learn?.length || this.state.notebook.some((n) => n.id === `case:${a.id}`)) continue;
        const p = a.petitioner || undefined;
        const cid = (a.people as Record<string, string | undefined> | undefined)?.applicant ?? a.subject;
        const cit = cid ? this.population.byId.get(cid) : undefined;
        const who = p?.name ? this.text(p.name) : cit ? `${cit.given} ${cit.surname}` : 'A file';
        const said = (p?.purpose ? this.text(p.purpose) : '').split(/(?<=[.!?])\s/)[0] ?? '';
        this.addNote({ id: `case:${a.id}`, kind: 'note', title: `${who} (${formatOfficial(dayToDate(r.day))})`, summary: said, day: r.day, entities: [...a.learn] });
      }
    }
  }

  beginDay(): DayPlan {
    const plan = this.planFor();
    if (this.state.flags[`begun:${this.state.day}`]) return plan; // idempotent (reloads, scene re-entry)
    this.state.flags[`begun:${this.state.day}`] = true;
    this.state.phase = 'morning';
    this.backfillCaseNotes();
    if (plan.script) {
      this.unlock(plan.script.unlock);
      for (const [k, v] of Object.entries(plan.script.flags)) this.setFlag(k, v);
    }
    this.setFlag('weather', plan.weather);
    for (const arc of activeArcs(this.content, this.state.day)) for (const [k, v] of Object.entries(arc.flags)) this.setFlag(k, v);
    for (const arc of this.content.arcs) if (arc.to === this.state.day - 1) for (const [k, v] of Object.entries(arc.endFlags)) this.setFlag(k, v);
    if (plan.event) {
      this.applyEffects(plan.event.effects);
      this.setFlag(`event:${plan.event.id}`, this.state.day);
      if (plan.event.shift.terminalDown) this.setFlag('powerCut', this.state.day);
    }
    // The strike reaches the Customs House (Round 9): no current till noon.
    if (plan.script?.mechanics.includes('power-cut')) this.setFlag('powerCut', this.state.day);
    for (const m of plan.mail) if (!this.state.collections.includes(`mail:${m}`)) this.state.collections.push(`mail:${m}`);
    // Scheduled (unrequested) capsules: misrouted papers, things sent down from above.
    for (const t of plan.script?.tube ?? []) {
      if (this.state.archive.tube.some((x) => x.itemId === t.item)) continue;
      this.state.archive.tube.push({ itemId: t.item, requestedDay: this.state.day, requestedMinute: 0, arrivesAt: this.state.day * 1440 + t.atMinute, delivered: false });
    }
    // Today's newspaper goes in the collection book.
    if (!plan.rest || plan.script?.newspaper) this.state.collections.push(`paper:${this.state.day}`);
    this.bus.emit('day.started', { day: this.state.day });
    return plan;
  }

  startShift(): Shift {
    const plan = this.planFor();
    this.state.phase = 'shift';
    this.shift = new Shift(this, plan);
    return this.shift;
  }

  finishShift(): DayReport {
    const s = this.shift;
    if (!s) throw new Error('No shift in progress');
    const report = s.finish();
    this.state.history = this.state.history.filter((h) => h.day !== report.day);
    this.state.history.push(report);
    this.state.phase = 'evening';
    return report;
  }

  /** Sleep: pay the night, recover, maybe end the run; otherwise advance to the next morning. */
  sleep(budget?: BudgetChoice): NightReport {
    // The household runs itself; a test (or a story) may still hand it a budget of its own.
    const b = budget ?? householdBudget(this.state, this.state.budget.extras);
    this.state.budget = b;
    const report = applyNight(this.state, b, (m, d, why) => this.adjust(m, d, why));
    // Budget extras are one-off purchases.
    this.state.budget = { ...this.state.budget, extras: [] };
    if (report.gameOver) return report;
    this.state.pocketed = [];
    this.state.day += 1;
    this.state.phase = 'morning';
    this.shift = null;
    this.bus.emit('day.ended', { day: report.day });
    return report;
  }

  /** After the reunion: a year later, Remembrance Day, the Reunion Registry (day 37). */
  beginEpilogue(): void {
    this.state.day = EPILOGUE_DAY;
    this.state.phase = 'morning';
    this.shift = null;
    this.setFlag('epilogue', true);
    this.state.meters.scrutiny = 0;
    this.state.meters.fatigue = 10;
    this.state.meters.health = Math.max(this.state.meters.health, 70);
    this.plans.delete(EPILOGUE_DAY);
  }

  gameOver(): GameOverReason | null {
    return gameOverReason(this.state);
  }

  /** Dev tools: move to a day and the phase matching a scene; replays unlocks up to that day. */
  debugJumpToDay(day: number, scene: string): void {
    this.state.day = Math.max(1, Math.min(EPILOGUE_DAY, day));
    for (let d = 1; d <= this.state.day; d++) {
      const s = this.content.days.get(d);
      if (s) this.unlock(s.unlock);
    }
    const phaseByScene: Record<string, GameState['phase']> = {
      Cemetery: 'prologue',
      Home: 'morning',
      Commute: 'morning',
      Desk: 'shift',
      Evening: 'evening',
      Pinboard: 'evening',
      Archive: 'evening',
      Infiltration: 'resolution',
      Reunion: 'reunion',
      Epilogue: 'epilogue',
      Credits: 'credits',
    };
    this.state.phase = phaseByScene[scene] ?? this.state.phase;
    this.plans.clear();
  }
}
