# CLAUDE.md — working agreements for *The Ledger of Ostrel*

**Before doing anything, read docs/PROGRESS.md and resume from the next step.**
Then read `docs/ROADMAP.md` and `docs/DECISIONS.md`, run `git log --oneline -30` and `git status`, and run `npm run check` to confirm the tree is healthy (fix breakage first). The full original brief is in `docs/ORIGINAL_BRIEF.md`.

## Environment gotchas (Windows)
- Node is installed at `C:\Program Files\nodejs` but is **not on PATH** in the Bash tool or PowerShell. Prefix every Bash command with
  `export PATH="/c/Program Files/nodejs:$PATH" && cd /c/Code/MysteryGame && …`
- npm 11 blocks install scripts by default; esbuild is approved (`npm install-scripts approve esbuild`).
- `npm install phaser` resolves to Phaser 4 — **we use Phaser 3** (`phaser@^3.90.0`). Don't upgrade.

## Commands
| Command | What |
|---|---|
| `npm run dev` | Vite dev server on http://localhost:5173 (debug overlay: F1; scene jumper: F2) |
| `npm run build` | validate content → typecheck → production build to `dist/` |
| `npm test` | Vitest unit + simulation tests (`tests/unit`) |
| `npm run test:e2e` | Playwright smoke + screenshots (`tests/e2e`, writes `screenshots/`) |
| `npm run validate` | Content validator (Zod + cross-reference + template tokens) |
| `npm run check` | validate + typecheck + lint + unit tests (run before every commit) |
| `npm run assets:gen` | Regenerate placeholder art/audio into `assets/placeholder/` |
| `npm run assets:status` / `assets:swap -- <key> <file>` / `assets:revert -- <key>` | Asset swap workflow (see `docs/ART_AUDIO.md` §3) |
| `npm run desktop` / `desktop:smoke` | Electron window / boot check of the production build |

## Architecture (short)
- `src/sim/` — **pure TypeScript game logic, no Phaser imports** (ESLint enforces). Deterministic: all randomness from `Rng` streams forked from the save seed. Entry point: `src/sim/game.ts` (`Game` facade) — scenes and tests drive the game only through it.
- `src/content/` — Zod schemas, YAML loader (`buildContent(files)`), name templating (`template.ts`), string table.
- `content/` — all authored data (YAML). Never hardcode story text in scenes; use content or `content/strings/en.yaml`.
- `src/scenes/` — Phaser scenes; extend `BaseScene` (integer zoom, crisp text helper `this.txt()`, fades, keyboard focus).
- `src/ui/` — reusable widgets (documents, stamps, terminal, feed, pinboard, binder, maps…). `palette.ts` is shared with the asset generator.
- `assets/manifest.json` — every art/audio asset by key. Code uses keys only.
- Event bus: `src/sim/bus.ts` (sim → presentation events).

## Conventions
- TypeScript strict, no `any` (ESLint error). Prefer plain data + functions in sim; classes only for stateful services.
- Player family names: **never hardcode**; always tokens (`{protagonist}`, `{spouse}`, `{child1}`…). See `docs/CONTENT_PIPELINE.md`.
- Player-facing UI strings go through `t('key')` (string table) — content text goes through `render(template, ctx)`.
- Tuning numbers live in `src/sim/tuning.ts`.
- Every sim system gets Vitest tests. Content changes must pass `npm run validate`.
- Commit small units; update `docs/PROGRESS.md` + `docs/ROADMAP.md` in the same commit. Tag milestones `mN-done`.
- Commit message trailer: `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Debug (dev builds only)
F1 overlay (meters, day, flags, seed) · F2 scene/day jumper · F3 reveal truths on current case · F4 set meters · `window.__ledger` exposes the `Game` facade and scene jumps for Playwright.
