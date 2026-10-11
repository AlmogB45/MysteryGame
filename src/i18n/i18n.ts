/**
 * String table access. All player-facing UI strings go through `t()`.
 * Content text (cases, letters…) is rendered with `render()` from the template module instead.
 */
import { render, type TemplateContext } from '../content/template';

let table: Record<string, string> = {};
let ctxProvider: (() => TemplateContext | null) | null = null;

export function setStringTable(strings: Record<string, string>): void {
  table = strings;
}

/** Lets `t()` resolve family tokens once a game is running. */
export function setTemplateContextProvider(fn: () => TemplateContext | null): void {
  ctxProvider = fn;
}

export function t(key: string, vars?: Record<string, string | number>): string {
  const src = table[key];
  if (src === undefined) return `[${key}]`;
  if (!src.includes('{')) return src;
  const ctx = ctxProvider?.();
  if (ctx) return render(src, { ...ctx, vars: { ...ctx.vars, ...vars } });
  // No family yet (title screen): only {@vars} are available.
  return src.replace(/\{@([\w.-]+)\}/g, (_, k: string) => String(vars?.[k] ?? `{@${k}}`));
}

export function hasString(key: string): boolean {
  return key in table;
}
