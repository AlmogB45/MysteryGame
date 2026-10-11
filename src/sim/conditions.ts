/**
 * Tiny condition language used by authored content (`if:` on dialogue lines, calls, choices, events).
 *   flag:name   !flag:name   flag:name=value   scrutiny>=25   standing<40   money>10   day>=5   act>=2
 *   ally:fisk   knows:entity   confirmed:assertionId   tool:uv   children>1   choice:key=value
 * Multiple conditions joined with `&` (all) or `|` (any). No parentheses.
 */
import type { GameState } from './state';

export interface ConditionEnv {
  state: GameState;
  act: number;
}

function atom(cond: string, env: ConditionEnv): boolean {
  const c = cond.trim();
  if (!c) return true;
  if (c.startsWith('!')) return !atom(c.slice(1), env);
  const s = env.state;
  if (c.startsWith('flag:')) {
    const body = c.slice(5);
    const eq = body.indexOf('=');
    if (eq >= 0) return String(s.flags[body.slice(0, eq)]) === body.slice(eq + 1);
    const v = s.flags[body];
    return v !== undefined && v !== false && v !== 0 && v !== '';
  }
  if (c.startsWith('choice:')) {
    const [k, v] = c.slice(7).split('=');
    return s.choices[k as string] === v;
  }
  if (c.startsWith('ally:')) return s.allies.includes(c.slice(5));
  if (c.startsWith('knows:')) return s.knowledge.includes(c.slice(6));
  if (c.startsWith('confirmed:')) return !!s.assertions[c.slice(10)]?.confirmed;
  if (c.startsWith('tool:')) return s.unlockedTools.includes(c.slice(5));
  if (c.startsWith('collected:')) return s.collections.includes(c.slice(10));
  const m = /^(scrutiny|standing|money|fatigue|health|day|act|children|rel\.[\w]+)(>=|<=|==|!=|>|<)(-?\d+)$/.exec(c);
  if (m) {
    const key = m[1] as string;
    const v =
      key === 'day'
        ? s.day
        : key === 'act'
          ? env.act
          : key === 'children'
            ? s.family.children.length
            : key.startsWith('rel.')
              ? (s.relationships[key.slice(4)] ?? 0)
              : s.meters[key as keyof GameState['meters']];
    const n = Number(m[3]);
    switch (m[2]) {
      case '>=':
        return v >= n;
      case '<=':
        return v <= n;
      case '==':
        return v === n;
      case '!=':
        return v !== n;
      case '>':
        return v > n;
      case '<':
        return v < n;
    }
  }
  return false;
}

export function evalCondition(cond: string | undefined, env: ConditionEnv): boolean {
  if (!cond) return true;
  if (cond.includes('|')) return cond.split('|').some((p) => evalCondition(p, env));
  return cond.split('&').every((p) => atom(p, env));
}

/** Validate syntax (used by the content validator). */
export function conditionProblems(cond: string): string[] {
  const parts = cond.split(/[&|]/).map((p) => p.trim().replace(/^!/, ''));
  const ok = (p: string) =>
    /^(flag|choice|ally|knows|confirmed|tool|collected):[\w.:=-]+$/.test(p) || /^(scrutiny|standing|money|fatigue|health|day|act|children|rel\.[\w]+)(>=|<=|==|!=|>|<)-?\d+$/.test(p);
  return parts.filter((p) => !ok(p)).map((p) => `bad condition "${p}"`);
}
