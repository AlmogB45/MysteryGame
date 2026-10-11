/**
 * Builds the validated content registry from raw YAML file texts.
 * Pure: the browser (import.meta.glob), Vitest and Node tools all call `buildContent(files)`.
 */
import { parse as parseYaml } from 'yaml';
import { ContentFileSchema, type CitizenDef, type ContentFile, type DocType, type Rule, type PetitionerLines, type Dialogue, type DayScript, type Speaker, type Letter, type Poster, type Headline, type GameEvent, type FeedGrammar, type AuthoredPost, type District, type FamilyNames, type PopulationNames } from './schemas';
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
  headlines: Headline[];
  events: GameEvent[];
  feedGrammar: FeedGrammar;
  posts: AuthoredPost[];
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
    for (const m of d.mail) if (!letterIds.has(m)) problems.push(`day ${d.day}: unknown mail ${m}`);
    for (const p of d.posters) if (!posterIds.has(p)) problems.push(`day ${d.day}: unknown poster ${p}`);
    for (const e of d.events) if (!events.some((x) => x.id === e)) problems.push(`day ${d.day}: unknown event ${e}`);
  }
  for (const e of events) if (e.poster && !posterIds.has(e.poster)) problems.push(`event ${e.id}: unknown poster ${e.poster}`);
  const posts = merged.posts ?? [];
  checkUnique(posts, (p) => p.id, 'post', problems);
  for (const p of posts) if (!districts.some((d) => d.id === p.district)) problems.push(`post ${p.id}: unknown district ${p.district}`);
  const grammar = merged.feedGrammar ?? { fills: {}, topics: [], districtWeights: {} };
  for (const t of grammar.topics)
    for (const tpl of t.templates)
      for (const m of tpl.matchAll(/\[(\w+)\]/g)) if (!grammar.fills[m[1] as string]) problems.push(`feed topic ${t.id}: unknown fill [${m[1]}]`);
  for (const dl of dialogues) for (const ch of dl.choices ?? []) if (ch.next && !dialogueIds.has(ch.next)) problems.push(`dialogue ${dl.id}: choice next unknown ${ch.next}`);

  for (const [key, value] of Object.entries(merged)) {
    if (key === 'familyNames' || key === 'populationNames') continue;
    collectTemplateProblems(value, key, problems);
  }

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
    petitionerLines: merged.petitionerLines ?? { greet: {}, purpose: {}, ask: {}, after: {} },
    dialogues: new Map(dialogues.map((d) => [d.id, d])),
    days: new Map(days.map((d) => [d.day, d])),
    speakers: new Map(speakers.map((s) => [s.id, s])),
    letters: new Map(letters.map((l) => [l.id, l])),
    posters: new Map(posters.map((p) => [p.id, p])),
    radioLines: merged.radioLines ?? [],
    headlines: merged.headlines ?? [],
    events,
    feedGrammar: grammar,
    posts,
  };
}
