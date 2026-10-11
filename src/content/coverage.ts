/**
 * Template coverage: render every authored string with extreme family configurations
 * (longest/shortest names; 1, 2 and 3 children; mixed sexes). Used by the validator and tests.
 */
import type { Content } from './loader';
import type { FamilyConfig } from '../sim/state';
import { buildTemplateContext } from '../sim/family/family';
import { render, TemplateError } from './template';

const byLen = (xs: string[]) => [...xs].sort((a, b) => a.length - b.length || a.localeCompare(b));

export function extremeFamilies(content: Content): FamilyConfig[] {
  const n = content.familyNames;
  const longest = (xs: string[]) => byLen(xs)[xs.length - 1] as string;
  const shortest = (xs: string[]) => byLen(xs)[0] as string;
  const out: FamilyConfig[] = [];
  for (const pick of [longest, shortest]) {
    for (let k = 1; k <= 3; k++) {
      const sons = byLen(n.sons);
      const daughters = byLen(n.daughters);
      const children = Array.from({ length: k }, (_, i) => {
        const sex = (i + (pick === longest ? 0 : 1)) % 2 === 0 ? 'f' : 'm';
        const pool = sex === 'f' ? daughters : sons;
        const name = pick === longest ? pool[pool.length - 1 - i] : pool[i];
        return { given: name as string, sex: sex as 'm' | 'f' };
      });
      out.push({
        surname: pick(n.surnames),
        maiden: pick(n.maiden),
        protagonist: pick(n.husband),
        spouse: pick(n.wife),
        children,
      });
    }
  }
  return out;
}

/** Render every template-bearing string in the content. Returns problems (strict mode). */
export function renderAllContentStrings(content: Content, family: FamilyConfig): { count: number; problems: string[] } {
  const ctx = { ...buildTemplateContext('COVERAGE', family), strict: true };
  const problems: string[] = [];
  let count = 0;
  const visit = (value: unknown, where: string) => {
    if (typeof value === 'string') {
      if (!value.includes('{')) return;
      count++;
      try {
        const out = render(value, ctx);
        if (/[{}]/.test(out.replace(/\{@[\w.-]+\}/g, ''))) problems.push(`${where}: leftover brace in "${out}"`);
      } catch (e) {
        const msg = e instanceof TemplateError ? e.message : String(e);
        problems.push(`${where} (children=${family.children.length}): ${msg}`);
      }
    } else if (Array.isArray(value)) {
      value.forEach((v, i) => visit(v, `${where}[${i}]`));
    } else if (value instanceof Map) {
      if (where.endsWith('ById')) return; // indexes duplicate the arrays
      for (const [k, v] of value) visit(v, `${where}[${String(k)}]`);
    } else if (value && typeof value === 'object') {
      for (const [k, v] of Object.entries(value)) visit(v, `${where}.${k}`);
    }
  };
  for (const [key, value] of Object.entries(content)) {
    if (key === 'familyNames' || key === 'populationNames') continue;
    visit(value, key);
  }
  return { count, problems };
}
