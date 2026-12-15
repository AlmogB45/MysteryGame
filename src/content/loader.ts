/**
 * Builds the validated content registry from raw YAML file texts.
 * Pure: the browser (import.meta.glob), Vitest and Node tools all call `buildContent(files)`.
 */
import { parse as parseYaml } from 'yaml';
import { ContentFileSchema, type CitizenDef, type ContentFile, type DocType, type Rule, type PetitionerLines, type Personality, type Vignette, type NightContent, type CoinLines, type Surprise, type Tutorial, type Thought, type JournalDay, type JournalNote, type Memory, type Dream, type LetterParts, type Arc, type StreetLine, type Broadcast, type Aside, type KioskLine, type HomeObject, type Circular, type HelpHint, type TrayLetter, type Doomsayer, type Reactions, REACTION_OUTCOMES, TONES, type Incidents, INCIDENT_KINDS, INCIDENT_RESPONSES, type Dialogue, type DayScript, type Speaker, type Letter, type Poster, type Headline, type GameEvent, type FeedGrammar, type AuthoredPost, type Entity, type Chapter, type ArchiveSection, type Card, type TubeItem, type MapEdition, type Hand, type Song, type District, type FamilyNames, type PopulationNames } from './schemas';
import { validateTemplate } from './template';

export interface Content {
  familyNames: FamilyNames;
  populationNames: PopulationNames;
  districts: District[];
  districtById: Map<string, District>;
  strings: Record<string, string>;
  citizens: CitizenDef[];
  citizenById: Map<string, CitizenDef>;
  docTypes: DocType[];
  docTypeById: Map<string, DocType>;
  rules: Rule[];
  ruleById: Map<string, Rule>;
  petitionerLines: PetitionerLines;
  dialogues: Map<string, Dialogue>;
  days: Map<number, DayScript>;
  speakers: Map<string, Speaker>;
  letters: Map<string, Letter>;
  posters: Map<string, Poster>;
  radioLines: string[];
  newsStories: string[];
  headlines: Headline[];
  events: GameEvent[];
  feedGrammar: FeedGrammar;
  posts: AuthoredPost[];
  entities: Map<string, Entity>;
  chapters: Chapter[];
  archive: ArchiveSection[];
  cardById: Map<string, Card>;
  cardByRef: Map<string, Card>;
  tubeItems: TubeItem[];
  maps: MapEdition[];
  hands: Map<string, Hand>;
  songs: Map<string, Song>;
  personalities: Personality[];
  vignettes: Vignette[];
  /** The Customs House after hours (null: none authored). */
  night: NightContent | null;
  coinLines: CoinLines;
  surprises: Surprise[];
  tutorials: Map<string, Tutorial>;
  thoughts: Thought[];
  journal: Map<number, JournalDay>;
  journalNotes: JournalNote[];
  memories: Memory[];
  dreams: Dream[];
  letterParts: LetterParts;
  arcs: Arc[];
  streetLines: StreetLine[];
  broadcasts: Broadcast[];
  /** Round 11: his thoughts away from the desk; the kiosk keeper's lines; the things in the flat. */
  asides: Aside[];
  kiosk: KioskLine[];
  homeObjects: Map<string, HomeObject>;
  /** Round 14: the day's circular on the desk, by day. */
  circulars: Map<number, Circular>;
  /** Round 14: the Help button's hints, by assertion id (or `start`). */
  help: Map<string, HelpHint>;
  /** Round 16: letters in the Deputy Registrar's tray; the street preacher's lines by day. */
  trayLetters: TrayLetter[];
  doomsayers: Map<number, Doomsayer>;
  /** Round 13: how people take the verdict. */
  reactions: Reactions;
  /** Round 17: trouble at the window (content/dialogue/incidents.yaml). */
  incidents: Incidents;
}

export class ContentError extends Error {
  constructor(public problems: string[]) {
    super(`Content invalid:\n  - ${problems.join('\n  - ')}`);
  }
}

type Merged = { [K in keyof ContentFile]-?: NonNullable<ContentFile[K]> };

/** Parse + schema-validate every file, merge collections. Collects all problems before throwing. */
export function parseFiles(files: Record<string, string>): { merged: Partial<Merged>; problems: string[] } {
  const problems: string[] = [];
  const merged: Record<string, unknown> = {};
  const paths = Object.keys(files).sort();
  for (const path of paths) {
    let data: unknown;
    try {
      data = parseYaml(files[path] as string);
    } catch (e) {
      problems.push(`${path}: YAML error: ${e instanceof Error ? e.message : String(e)}`);
      continue;
    }
    if (data === null || data === undefined) continue;
    const res = ContentFileSchema.safeParse(data);
    if (!res.success) {
      for (const issue of res.error.issues) {
        problems.push(`${path}: ${issue.path.join('.') || '(root)'}: ${issue.message}`);
      }
      continue;
    }
    for (const [key, value] of Object.entries(res.data)) {
      if (value === undefined) continue;
      const prev = merged[key];
      if (Array.isArray(value)) {
        merged[key] = Array.isArray(prev) ? [...prev, ...value] : [...value];
      } else if (prev && typeof prev === 'object' && typeof value === 'object') {
        merged[key] = { ...(prev as object), ...(value as object) };
      } else {
        merged[key] = value;
      }
    }
  }
  return { merged: merged as Partial<Merged>, problems };
}

function checkUnique<T>(items: T[], id: (t: T) => string, label: string, problems: string[]): void {
  const seen = new Set<string>();
  for (const it of items) {
    const k = id(it);
    if (seen.has(k)) problems.push(`Duplicate ${label} id "${k}"`);
    seen.add(k);
  }
}

/** Walk any value and validate every string as a template. */
export function collectTemplateProblems(value: unknown, where: string, problems: string[]): void {
  if (typeof value === 'string') {
    if (value.includes('{')) {
      for (const p of validateTemplate(value)) problems.push(`${where}: ${p}`);
    }
  } else if (Array.isArray(value)) {
    value.forEach((v, i) => collectTemplateProblems(v, `${where}[${i}]`, problems));
  } else if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) collectTemplateProblems(v, `${where}.${k}`, problems);
  }
}

export function buildContent(files: Record<string, string>): Content {
  const { merged, problems } = parseFiles(files);
  if (!merged.familyNames) problems.push('Missing familyNames');
  if (!merged.populationNames) problems.push('Missing populationNames');
  const districts = merged.districts ?? [];
  if (districts.length === 0) problems.push('Missing districts');
  checkUnique(districts, (d) => d.id, 'district', problems);
  const citizens = merged.citizens ?? [];
  checkUnique(citizens, (c) => c.id, 'citizen', problems);
  checkUnique(citizens, (c) => c.ledgerNo, 'citizen ledgerNo', problems);
  const citizenIds = new Set(citizens.map((c) => c.id));
  for (const c of citizens) {
    if (!districts.some((d) => d.id === c.district)) problems.push(`citizen ${c.id}: unknown district ${c.district}`);
    if (c.spouse && !citizenIds.has(c.spouse)) problems.push(`citizen ${c.id}: unknown spouse ${c.spouse}`);
    for (const p of c.parents) if (!citizenIds.has(p)) problems.push(`citizen ${c.id}: unknown parent ${p}`);
  }

  const docTypes = merged.docTypes ?? [];
  checkUnique(docTypes, (d) => d.id, 'docType', problems);
  const rules = merged.rules ?? [];
  checkUnique(rules, (r) => r.id, 'rule', problems);
  const docTypeIds = new Set(docTypes.map((d) => d.id));
  for (const r of rules) {
    for (const [form, docs] of Object.entries(r.requires)) for (const d of docs) if (!docTypeIds.has(d)) problems.push(`rule ${r.id}: requires unknown docType ${d} for ${form}`);
    if (r.until !== undefined && r.until < r.from) problems.push(`rule ${r.id}: until < from`);
    // Round 18: a notice's demand, tray and look-up name real districts and papers.
    for (const m of [r.demand, r.tray, r.lookup]) if (m?.district && !districts.some((d) => d.id === m.district)) problems.push(`rule ${r.id}: unknown district ${m.district}`);
    if (r.demand && !docTypeIds.has(r.demand.paper)) problems.push(`rule ${r.id}: demands unknown docType ${r.demand.paper}`);
    if (r.pin && (!r.who || !r.do || !r.verb)) problems.push(`rule ${r.id}: a pinned notice needs who, do and verb`);
    if (r.bar) {
      if (!['L-12', 'R-3', 'D-1', 'P-4', 'Q-9', 'M-7', 'RP', 'WP', 'VP', 'PP'].includes(r.bar.form)) problems.push(`rule ${r.id}: bar on unknown form ${r.bar.form}`);
      if (r.bar.district && !districts.some((d) => d.id === r.bar?.district)) problems.push(`rule ${r.id}: bar on unknown district ${r.bar.district}`);
      if (r.bar.born[1] < r.bar.born[0]) problems.push(`rule ${r.id}: bar years run backwards`);
    }
  }

  const dialogues = merged.dialogues ?? [];
  checkUnique(dialogues, (d) => d.id, 'dialogue', problems);
  const dialogueIds = new Set(dialogues.map((d) => d.id));
  const days = merged.days ?? [];
  checkUnique(days, (d) => String(d.day), 'day', problems);
  const caseIds: string[] = [];
  for (const d of days) {
    for (const c of d.cases) caseIds.push(c.id);
    for (const call of d.calls) if (!dialogueIds.has(call.dialogue)) problems.push(`day ${d.day}: call ${call.id} uses unknown dialogue ${call.dialogue}`);
    for (const key of ['shiftIntro', 'shiftOutro'] as const) {
      const v = d[key];
      if (v && !dialogueIds.has(v)) problems.push(`day ${d.day}: ${key} unknown dialogue ${v}`);
    }
    for (const m of [...d.morning, ...d.evening]) if (!dialogueIds.has(m)) problems.push(`day ${d.day}: unknown dialogue ${m}`);
    for (const c of d.cases) {
      for (const doc of [...(c.docs ?? []), ...(c.extraDocs ?? [])]) if (!docTypeIds.has(doc.type)) problems.push(`case ${c.id}: unknown docType ${doc.type}`);
      if (c.subject && !citizenIds.has(c.subject) && !c.subject.startsWith('player')) problems.push(`case ${c.id}: unknown subject ${c.subject}`);
      for (const eff of Object.values(c.onStamp)) if (eff.call && !dialogueIds.has(eff.call)) problems.push(`case ${c.id}: onStamp call unknown dialogue ${eff.call}`);
    }
  }
  checkUnique(caseIds, (x) => x, 'case', problems);
  const speakers = merged.speakers ?? [];
  const speakerIds = new Set(speakers.map((s) => s.id));
  for (const dl of dialogues) for (const ln of dl.lines) if (!speakerIds.has(ln.who)) problems.push(`dialogue ${dl.id}: unknown speaker ${ln.who}`);
  const letters = merged.letters ?? [];
  checkUnique(letters, (l) => l.id, 'letter', problems);
  const letterIds = new Set(letters.map((l) => l.id));
  const posters = merged.posters ?? [];
  checkUnique(posters, (p) => p.id, 'poster', problems);
  const posterIds = new Set(posters.map((p) => p.id));
  const events = merged.events ?? [];
  checkUnique(events, (e) => e.id, 'event', problems);
  for (const d of days) {
    for (const m of d.mail) if (!letterIds.has(m.split(' if ')[0]!.trim())) problems.push(`day ${d.day}: unknown mail ${m}`);
    for (const p of d.posters) if (!posterIds.has(p)) problems.push(`day ${d.day}: unknown poster ${p}`);
    for (const e of d.events) if (!events.some((x) => x.id === e)) problems.push(`day ${d.day}: unknown event ${e}`);
  }
  for (const e of events) if (e.poster && !posterIds.has(e.poster)) problems.push(`event ${e.id}: unknown poster ${e.poster}`);
  const posts = merged.posts ?? [];
  checkUnique(posts, (p) => p.id, 'post', problems);
  for (const p of posts) if (!districts.some((d) => d.id === p.district)) problems.push(`post ${p.id}: unknown district ${p.district}`);
  // ---- knowledge & deduction
  const entities = merged.entities ?? [];
  checkUnique(entities, (e) => e.id, 'entity', problems);
  const entityIds = new Set(entities.map((e) => e.id));
  const chapters = merged.chapters ?? [];
  checkUnique(chapters, (c) => c.id, 'chapter', problems);
  checkUnique(chapters.flatMap((c) => c.assertions), (a) => a.id, 'assertion', problems);
  for (const ch of chapters)
    for (const a of ch.assertions) {
      const n = (a.text.match(/\[\d\]/g) ?? []).length;
      if (n !== a.slots.length) problems.push(`assertion ${a.id}: ${n} blanks but ${a.slots.length} slots`);
      for (const sl of a.slots) {
        const e = entities.find((x) => x.id === sl.answer);
        if (!e) problems.push(`assertion ${a.id}: unknown answer entity ${sl.answer}`);
        else if (e.type !== sl.type) problems.push(`assertion ${a.id}: answer ${sl.answer} is a ${e.type}, slot wants ${sl.type}`);
      }
    }
  const archive = merged.archive?.sections ?? [];
  const cards = archive.flatMap((s) => s.drawers.flatMap((d) => d.cards));
  checkUnique(cards, (c) => c.id, 'card', problems);
  checkUnique(cards, (c) => c.ref, 'card ref', problems);
  const tubeItems = merged.tubeItems ?? [];
  checkUnique(tubeItems, (t) => t.id, 'tube item', problems);
  const maps = merged.maps ?? [];
  checkUnique(maps, (m) => m.id, 'map', problems);
  const hands = merged.hands ?? [];
  checkUnique(hands, (h) => h.id, 'hand', problems);
  // Every learnable entity id referenced anywhere must exist in the catalogue.
  const learnRefs: [string, string][] = [];
  for (const l of merged.letters ?? []) for (const e of l.learn) learnRefs.push([`letter ${l.id}`, e]);
  for (const p of merged.posts ?? []) for (const e of p.clue) learnRefs.push([`post ${p.id}`, e]);
  for (const c of cards) for (const e of c.learn) learnRefs.push([`card ${c.id}`, e]);
  for (const t of tubeItems) for (const e of t.learn) learnRefs.push([`tube ${t.id}`, e]);
  for (const m of maps) for (const f of m.features) for (const e of f.learn) learnRefs.push([`map ${m.id}`, e]);
  const songs = merged.songs ?? [];
  checkUnique(songs, (x) => x.id, 'song', problems);
  for (const so of songs) for (const e of so.learn) learnRefs.push([`song ${so.id}`, e]);
  for (const [where, e] of learnRefs) if (!entityIds.has(e)) problems.push(`${where}: unknown entity ${e}`);
  for (const d of days) for (const t of d.tube) if (!tubeItems.some((x) => x.id === t.item)) problems.push(`day ${d.day}: unknown tube item ${t.item}`);
  // Paper ids are used in references like `<paperId>.<field>`: no dots in them.
  for (const d of days)
    for (const c of d.cases)
      for (const doc of [...(c.docs ?? []), ...(c.extraDocs ?? []), ...d.deskDocs]) if (doc.id?.includes('.')) problems.push(`day ${d.day} ${c.id}: paper id "${doc.id}" must not contain a dot`);
  for (const d of days)
    for (const c of d.cases)
      if (c.correction) {
        const ids = new Set([...(c.docs ?? []), ...(c.extraDocs ?? []), ...d.deskDocs].map((x) => x.id).filter(Boolean));
        const paper = c.correction.field.split('.')[0] as string;
        if (!ids.has(paper)) problems.push(`case ${c.id}: correction field ${c.correction.field} names no paper of the case`);
        for (const src of c.correction.sources) if (!/^(ledger:|note:|rule:|calendar$|face$|notice$)/.test(src) && !ids.has(src)) problems.push(`case ${c.id}: correction source ${src} is not a paper of the case`);
      }
  for (const d of days) for (const c of d.cases) for (const e of c.learn) if (!entityIds.has(e)) problems.push(`case ${c.id}: unknown entity ${e}`);
  for (const d of days) for (const doc of d.deskDocs) for (const e of doc.entities ?? []) if (!entityIds.has(e)) problems.push(`day ${d.day} deskDoc: unknown entity ${e}`);
  for (const d of days) for (const c of d.cases) for (const doc of [...(c.docs ?? []), ...(c.extraDocs ?? [])]) for (const e of doc.entities ?? []) if (!entityIds.has(e)) problems.push(`case ${c.id} doc: unknown entity ${e}`);
  for (const t of tubeItems) for (const e of t.doc.entities ?? []) if (!entityIds.has(e)) problems.push(`tube ${t.id} doc: unknown entity ${e}`);

  const grammar = merged.feedGrammar ?? { fills: {}, topics: [], districtWeights: {} };
  for (const t of grammar.topics)
    for (const tpl of t.templates)
      for (const m of tpl.matchAll(/\[(\w+)\]/g)) if (!grammar.fills[m[1] as string]) problems.push(`feed topic ${t.id}: unknown fill [${m[1]}]`);
  for (const dl of dialogues) for (const ch of dl.choices ?? []) if (ch.next && !dialogueIds.has(ch.next)) problems.push(`dialogue ${dl.id}: choice next unknown ${ch.next}`);

  for (const [key, value] of Object.entries(merged)) {
    if (key === 'familyNames' || key === 'populationNames') continue;
    collectTemplateProblems(value, key, problems);
  }

  const personalities = merged.personalities ?? [];
  checkUnique(personalities, (p) => p.id, 'personality', problems);
  const vignettes = merged.vignettes ?? [];
  checkUnique(vignettes, (v) => v.id, 'vignette', problems);
  const vignetteIds = new Set(vignettes.map((v) => v.id));
  for (const v of vignettes) {
    if (v.days[0] > v.days[1]) problems.push(`vignette ${v.id}: days run backwards`);
    // Never before its permit comes to the window (the Handbook has no page for it yet).
    const firstDay: Record<string, number> = { RP: 1, WP: 2, VP: 3, PP: 4 };
    if (v.days[0] < (firstDay[v.form] ?? 1)) problems.push(`vignette ${v.id}: ${v.form} doesn't come to the window before day ${firstDay[v.form]}`);
    if (v.follows && !vignetteIds.has(v.follows)) problems.push(`vignette ${v.id}: follows unknown ${v.follows}`);
    if (v.follows && !v.series) problems.push(`vignette ${v.id}: follows needs a series`);
    if (v.error && !v.outcome) problems.push(`vignette ${v.id}: an error needs its outcome`);
    for (const l of v.learn) if (!entityIds.has(l)) problems.push(`vignette ${v.id}: learns unknown entity ${l}`);
    for (const k of Object.keys(v.after)) if (!['APPROVE', 'AMEND', 'REJECT', 'REFER'].includes(k)) problems.push(`vignette ${v.id}: after.${k} is not a ruling`);
    for (const k of [...Object.keys(v.thought), ...Object.keys(v.onStamp)]) if (!['APPROVE', 'AMEND', 'REJECT', 'REFER', 'any'].includes(k)) problems.push(`vignette ${v.id}: ${k} is not a ruling`);
  }
  const surprises = merged.surprises ?? [];
  checkUnique(surprises, (p) => p.id, 'surprise', problems);
  const tutorials = [...(merged.tutorials ?? [])].sort((a, b) => a.order - b.order);
  checkUnique(tutorials, (p) => p.id, 'tutorial', problems);
  for (const s of surprises) collectTemplateProblems(s, `surprise ${s.id}`, problems);
  for (const s of tutorials) collectTemplateProblems(s, `tutorial ${s.id}`, problems);

  checkUnique(merged.thoughts ?? [], (t) => t.id, 'thought', problems);
  checkUnique(merged.memories ?? [], (t) => t.id, 'memory', problems);
  checkUnique(merged.dreams ?? [], (t) => t.id, 'dream', problems);
  checkUnique(merged.arcs ?? [], (t) => t.id, 'arc', problems);
  for (const a of merged.arcs ?? []) for (const p of a.posters) if (!posterIds.has(p)) problems.push(`arc ${a.id}: unknown poster ${p}`);
  for (const m of merged.memories ?? []) if (!dialogues.some((d) => d.id === m.dialogue)) problems.push(`memory ${m.id}: unknown dialogue ${m.dialogue}`);
  for (const t of merged.thoughts ?? []) if (t.when === 'case' && !t.case) problems.push(`thought ${t.id}: when: case needs a case id`);
  for (const t of merged.thoughts ?? []) if (t.when === 'case' && t.case && !caseIds.includes(t.case)) problems.push(`thought ${t.id}: unknown case ${t.case}`);
  for (const k of ['thoughts', 'journal', 'journalNotes', 'dreams', 'letterParts', 'arcs', 'streetLines', 'broadcasts', 'asides', 'kiosk', 'homeObjects', 'circulars', 'help', 'trayLetters', 'doomsayers'] as const) collectTemplateProblems(merged[k], k, problems);
  // Every outcome has something to say in every tone (a tone left empty would fall silent at the window).
  if (merged.reactions) {
    for (const o of REACTION_OUTCOMES) for (const t of TONES) if ((merged.reactions.byOutcome[o]?.[t]?.length ?? 0) < 2) problems.push(`reactions: ${o}.${t} needs two lines or more`);
    collectTemplateProblems(merged.reactions, 'reactions', problems);
  }
  // Round 17: every incident has two ways to start, and words for every way it can end.
  if (merged.incidents) {
    for (const k of INCIDENT_KINDS) {
      const i = merged.incidents[k];
      if ((i?.start.length ?? 0) < 2) problems.push(`incidents: ${k} needs two start lines or more`);
      // A line marked [m] / [f] is for a man / a woman only: there must be words for both.
      const forSex = (ls: string[], s: 'm' | 'f') => ls.some((l) => !/^\[[mf]\] /.test(l) || l.startsWith(`[${s}] `));
      for (const s of ['m', 'f'] as const) {
        if (!forSex(i?.start ?? [], s)) problems.push(`incidents: ${k} has no start line for [${s}]`);
        for (const r of INCIDENT_RESPONSES[k]) if (!forSex(i?.after[r] ?? [], s)) problems.push(`incidents: ${k} has no line for the response "${r}" [${s}]`);
      }
    }
    collectTemplateProblems(merged.incidents, 'incidents', problems);
  }
  checkUnique(merged.asides ?? [], (a) => a.id, 'aside', problems);
  checkUnique(merged.homeObjects ?? [], (a) => a.id, 'home object', problems);
  checkUnique(merged.circulars ?? [], (a) => String(a.day), 'circular (day)', problems);
  checkUnique(merged.help ?? [], (a) => a.id, 'help hint', problems);
  {
    const ids = new Set((merged.chapters ?? []).flatMap((c) => c.assertions.map((x) => x.id)));
    for (const h of merged.help ?? []) if (h.id !== 'start' && !ids.has(h.id)) problems.push(`help: no assertion "${h.id}"`);
  }
  checkUnique(merged.kiosk ?? [], (k) => `${k.day}:${k.if ?? ''}`, 'kiosk line', problems);
  // The new content's conditions may only name things that exist (a misspelt clue would never fire).
  const condRefs = (where: string, cond: string | undefined) => {
    for (const m of (cond ?? '').matchAll(/knows:([\w.-]+)/g)) if (!entityIds.has(m[1]!)) problems.push(`${where}: knows:${m[1]} is not an entity`);
  };
  for (const a of merged.asides ?? []) condRefs(`aside ${a.id}`, a.if);
  for (const k of merged.kiosk ?? []) {
    condRefs(`kiosk day ${k.day}`, k.if);
    for (const e of k.learn) if (!entityIds.has(e)) problems.push(`kiosk day ${k.day}: unknown entity ${e}`);
  }
  for (const o of merged.homeObjects ?? []) for (const l of o.lines) condRefs(`home object ${o.id}`, l.if);
  for (const n of merged.journalNotes ?? []) condRefs(`journal note ${n.id}`, n.if);

  if (merged.night) checkNight(merged.night, entityIds, new Set((merged.tubeItems ?? []).map((t) => t.id)), problems);

  if (problems.length) throw new ContentError(problems);
  return {
    familyNames: merged.familyNames as FamilyNames,
    populationNames: merged.populationNames as PopulationNames,
    districts,
    districtById: new Map(districts.map((d) => [d.id, d])),
    strings: merged.strings ?? {},
    citizens,
    citizenById: new Map(citizens.map((c) => [c.id, c])),
    docTypes,
    docTypeById: new Map(docTypes.map((d) => [d.id, d])),
    rules,
    ruleById: new Map(rules.map((r) => [r.id, r])),
    petitionerLines: merged.petitionerLines ?? { greet: {}, purpose: {}, ask: {}, after: {}, motive: {}, afterFault: {} },
    dialogues: new Map(dialogues.map((d) => [d.id, d])),
    days: new Map(days.map((d) => [d.day, d])),
    speakers: new Map(speakers.map((s) => [s.id, s])),
    letters: new Map(letters.map((l) => [l.id, l])),
    posters: new Map(posters.map((p) => [p.id, p])),
    radioLines: merged.radioLines ?? [],
    newsStories: merged.newsStories ?? [],
    headlines: merged.headlines ?? [],
    events,
    feedGrammar: grammar,
    posts,
    entities: new Map(entities.map((e) => [e.id, e])),
    chapters,
    archive,
    cardById: new Map(cards.map((c) => [c.id, c])),
    cardByRef: new Map(cards.map((c) => [c.ref.toUpperCase(), c])),
    tubeItems,
    maps,
    hands: new Map(hands.map((h) => [h.id, h])),
    songs: new Map(songs.map((x) => [x.id, x])),
    personalities,
    vignettes,
    night: merged.night ?? null,
    coinLines: merged.coinLines ?? { tip: [], bribe: [] },
    surprises,
    tutorials: new Map(tutorials.map((x) => [x.id, x])),
    thoughts: merged.thoughts ?? [],
    journal: new Map((merged.journal ?? []).map((j) => [j.day, j])),
    journalNotes: merged.journalNotes ?? [],
    memories: merged.memories ?? [],
    dreams: merged.dreams ?? [],
    letterParts: merged.letterParts ?? { openings: [], middles: [], closings: [] },
    arcs: merged.arcs ?? [],
    streetLines: merged.streetLines ?? [],
    broadcasts: merged.broadcasts ?? [],
    asides: merged.asides ?? [],
    kiosk: merged.kiosk ?? [],
    homeObjects: new Map((merged.homeObjects ?? []).map((o) => [o.id, o])),
    circulars: new Map((merged.circulars ?? []).map((o) => [o.day, o])),
    help: new Map((merged.help ?? []).map((o) => [o.id, o])),
    trayLetters: merged.trayLetters ?? [],
    doomsayers: new Map((merged.doomsayers ?? []).map((o) => [o.day, o])),
    reactions: merged.reactions ?? { byOutcome: {}, byFault: {} },
    incidents: merged.incidents ?? {},
  };
}

/** The Customs House after hours: rooms that join, hotspots in rooms that exist, items given before they are needed. */
function checkNight(n: NightContent, entityIds: Set<string>, tubeIds: Set<string>, problems: string[]): void {
  const rooms = new Map(n.rooms.map((r) => [r.id, r]));
  checkUnique(n.rooms, (r) => r.id, 'night room', problems);
  checkUnique(n.hotspots, (h) => h.id, 'night hotspot', problems);
  if (!rooms.has(n.arrive)) problems.push(`night: arrives in unknown room ${n.arrive}`);
  for (const l of n.leads) if (!rooms.has(l.room)) problems.push(`night lead ${l.id}: unknown room ${l.room}`);
  for (const r of n.rooms)
    for (const to of Object.keys(r.doors)) {
      const other = rooms.get(to);
      if (!other) problems.push(`night room ${r.id}: door to unknown room ${to}`);
      else if (!other.doors[r.id]) problems.push(`night room ${r.id}: door to ${to} has no door back`);
    }
  for (let i = 0; i < n.round.length; i++) {
    const a = n.round[i]!.room,
      b = n.round[(i + 1) % n.round.length]!.room;
    if (!rooms.has(a)) problems.push(`night round: unknown room ${a}`);
    else if (a !== b && !rooms.get(a)!.doors[b]) problems.push(`night round: no door from ${a} to ${b}`);
  }
  const items = new Set(n.items.map((i) => i.id));
  const given = new Set(n.hotspots.map((h) => h.take).filter(Boolean));
  for (const h of n.hotspots) {
    if (!rooms.has(h.room)) problems.push(`night hotspot ${h.id}: unknown room ${h.room}`);
    for (const it of h.needs) if (!given.has(it)) problems.push(`night hotspot ${h.id}: needs ${it}, which nothing gives`);
    if (h.take && !items.has(h.take)) problems.push(`night hotspot ${h.id}: takes unknown item ${h.take}`);
    for (const e of h.effects?.learn ?? []) if (!entityIds.has(e)) problems.push(`night hotspot ${h.id}: learns unknown entity ${e}`);
    if (h.tube && !tubeIds.has(h.tube)) problems.push(`night hotspot ${h.id}: unknown tube item ${h.tube}`);
    if (h.lock && !h.lock.wheels && !h.lock.digits && !h.lock.letters) problems.push(`night hotspot ${h.id}: a lock needs wheels, digits or letters`);
    collectTemplateProblems(h, `night hotspot ${h.id}`, problems);
  }
  for (const r of n.rooms) {
    if (r.locked?.item && !given.has(r.locked.item)) problems.push(`night room ${r.id}: locked by ${r.locked.item}, which nothing gives`);
    if (!r.image && !r.scene) problems.push(`night room ${r.id}: needs an image or a scene`);
  }
}
