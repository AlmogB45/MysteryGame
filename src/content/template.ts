/**
 * Name templating. Resolves player-chosen family names into authored text.
 *
 * Syntax (see docs/CONTENT_PIPELINE.md):
 *   {protagonist} {spouse} {surname} {maiden} {child1} {child2} {child3} {eldest} {children}
 *   {X.pos} {X.he} {X.him} {X.his} {X.He} {X.His} {X.kin} {X.age} {X.born} {X.upper} {X.full}
 *   {children.count} {children.Count} {children.upper}
 *   {children|child|children}          plural by number of children
 *   {?cond}then{:}else{/}               conditional (nestable)
 *     cond: children>1  children==3  children>=2  child2  child1.f  flag:name  !flag:name  @var
 *   {@var}                             caller-supplied variable
 *   {{ and }}                          literal braces
 */

export type Sex = 'm' | 'f';

export interface PersonCtx {
  given: string;
  sex: Sex;
  born: number;
  age: number;
}

export interface TemplateContext {
  protagonist: PersonCtx;
  spouse: PersonCtx;
  surname: string;
  maiden: string;
  children: PersonCtx[];
  flags?: Record<string, unknown>;
  vars?: Record<string, string | number>;
  /** Throw on unguarded references to children that don't exist (used by the validator). */
  strict?: boolean;
}

// ---------- parsing ----------

type Node =
  | { t: 'text'; v: string }
  | { t: 'tok'; name: string; mod: string | null }
  | { t: 'var'; name: string }
  | { t: 'plural'; one: string; many: string }
  | { t: 'if'; cond: string; then: Node[]; else: Node[] };

export class TemplateError extends Error {}

const cache = new Map<string, Node[]>();

function parse(src: string): Node[] {
  const cached = cache.get(src);
  if (cached) return cached;
  let i = 0;

  function readUntilClose(): string {
    const start = i;
    const end = src.indexOf('}', i);
    if (end < 0) throw new TemplateError(`Unclosed "{" at ${start - 1} in: ${src}`);
    i = end + 1;
    return src.slice(start, end);
  }

  // Parses a sequence until one of the stop markers ({:} or {/}) or end.
  function parseSeq(stops: string[]): { nodes: Node[]; stop: string | null } {
    const nodes: Node[] = [];
    let text = '';
    const flush = () => {
      if (text) nodes.push({ t: 'text', v: text });
      text = '';
    };
    while (i < src.length) {
      const ch = src[i];
      if (ch === '{' && src[i + 1] === '{') {
        text += '{';
        i += 2;
        continue;
      }
      if (ch === '}' && src[i + 1] === '}') {
        text += '}';
        i += 2;
        continue;
      }
      if (ch === '{') {
        i++;
        const body = readUntilClose();
        if (stops.includes(body)) {
          flush();
          return { nodes, stop: body };
        }
        flush();
        if (body.startsWith('?')) {
          const cond = body.slice(1).trim();
          if (!cond) throw new TemplateError(`Empty condition in: ${src}`);
          const a = parseSeq([':', '/']);
          let elseNodes: Node[] = [];
          if (a.stop === ':') {
            const b = parseSeq(['/']);
            if (b.stop !== '/') throw new TemplateError(`Unclosed conditional {?${cond}} in: ${src}`);
            elseNodes = b.nodes;
          } else if (a.stop !== '/') {
            throw new TemplateError(`Unclosed conditional {?${cond}} in: ${src}`);
          }
          nodes.push({ t: 'if', cond, then: a.nodes, else: elseNodes });
        } else if (body === ':' || body === '/') {
          throw new TemplateError(`Stray {${body}} in: ${src}`);
        } else if (body.startsWith('@')) {
          nodes.push({ t: 'var', name: body.slice(1) });
        } else if (body.includes('|')) {
          const [head, one, many] = body.split('|');
          if (head !== 'children' || one === undefined || many === undefined) {
            throw new TemplateError(`Bad plural {${body}} in: ${src}`);
          }
          nodes.push({ t: 'plural', one, many });
        } else {
          const dot = body.indexOf('.');
          const name = dot < 0 ? body : body.slice(0, dot);
          const mod = dot < 0 ? null : body.slice(dot + 1);
          nodes.push({ t: 'tok', name, mod });
        }
        continue;
      }
      text += ch;
      i++;
    }
    flush();
    return { nodes, stop: null };
  }

  const res = parseSeq([]);
  cache.set(src, res.nodes);
  return res.nodes;
}

// ---------- validation ----------

const PERSON_TOKENS = ['protagonist', 'spouse', 'child1', 'child2', 'child3', 'eldest'] as const;
const PERSON_MODS = ['pos', 'he', 'him', 'his', 'He', 'His', 'kin', 'age', 'born', 'upper', 'full', 'heron', 'initial'];
const NAME_TOKENS = ['surname', 'maiden'];
const NAME_MODS = ['pos', 'upper'];
const CHILDREN_MODS = ['count', 'Count', 'upper', 'pos'];

function condOk(cond: string): boolean {
  const c = cond.startsWith('!') ? cond.slice(1) : cond;
  return (
    /^children(==|>=|<=|>|<|!=)\d$/.test(c) ||
    /^child[123]$/.test(c) ||
    /^child[123]\.(m|f)$/.test(c) ||
    /^flag:[\w.-]+$/.test(c) ||
    /^@[\w.-]+$/.test(c)
  );
}

function validateNodes(nodes: Node[], errors: string[]): void {
  for (const n of nodes) {
    if (n.t === 'tok') {
      if ((PERSON_TOKENS as readonly string[]).includes(n.name)) {
        if (n.mod !== null && !PERSON_MODS.includes(n.mod)) errors.push(`Unknown modifier .${n.mod} on {${n.name}}`);
      } else if (NAME_TOKENS.includes(n.name)) {
        if (n.mod !== null && !NAME_MODS.includes(n.mod)) errors.push(`Unknown modifier .${n.mod} on {${n.name}}`);
      } else if (n.name === 'children') {
        if (n.mod !== null && !CHILDREN_MODS.includes(n.mod)) errors.push(`Unknown modifier .${n.mod} on {children}`);
      } else {
        errors.push(`Unknown token {${n.name}${n.mod ? '.' + n.mod : ''}}`);
      }
    } else if (n.t === 'if') {
      if (!condOk(n.cond)) errors.push(`Bad condition {?${n.cond}}`);
      validateNodes(n.then, errors);
      validateNodes(n.else, errors);
    } else if (n.t === 'var') {
      if (!/^[\w.-]+$/.test(n.name)) errors.push(`Bad variable {@${n.name}}`);
    }
  }
}

/** Returns a list of problems with a template string (empty = valid). */
export function validateTemplate(src: string): string[] {
  try {
    const errors: string[] = [];
    validateNodes(parse(src), errors);
    return errors;
  } catch (e) {
    return [e instanceof Error ? e.message : String(e)];
  }
}

// ---------- rendering ----------

export function possessive(name: string): string {
  return /s$/i.test(name) ? `${name}'` : `${name}'s`;
}

const NUMBER_WORDS = ['no', 'one', 'two', 'three', 'four', 'five'];

export function listJoin(items: string[]): string {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

function cap(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function personFor(name: string, ctx: TemplateContext): { p: PersonCtx; role: 'protagonist' | 'spouse' | 'child' } | null {
  if (name === 'protagonist') return { p: ctx.protagonist, role: 'protagonist' };
  if (name === 'spouse') return { p: ctx.spouse, role: 'spouse' };
  const idx = name === 'eldest' ? 0 : Number(name.slice(5)) - 1;
  const child = ctx.children[idx];
  return child ? { p: child, role: 'child' } : null;
}

function renderPerson(name: string, mod: string | null, ctx: TemplateContext): string {
  const found = personFor(name, ctx);
  // A missing child renders as empty so authors can guard with {?child2}; validation tests catch misuse.
  if (!found) {
    if (ctx.strict) throw new TemplateError(`{${name}} used without a guard but there is no such child`);
    return '';
  }
  const { p, role } = found;
  const f = p.sex === 'f';
  switch (mod) {
    case null:
      return p.given;
    case 'pos':
      return possessive(p.given);
    case 'he':
      return f ? 'she' : 'he';
    case 'He':
      return f ? 'She' : 'He';
    case 'him':
      return f ? 'her' : 'him';
    case 'his':
      return f ? 'her' : 'his';
    case 'His':
      return f ? 'Her' : 'His';
    case 'kin':
      if (role === 'child') return f ? 'daughter' : 'son';
      if (role === 'spouse') return 'wife';
      return 'husband';
    case 'age':
      return String(p.age);
    case 'born':
      return String(p.born);
    case 'upper':
      return p.given.toUpperCase();
    case 'full':
      return `${p.given} ${ctx.surname}`;
    case 'initial':
      return p.given.charAt(0);
    case 'heron':
      // How the Heron Register records wife and children: under her maiden surname.
      return role === 'protagonist' ? `${p.given} ${ctx.surname}` : `${p.given} ${ctx.maiden}`;
    default:
      return p.given;
  }
}

function evalCond(cond: string, ctx: TemplateContext): boolean {
  if (cond.startsWith('!')) return !evalCond(cond.slice(1), ctx);
  const n = ctx.children.length;
  const m = /^children(==|>=|<=|>|<|!=)(\d)$/.exec(cond);
  if (m) {
    const k = Number(m[2]);
    switch (m[1]) {
      case '==':
        return n === k;
      case '>=':
        return n >= k;
      case '<=':
        return n <= k;
      case '>':
        return n > k;
      case '<':
        return n < k;
      case '!=':
        return n !== k;
    }
  }
  const c = /^child([123])(?:\.(m|f))?$/.exec(cond);
  if (c) {
    const child = ctx.children[Number(c[1]) - 1];
    if (!child) return false;
    return c[2] ? child.sex === c[2] : true;
  }
  if (cond.startsWith('flag:')) {
    const v = ctx.flags?.[cond.slice(5)];
    return v !== undefined && v !== false && v !== 0 && v !== '';
  }
  if (cond.startsWith('@')) {
    const v = ctx.vars?.[cond.slice(1)];
    return v !== undefined && v !== '' && v !== 0;
  }
  return false;
}

function renderNodes(nodes: Node[], ctx: TemplateContext): string {
  let out = '';
  for (const n of nodes) {
    switch (n.t) {
      case 'text':
        out += n.v;
        break;
      case 'var':
        out += String(ctx.vars?.[n.name] ?? `{@${n.name}}`);
        break;
      case 'plural':
        out += ctx.children.length === 1 ? n.one : n.many;
        break;
      case 'if':
        out += renderNodes(evalCond(n.cond, ctx) ? n.then : n.else, ctx);
        break;
      case 'tok':
        if (n.name === 'surname' || n.name === 'maiden') {
          const v = n.name === 'surname' ? ctx.surname : ctx.maiden;
          out += n.mod === 'pos' ? possessive(v) : n.mod === 'upper' ? v.toUpperCase() : v;
        } else if (n.name === 'children') {
          const names = ctx.children.map((c) => c.given);
          if (n.mod === 'count') out += NUMBER_WORDS[names.length] ?? String(names.length);
          else if (n.mod === 'Count') out += cap(NUMBER_WORDS[names.length] ?? String(names.length));
          else if (n.mod === 'upper') out += listJoin(names.map((x) => x.toUpperCase()));
          else if (n.mod === 'pos') {
            const last = names.length - 1;
            out += listJoin(names.map((x, i) => (i === last ? possessive(x) : x)));
          } else out += listJoin(names);
        } else {
          out += renderPerson(n.name, n.mod, ctx);
        }
        break;
    }
  }
  return out;
}

/** Render a template string against the family context. */
export function render(src: string, ctx: TemplateContext): string {
  if (!src.includes('{') && !src.includes('}')) return src;
  return renderNodes(parse(src), ctx);
}

/** Extract every token name used (for coverage tests and tooling). */
export function tokensIn(src: string): string[] {
  const out = new Set<string>();
  const walk = (nodes: Node[]) => {
    for (const n of nodes) {
      if (n.t === 'tok') out.add(n.mod ? `${n.name}.${n.mod}` : n.name);
      if (n.t === 'if') {
        walk(n.then);
        walk(n.else);
      }
    }
  };
  try {
    walk(parse(src));
  } catch {
    /* invalid templates have no tokens */
  }
  return [...out];
}
