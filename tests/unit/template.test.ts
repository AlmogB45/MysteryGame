import { describe, expect, it } from 'vitest';
import { render, validateTemplate, possessive, listJoin, tokensIn } from '../../src/content/template';
import { buildTemplateContext } from '../../src/sim/family/family';
import type { FamilyConfig } from '../../src/sim/state';
import { buildContent } from '../../src/content/loader';
import { contentFiles } from '../../src/content/sources';
import { extremeFamilies, renderAllContentStrings } from '../../src/content/coverage';

const fam = (n: number): FamilyConfig => ({
  surname: 'Halloran',
  maiden: 'Vey',
  protagonist: 'Edmund',
  spouse: 'Agnes',
  children: [
    { given: 'Ada', sex: 'f' as const },
    { given: 'Tomas', sex: 'm' as const },
    { given: 'Lise', sex: 'f' as const },
  ].slice(0, n),
});

const ctx = (n: number) => buildTemplateContext('T', fam(n));

describe('template rendering', () => {
  it('renders names, possessives and pronouns', () => {
    const c = ctx(2);
    expect(render('{protagonist} {surname}', c)).toBe('Edmund Halloran');
    expect(render("{spouse.pos} letters", c)).toBe("Agnes' letters");
    expect(render('{child2.pos} coat', c)).toBe("Tomas' coat");
    expect(render('{child1.pos} coat', c)).toBe("Ada's coat");
    expect(render('{child1.He} laughed; {child2.he} cried.', c)).toBe('She laughed; he cried.');
    expect(render('{child2.kin}', c)).toBe('son');
    expect(render('{spouse.kin}', c)).toBe('wife');
    expect(render('{child1.heron}', c)).toBe('Ada Vey');
    expect(render('{protagonist.upper}', c)).toBe('EDMUND');
  });

  it('lists and counts children', () => {
    expect(render('{children}', ctx(1))).toBe('Ada');
    expect(render('{children}', ctx(2))).toBe('Ada and Tomas');
    expect(render('{children}', ctx(3))).toBe('Ada, Tomas and Lise');
    expect(render('{children.Count} {children|child|children}', ctx(3))).toBe('Three children');
    expect(render('{children.count} {children|child|children}', ctx(1))).toBe('one child');
    expect(render('{children.pos} toys', ctx(2))).toBe("Ada and Tomas' toys");
  });

  it('handles conditionals, nesting and else', () => {
    const t = '{?children>1}They{:}{eldest.He}{/} waited{?child3} with {child3}{/}.';
    expect(render(t, ctx(1))).toBe('She waited.');
    expect(render(t, ctx(2))).toBe('They waited.');
    expect(render(t, ctx(3))).toBe('They waited with Lise.');
    expect(render('{?child2}{?child2.m}a boy{:}a girl{/}{:}none{/}', ctx(2))).toBe('a boy');
    expect(render('{?flag:metPim}hi Pim{:}who?{/}', { ...ctx(1), flags: { metPim: true } })).toBe('hi Pim');
    expect(render('{?!flag:metPim}who?{/}', ctx(1))).toBe('who?');
  });

  it('supports vars and literal braces', () => {
    expect(render('Case {@n} {{x}}', { ...ctx(1), vars: { n: 7 } })).toBe('Case 7 {x}');
  });

  it('validates', () => {
    expect(validateTemplate('{protagonist} {child2.his}')).toEqual([]);
    expect(validateTemplate('{nobody}')).toHaveLength(1);
    expect(validateTemplate('{spouse.wat}')).toHaveLength(1);
    expect(validateTemplate('{?children>1}x')).toHaveLength(1);
    expect(validateTemplate('{?weird cond}x{/}')).toHaveLength(1);
    expect(validateTemplate('a } b')).toEqual([]);
  });

  it('strict mode catches unguarded missing children', () => {
    expect(() => render('{child3}', { ...ctx(1), strict: true })).toThrow();
    expect(render('{?child3}{child3}{/}', { ...ctx(1), strict: true })).toBe('');
  });

  it('helpers', () => {
    expect(possessive('James')).toBe("James'");
    expect(possessive('Ada')).toBe("Ada's");
    expect(listJoin(['a'])).toBe('a');
    expect(tokensIn('{?child2}{child2.his}{/} {spouse}').sort()).toEqual(['child2.his', 'spouse']);
  });
});

describe('content', () => {
  const content = buildContent(contentFiles());

  it('loads and validates', () => {
    expect(content.districts.length).toBeGreaterThanOrEqual(8);
    expect(content.districtById.get('upper')?.listed).toBe(false);
    expect(content.familyNames.wife.length).toBeGreaterThan(10);
  });

  it('renders every content string with extreme families (1–3 children, longest/shortest names)', () => {
    const fams = extremeFamilies(content);
    expect(fams.map((f) => f.children.length).sort()).toEqual([1, 1, 2, 2, 3, 3]);
    for (const f of fams) {
      const res = renderAllContentStrings(content, f);
      expect(res.problems).toEqual([]);
    }
  });
});
