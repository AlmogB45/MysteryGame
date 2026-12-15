/**
 * StoryDirector: builds each day's plan from the authored day script plus procedural generation.
 */
import { activeArcs, arcBeat } from './innerLife';
import { TUNING } from '../tuning';
import { Rng } from '../rng/rng';
import type { Content } from '../../content/loader';
import type { AuthoredCase, AuthoredDoc, DayScript, GameEvent, Headline, Poster, Vignette } from '../../content/schemas';
import { evalCondition, type ConditionEnv } from '../conditions';
import { activeRules } from '../rules/rules';
import { render, type TemplateContext } from '../../content/template';
import { dayToDate, formatOfficial, isSunday, type GameDate } from '../calendar/calendar';
import type { Population } from '../population/types';
import { analyzeCase, recordValue, type AnalysisContext } from '../cases/analyze';
import { CaseGenerator, permitForLegacy } from '../cases/generate';
import { docId, portraitFor } from '../cases/docs';
import type { Case, Doc, FormCode, Petitioner, Stamp } from '../cases/types';
import type { LedgerView } from '../ledger/ledger';

export interface DayPlan {
  day: number;
  date: GameDate;
  script: DayScript | null;
  rest: boolean;
  quota: number;
  cases: Case[];
  weather: DayScript['weather'];
  event: GameEvent | null;
  /** The front page; `feature` is the world's story running under the day's own headline. */
  newspaper: Headline & { stories: string[]; feature?: { headline: string; sub?: string; body: string[] } };
  posters: Poster[];
  radio: string;
  mail: string[];
  shiftStart: number;
  shiftEnd: number;
  deskDocs: Doc[];
}

/** Quotas scale down to 3–5: time to think. */
export function scaledQuota(q: number): number {
  if (q <= 4) return q; // the first, teaching days keep their quota
  return Math.min(TUNING.days.maxQuota, Math.max(TUNING.days.minQuota, Math.round(q * TUNING.days.caseFactor)));
}

const BASE_POSTERS = ['ledger-is-law', 'coal', 'murmur', 'provision', 'rise'];

/**
 * Citizens whose records this desk changed in the last fortnight: they don't come back to the window
 * straight away with another paper (Gerald Chalk had his name put right twice in five days).
 */
export function recentlyServed(state: { amendments: { by: string; day: number; citizenId: string }[] }, day: number): string[] {
  return state.amendments.filter((a) => a.by === 'player' && day - a.day < 14).map((a) => a.citizenId);
}

export class StoryDirector {
  constructor(
    private content: Content,
    private pop: Population,
    private ledger: () => LedgerView,
    private generator: CaseGenerator,
    private analysisCtx: () => AnalysisContext,
    private templateCtx: () => TemplateContext,
  ) {}

  script(day: number): DayScript | null {
    return this.content.days.get(day) ?? null;
  }

  isRestDay(day: number): boolean {
    return isSunday(dayToDate(day)) && day < 37;
  }

  pickEvent(day: number, seed: string, script: DayScript | null, env: ConditionEnv | null): GameEvent | null {
    if (script?.events.length) return this.content.events.find((e) => e.id === script.events[0]) ?? null;
    if (this.isRestDay(day) || day < 2 || script?.flags.quiet) return null;
    const rng = new Rng(seed).fork(`event${day}`);
    if (!rng.chance(0.42)) return null;
    const eligible = this.content.events.filter((e) => day >= e.minDay && day <= e.maxDay && (!e.if || (env && evalCondition(e.if, env))));
    return eligible.length ? rng.weighted(eligible, (e) => e.weight) : null;
  }

  /**
   * Today's storied petitioners: those whose day it is (`must`), the next part of a series whose last
   * part has been served, then a draw by the act's mix of tones. Each comes once.
   */
  private pickVignettes(day: number, act: number, rng: Rng, env: ConditionEnv, n: number): Vignette[] {
    if (n <= 0) return [];
    const flags = env.state.flags;
    const open = this.content.vignettes.filter(
      (v) => day >= v.days[0] && day <= v.days[1] && !flags[`vig:${v.id}`] && (!v.follows || flags[`vig:${v.follows}`] !== undefined) && (!v.if || evalCondition(v.if, env)),
    );
    // One part of a series a day, and never a part whose person was at the window today already.
    const seen = new Set<string>();
    const pool = open.filter((v) => !v.series || (!seen.has(v.series) && seen.add(v.series)));
    const out: Vignette[] = [];
    const take = (v: Vignette | undefined) => {
      if (!v || out.includes(v) || out.length >= n) return;
      out.push(v);
    };
    for (const v of pool.filter((x) => x.must).sort((a, b) => a.days[0] - b.days[0])) take(v);
    // Round 16: the anomalies always come — some day in their window, and on its last day at the latest.
    for (const v of pool.filter((x) => x.anomaly && !x.must).sort((a, b) => a.days[1] - b.days[1])) if (day >= v.days[1] || rng.chance(0.2)) take(v);
    for (const v of pool.filter((x) => x.follows && !x.must)) if (rng.chance(0.75)) take(v);
    const tones = TUNING.vignettes.tones[Math.min(5, Math.max(1, act))] ?? TUNING.vignettes.tones[1]!;
    for (let tries = 0; tries < 12 && out.length < n; tries++) {
      const rest = pool.filter((v) => !out.includes(v) && !v.must);
      if (!rest.length) break;
      const tone = rng.weighted(Object.entries(tones), ([, w]) => w)[0];
      const of = rest.filter((v) => v.tone === tone);
      take(rng.weighted(of.length ? of : rest, (v) => v.weight));
    }
    return out;
  }

  plan(day: number, seed: string, act: number, env: ConditionEnv | null = null): DayPlan {
    const date = dayToDate(day);
    const script = this.script(day);
    const rest = this.isRestDay(day) || !!script?.noShift;
    const rng = new Rng(seed).fork(`day${day}`);
    const event = this.pickEvent(day, seed, script, env);
    const mods = event?.shift ?? {};
    const cases: Case[] = [];
    if (!rest) {
      const authored = [...(script?.cases ?? [])].sort((a, b) => (a.order ?? 99) - (b.order ?? 99));
      // Round 2: fewer, deeper cases (docs/DESK_REDESIGN.md §7).
      const nProc = Math.max(1, Math.round((script ? script.procedural : 5 + Math.min(4, act)) * TUNING.days.caseFactor) - (mods.fewerPetitioners ?? 0));
      const proc: Case[] = [];
      // Nobody comes to the window twice in a day (one Rowan Leell had two certificates that disagreed).
      const avoid = new Set<string>(env ? recentlyServed(env.state, day) : []);
      const made = (c: Case): Case => {
        for (const id of Object.values(c.people ?? {})) if (id) avoid.add(id);
        if (c.subjectId) avoid.add(c.subjectId);
        return c;
      };
      for (let i = 0; i < nProc; i++) proc.push(made(this.generator.generate(rng.fork(`proc${i}`), day, act, { avoid })));
      // Some of the day's people come with a story of their own (Round 8).
      if (env && proc.length) {
        const vr = rng.fork('vignettes');
        const chosen = this.pickVignettes(day, act, vr, env, Math.min(proc.length, day === 1 ? TUNING.vignettes.perDay.first : act === 1 ? TUNING.vignettes.perDay.act1 : TUNING.vignettes.perDay.later));
        chosen.forEach((v, k) => {
          const back = v.series ? env.state.flags[`vigwho:${v.series}`] : undefined;
          const subjectId = typeof back === 'string' && this.pop.byId.has(back) ? back : undefined;
          const r2 = vr.fork(v.id);
          const c = this.generator.generate(r2, day, act, { form: v.form, outcome: v.outcome, error: v.error, district: subjectId ? undefined : v.district, values: v.values, age: subjectId ? undefined : v.age, sex: subjectId ? undefined : v.sex, subjectId, avoid });
          // Couldn't be built as written: an ordinary petitioner keeps the place.
          if (c.form !== v.form || (v.outcome && c.intent.outcome !== v.outcome) || (v.error && c.intent.error !== v.error)) return;
          this.generator.applyVignette(c, v, r2);
          const pos = Math.min(proc.length - 1, Math.floor(((k + 0.5) * proc.length) / chosen.length));
          proc[pos] = made(c);
        });
      }
      // Everyday business is a booklet and a permit (Round 7): an event that sends more of an old form
      // sends the permit that business needs now (deaths: families coming to visit).
      const permit = (f: FormCode | undefined, r: Rng) => permitForLegacy(f, r, day);
      for (let i = 0; i < (mods.extraDeaths ?? 0); i++) proc.splice(1 + i * 2, 0, made(this.generator.generate(rng.fork(`death${i}`), day, act, { form: permit('D-1', rng.fork(`deathf${i}`)), avoid })));
      if (mods.extraForm) for (let i = 0; i < (mods.extraCount ?? 1); i++) proc.splice(2 + i * 2, 0, made(this.generator.generate(rng.fork(`extra${i}`), day, act, { form: permit(mods.extraForm, rng.fork(`extraf${i}`)), avoid })));
      // Ongoing world events send their own people to the window (a flood, a strike, an election).
      for (const arc of activeArcs(this.content, day))
        arc.extraCases.forEach((x, k) => {
          for (let i = 0; i < x.count; i++) proc.splice(1 + ((k + i) % Math.max(1, proc.length)), 0, made(this.generator.generate(rng.fork(`arc:${arc.id}:${k}:${i}`), day, act, { form: permit(x.form, rng.fork(`arcf:${arc.id}:${k}:${i}`)), district: x.district, avoid })));
        });
      // Interleave: authored cases keep their `order` position; procedural fill the rest.
      const slots: (Case | null)[] = Array(authored.length + proc.length).fill(null);
      for (const a of authored) {
        const c = this.instantiate(a, day, rng.fork(a.id), act);
        let pos = a.order !== undefined ? Math.max(0, Math.min(slots.length - 1, a.order - 1)) : slots.indexOf(null);
        while (slots[pos] !== null && pos < slots.length - 1) pos++;
        if (slots[pos] !== null) pos = slots.indexOf(null);
        slots[pos] = c;
      }
      let pi = 0;
      for (let i = 0; i < slots.length; i++) if (slots[i] === null) slots[i] = proc[pi++] ?? null;
      for (const s of slots) if (s) cases.push(s);
    }
    const paperRng = rng.fork('paper');
    const fallback = this.content.headlines.length ? paperRng.pick(this.content.headlines) : { paper: 'The Ostrel Lamp', headline: 'NOTHING MUCH HAPPENED', sub: '' };
    // Front page: the day's own, an event's, or a random one; filler paragraphs from the stories pool.
    // In-brief items walk one shuffle of the pool per save, two a day, so the same brief doesn't come
    // round again within a fortnight (a crossword prize was won by Mrs Hale of Varrow twice in a week).
    const pool = new Rng(seed).fork('news-briefs').shuffle([...this.content.newsStories]);
    const filler = pool.length ? [0, 1].map((k) => pool[(day * 2 + k) % pool.length]!) : [];
    const arcs = activeArcs(this.content, day);
    const arcPaper = arcs.map((a) => arcBeat(a.headlines, a, day)).find(Boolean);
    // The world's news runs as a second story under the day's own headline (or leads, on a quiet day).
    const feature = arcPaper && script?.newspaper ? { headline: arcPaper.headline, sub: arcPaper.sub || undefined, body: arcPaper.stories ?? [] } : undefined;
    const newspaper = script?.newspaper ? { ...script.newspaper, feature, stories: [...(script.newspaper.stories ?? []), ...filler].slice(0, Math.max(3, (script.newspaper.stories ?? []).length + 1)) } : arcPaper ? { ...arcPaper, stories: [...(arcPaper.stories ?? []), ...filler].slice(0, 3) } : (event?.newspaper ? { ...event.newspaper, stories: filler } : { ...fallback, stories: [...(fallback.stories ?? []), ...filler].slice(0, 3) });
    const posterIds = [...(script?.posters ?? []), ...arcs.flatMap((a) => a.posters), ...(event?.poster ? [event.poster] : []), ...rng.fork('posters').shuffle(BASE_POSTERS)];
    const posters = [...new Set(posterIds)].slice(0, 3).map((id) => this.content.posters.get(id)).filter((p): p is Poster => !!p);
    const arcRadio = arcs.map((a) => arcBeat(a.radio, a, day)).find(Boolean);
    const own = script?.radio ?? event?.radio;
    const radio = [own, arcRadio].filter(Boolean).join(' ') || (this.content.radioLines.length ? rng.fork('radio').pick(this.content.radioLines) : '');
    return {
      day,
      date,
      script,
      rest,
      quota: Math.max(1, Math.min(scaledQuota(script?.quota ?? 5 + act) + (mods.quotaDelta ?? 0), cases.length)),
      cases,
      weather: event?.weather ?? script?.weather ?? rng.pick(['rain', 'drizzle', 'fog', 'clear'] as const),
      event,
      newspaper: { ...newspaper, stories: newspaper.stories ?? [] },
      posters,
      radio,
      // Mail entries may be conditional: "coyle.thanks if flag:coyleReferred".
      mail: script?.mail?.length
        ? script.mail
            .map((m) => m.split(' if '))
            .filter(([, cond]) => !cond || (env ? evalCondition(cond, env) : false))
            .map(([id]) => (id as string).trim())
        : this.randomMail(day, rng.fork('mail'), env),
      shiftStart: 8 * 60 + (mods.lateStartMinutes ?? 0),
      shiftEnd: script?.shiftEnd ?? TUNING.shift.endMinute,
      deskDocs: [
        ...(script?.deskDocs ?? []).map((d) => ({ ...this.buildDoc(d, date), reference: true, persistent: true })),
        // A letter for the Deputy Registrar (Round 16), on its days, until it has gone in the tray or been opened.
        ...this.trayLetterDocs(day, env),
        // The day's circular (Round 14), where the day has no memo of its own.
        ...(!script?.deskDocs?.length && this.content.circulars.get(day) ? [this.circular(day, date)] : []),
        // Round 17: each notice in force, as a slip to read and pin on the office wall.
        ...this.noticeDocs(day),
      ],
    };
  }

  /** Now and then, ordinary post: circulars, a postcard, something for the wrong flat. */
  private randomMail(day: number, rng: Rng, env: ConditionEnv | null): string[] {
    if (day < 2 || !rng.chance(0.35)) return [];
    const have = new Set(env?.state.collections ?? []);
    const pool = [...this.content.letters.values()].filter((l) => l.pool && day >= l.minDay && day <= l.maxDay && !have.has(`mail:${l.id}`) && (!l.if || (env && evalCondition(l.if, env))));
    return pool.length ? [rng.pick(pool).id] : [];
  }

  /** Extra procedural case when the queue runs dry before the bell. */
  extraCase(day: number, seed: string, act: number, n: number, avoid?: ReadonlySet<string>): Case {
    return this.generator.generate(new Rng(seed).fork(`day${day}/extra${n}`), day, act, { avoid });
  }

  /** Resolve `@today`, `@ledger:id.attr` and family name tokens in authored strings. */
  resolveValue(v: string, today: GameDate): string {
    let out = v.replace(/@today/g, formatOfficial(today));
    out = out.replace(/@ledger:([\w-]+)\.(\w+)/g, (_, id: string, attr: string) => {
      const r = this.ledger().civic(id);
      return r ? (recordValue(r, attr) ?? '') : '';
    });
    out = out.replace(/@heron:([\w-]+)\.(\w+)/g, (_, id: string, attr: string) => {
      const r = this.ledger().heron(id);
      return r ? (recordValue(r, attr) ?? '') : '';
    });
    return out.includes('{') ? render(out, this.templateCtx()) : out;
  }

  private trayLetterDocs(day: number, env: ConditionEnv | null): Doc[] {
    const l = this.content.trayLetters.find((x) => day >= x.days[0] && day <= x.days[1] && !env?.state.flags[`tray:${x.id}`]);
    return l ? [{ id: `tray-${l.id}`, type: 'tray_letter', title: 'Deputy Registrar', roles: {}, values: {}, body: 'H. Oske. By hand.', stamps: [], reference: true, persistent: true }] : [];
  }

  /** The notices in force today, each a slip (Round 17, D-087): its card's words, what it means, who sent it. */
  private noticeDocs(day: number): Doc[] {
    return activeRules(this.content, day)
      .filter((r) => r.pin)
      .map((r) => ({
        id: `notice-${r.id}`,
        type: 'notice',
        title: r.pin,
        roles: {},
        values: {},
        // Round 18 (D-093): one instruction — who it is about, what to do — and its word stamped across it.
        body: `NOTICE — ${r.title}

WHO: ${r.who ?? ''}
DO: ${r.do ?? r.short ?? ''}${r.memo ? `

— ${r.memo.author}, ${r.memo.date}` : ''}`,
        ...(r.verb ? { verb: r.verb } : {}),
        stamps: [],
        reference: true,
        persistent: true,
      }));
  }

  /** The day's circular, a slip of the Office's business on the desk (Round 14). */
  private circular(day: number, today: GameDate): Doc {
    const c = this.content.circulars.get(day)!;
    return { id: `circ-${day}`, type: 'circular', title: this.resolveValue(c.title, today), roles: {}, values: {}, body: this.resolveValue(c.body, today), stamps: [], reference: true, persistent: true };
  }

  private buildDoc(d: AuthoredDoc, today: GameDate): Doc {
    const values: Record<string, string> = {};
    for (const [k, v] of Object.entries(d.values)) values[k] = this.resolveValue(v, today);
    const doc: Doc = {
      id: d.id ?? docId('a'),
      type: d.type,
      title: d.title ? this.resolveValue(d.title, today) : undefined,
      roles: d.roles,
      values,
      revision: d.revision,
      sealed: d.sealed,
      body: d.body ? this.resolveValue(d.body, today) : undefined,
      uv: d.uv?.map((u) => ({ ...u, text: this.resolveValue(u.text, today) })),
      watermark: d.watermark,
      overwritten: d.overwritten,
      carbon: d.carbon ? this.resolveValue(d.carbon, today) : undefined,
      ink: d.ink,
      typeface: d.typeface,
      signature: d.signature ? { name: this.resolveValue(d.signature.name, today), hand: d.signature.hand } : undefined,
      entities: d.entities,
      image: d.image,
      beat: d.beat,
      beatOn: d.beatOn,
      imageOverlay: d.imageOverlay?.map((o) => ({ ...o, text: this.resolveValue(o.text, today) })),
      noteTitle: d.noteTitle ? this.resolveValue(d.noteTitle, today) : undefined,
      reference: d.reference,
      pocket: d.pocket,
      stamps: [],
    };
    if (d.type === 'id_booklet' && d.roles.subject) {
      const cit = this.pop.byId.get(d.roles.subject);
      if (cit) doc.photo = portraitFor(cit, today);
    }
    return doc;
  }

  instantiate(a: AuthoredCase, day: number, rng: Rng, act: number): Case {
    const today = dayToDate(day);
    let c: Case;
    if (a.docs) {
      const people = { ...(a.people ?? {}) };
      if (a.subject && !people.subject) people.subject = a.subject;
      const docs = a.docs.map((d) => this.buildDoc(d, today));
      c = {
        id: a.id,
        day,
        form: a.form,
        subjectId: a.subject ?? people.subject ?? Object.values(people)[0] ?? '',
        people,
        docs,
        petitioner: null,
        expected: [],
        issues: [],
        tags: {},
        authored: a.id,
        tutorial: [],
        onStamp: {},
        ledgerKeys: Object.values(people).map((p) => `civic:${p}`),
        intent: { outcome: (a.outcome ?? 'APPROVE') as Stamp, error: a.error ?? null },
      };
    } else {
      c = this.generator.generate(rng, day, act, {
        form: a.form,
        outcome: a.outcome as Stamp | undefined,
        error: a.error ?? undefined,
        district: a.district,
        subjectId: a.subject,
        petitioner: a.petitioner !== false,
      });
      c.id = a.id;
      c.authored = a.id;
    }
    for (const d of a.extraDocs ?? []) c.docs.push(this.buildDoc(d, today));
    // Petitioner: authored overrides on top of generated/portrait defaults.
    if (a.petitioner !== false) {
      // The face at the window is whoever came: the applicant when someone applies for another
      // (Moira Rook for her drowned husband), otherwise the subject.
      const faceId = (c.people as Record<string, string | undefined>).applicant ?? c.subjectId;
      const who = this.pop.byId.get(faceId);
      const base: Petitioner =
        c.petitioner ??
        ({
          citizenId: faceId,
          portrait: who ? portraitFor(who, today) : { head: 0, eyes: 0, mouth: 0, hair: 0, extra: 0, clothes: 0 },
          name: who ? `${who.given} ${who.surname}` : 'Petitioner',
          greet: '',
          purpose: '',
          ask: [],
          after: {},
        } as Petitioner);
      const p = a.petitioner || {};
      c.petitioner = {
        ...base,
        portraitKey: p.portrait ?? base.portraitKey,
        name: p.name ? this.resolveValue(p.name, today) : base.name,
        greet: p.greet ? this.resolveValue(p.greet, today) : base.greet,
        purpose: p.purpose ? this.resolveValue(p.purpose, today) : base.purpose,
        ask: p.ask ? p.ask.map((x) => this.resolveValue(x, today)) : base.ask,
        after: { ...base.after, ...Object.fromEntries(Object.entries(p.after ?? {}).map(([k, v]) => [k, this.resolveValue(v, today)])) },
        bribe: p.bribe,
      };
      // A character drawn by hand at the window is drawn by hand in their own booklet too; the assembled
      // face of the same citizen looked like somebody else (Dorran Fisk, day 22).
      const key = c.petitioner.portraitKey;
      if (key) for (const d of c.docs) if (d.type === 'id_booklet' && d.photo && !d.photoOf && d.roles?.subject === c.petitioner.citizenId) d.photoKey = key;
    } else c.petitioner = null;
    c.tutorial = a.tutorial.map((t) => this.resolveValue(t, today));
    c.onStamp = a.onStamp as Case['onStamp'];
    c.anyFindingCounts = a.anyFindingCounts;
    c.learn = a.learn;
    const an = analyzeCase(c, this.analysisCtx());
    c.issues = an.issues;
    if (a.correction) {
      // The authored correction leads: it is what the story case is about.
      const k = a.correction;
      const clerical = (a.expected ?? an.expected).includes('AMEND');
      c.issues = [
        { kind: clerical ? 'clerical' : 'identity', severity: clerical ? 'clerical' : 'substantive', refs: [k.field], text: this.resolveValue(k.text, today), wrong: k.field, alsoWrong: k.also, truth: k.truth === null ? null : this.resolveValue(k.truth, today), truthAttr: k.truthAttr, orNone: k.orNone || undefined, sources: k.sources },
        ...c.issues,
      ];
    }
    c.expected = (a.expected as Stamp[] | undefined) ?? an.expected;
    c.tags = { ...an.tags, ...((a.tags ?? {}) as Case['tags']) };
    return c;
  }
}
