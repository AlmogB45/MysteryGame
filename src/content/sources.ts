/**
 * Raw content sources for Vite-powered environments (browser + Vitest).
 * Node tools use tools/node-content.ts instead (fs-based, same output shape).
 */
const raw = import.meta.glob('/content/**/*.yaml', { query: '?raw', import: 'default', eager: true }) as Record<
  string,
  string
>;

export function contentFiles(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [path, text] of Object.entries(raw)) out[path.replace(/^\//, '')] = text;
  return out;
}
