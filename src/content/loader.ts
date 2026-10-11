/**
 * Builds the validated content registry from raw YAML file texts.
 * Pure: the browser (import.meta.glob), Vitest and Node tools all call `buildContent(files)`.
 */
import { parse as parseYaml } from 'yaml';
import { ContentFileSchema, type ContentFile, type District, type FamilyNames, type PopulationNames } from './schemas';
import { validateTemplate } from './template';

export interface Content {
  familyNames: FamilyNames;
  populationNames: PopulationNames;
  districts: District[];
  districtById: Map<string, District>;
  strings: Record<string, string>;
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
  };
}
