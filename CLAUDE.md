# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

*The Ledger of Ostrel*: a narrative deduction game at a records desk (Phaser 3 + TypeScript + Vite, Electron for desktop).

**Before doing anything, read docs/PROGRESS.md and resume from the next step.**
Then read `docs/ROADMAP.md` and `docs/DECISIONS.md`, run `git log --oneline -30` and `git status`, and run `npm run check` to confirm the tree is healthy (fix breakage first). The full original brief is in `docs/ORIGINAL_BRIEF.md`; open bugs are in `docs/BUGS.md`. Each playtest round's requests and design are in `docs/ROUND9.md`, `docs/ROUND11.md`, `docs/ROUND13.md`, `docs/ROUND14.md`, `docs/ROUND15.md`, `docs/ROUND16.md`, `docs/MOBILE.md` (Round 10), `docs/DEVMODE.md`, and in PROGRESS.md.

## Environment gotchas (Windows)
- Node is installed at `C:\Program Files\nodejs` but is **not on PATH** in the Bash tool or PowerShell. Prefix every Bash command with
  `export PATH="/c/Program Files/nodejs:$PATH" && cd /c/Code/MysteryGame && …`
- npm 11 blocks install scripts by default; esbuild is approved (`npm install-scripts approve esbuild`).
- `npm install phaser` resolves to Phaser 4 — **we use Phaser 3** (`phaser@^3.90.0`). Don't upgrade.
- Multi-line YAML/content patches through Bash heredocs break on quoting; write a small script to the scratchpad instead.
- Node tools run under `tsx`, which has no `import.meta.glob`: load content with `nodeContentFiles()` from `tools/node-content.ts`, then `buildContent(files)`.
- **Pushing / deploying** (only when the maintainer asks): Git Credential Manager can hang waiting for a sign-in while `gh` is still logged in. Push with gh's credentials:
  `export GCM_INTERACTIVE=never GIT_TERMINAL_PROMPT=0 GIT_CONFIG_COUNT=2 GIT_CONFIG_KEY_0=credential.helper GIT_CONFIG_VALUE_0= GIT_CONFIG_KEY_1=credential.helper "GIT_CONFIG_VALUE_1=!gh auth git-credential"` then `git push origin main --tags` and `npm run deploy:pages`. The gh token has no `workflow` scope (no GitHub Actions files).
- Long runs (`npm run test:e2e` ~13 min, the sweep ~28 min) go in the background; piping them through `head`/`tail` hides output until they end.

## Commands
| Command | What |
|---|---|
| `npm run dev` | Vite dev server on http://localhost:5173 (debug overlay: F1; scene jumper: F2) |
| `npm run build` | validate content → typecheck → production build to `dist/` |
| `npm test` | Vitest unit + simulation tests (`tests/unit`) |
| `npx vitest run tests/unit/<file>.test.ts -t "<name>"` | One unit test file / test |
| `npm run test:e2e` | Playwright (`tests/e2e`, writes `screenshots/`); its own isolated Vite on :5174, one worker, ~13 min |
| `npx playwright test tests/e2e/<file>.spec.ts -g "<name>"` | One e2e spec / test |
| `npm run test:sweep` | Opt-in (~28 min; also `npx playwright test --grep @sweep`): every day through Home → Commute → Desk (every case) → Evening → Pinboard at text size A++; fails on page errors, off-screen papers or any `tools/text-audit.ts` flag |
| `npm run validate` | Content validator (Zod + cross-reference + template tokens) |
| `npm run audit:progression` | Proves every required correction has ≥2 proof routes; regenerates `docs/PROGRESSION.md` |
| `npm run audit:ui [-- --scale 1.3] [-- --device "iPhone 14 Pro Max landscape"]` | With `npm run dev` running: screenshots every scene into `screenshots/audit/` and flags text off-screen, squashed (under 75% of its size at text size A, or out of shape), overflowing, spilling out of its `box`, overlapping, clipped (letters cut by their own canvas), off its paper or under the dog-ear, or under the ☰ menu. `--device` runs it as that device in WebKit (Safari's engine) at its own text size. The checks live in `tools/text-audit.ts`; the sweep runs them on every case |
| `npx tsx tools/thread-coverage.ts [seeds]` | How many contests a run of days asks for can be made from one thread (Round 5: 97%) |
| `npx tsx tools/permit-player.ts [seeds]` | A player who follows only the Handbook's stated rules plays every permit case of whole saves (Round 13: 824/824 right and EXACT over 6 seeds; it knows the closed-number and visit-to-the-closed look-ups and the Handbook's exceptions — teach it any new rule a player can read) |
| `npx tsx tools/vignette-report.ts [seeds]` | Which petitioners with a story of their own come to the window, on which days, over whole saves (Round 8: 2.2 a working day; all 72 come) |
| `npx tsx tools/segment-tour.ts [url] [--only name,name]` | With `npm run dev` running: one screenshot of every part of the game into `screenshots/segments/` (33: title → credits, incl. lamp, UV, pen, circular, Help, the Archive's Drawer 0, every new night room) — what the maintainer asks for when they want to look; send them with SendUserFile. `--only` shots can catch textures still loading (run the whole tour for the final set) |
| `npx tsx tools/desk-tour.ts [url] [--days 1,5,12] [--scale 2]` | With `npm run dev` running: screenshots the desk on those days (case, compare, Handbook, terminal) into `screenshots/tour/` for looking at by eye |
| `npm run mobile` / `npm run mobile:preview` | Dev server / production build on the LAN (`--host`) for a phone on the same Wi-Fi (docs/MOBILE.md) |
| `npm run deploy:pages` | Build and publish to GitHub Pages (`gh-pages` branch, https://almogb45.github.io/MysteryGame/) — only when the maintainer asks |
| `npx tsx tools/mobile-tour.ts [url]` | With `npm run dev` running: whole-screen screenshots as an iPhone and an iPad in WebKit into `screenshots/mobile/` (needs `npx playwright install webkit`) |
| `npx tsx tools/make-save.ts <day> [seed] [--deduce] > save.json` | A headless save stopped at that day's evening, for `window.__ledger.sessionFromState(state)` |
| `npx tsx tools/rng-compare.ts [seedA] [seedB]` | Plays whole saves headlessly: seed A twice (must be identical) and seed B (should vary); reports what the RNG changes |
| `npm run check` | validate + typecheck + lint + unit tests (run before every commit) |
| `npm run assets:gen` | Regenerate placeholder art/audio into `assets/placeholder/` |
| `npm run assets:status` / `assets:swap -- <key> <file>` / `assets:revert -- <key>` | Asset swap workflow (see `docs/ART_AUDIO.md` §3) |
| `npm run desktop` / `desktop:smoke` | Electron window / boot check of the production build |

## Architecture (short)
- `src/sim/` — **pure TypeScript game logic, no Phaser imports** (ESLint enforces). Deterministic: all randomness from `Rng` streams forked from the save seed. Entry point: `src/sim/game.ts` (`Game` facade) — scenes and tests drive the game only through it.
- `src/content/` — Zod schemas (`schemas.ts`), YAML loader (`buildContent(files)`, pure; cross-reference validation lives here too), name templating (`template.ts`), string table. Adding a content kind = schema + loader field + validation + a test.
- `content/` — all authored data (YAML): acts/cases, documents, rules, `story/` (thoughts, journal, memories, dreams, letters, world-event arcs). Never hardcode story text in scenes; use content or `content/strings/en.yaml`.
- `src/scenes/` — Phaser scenes; extend `BaseScene` (integer zoom, crisp text helper `this.txt()`, fades, keyboard focus). Desk, Evening, Pinboard are the big ones.
- `src/ui/` — reusable widgets (documents, stamps, terminal, pinboard, maps, inner-life modals…). `palette.ts` is shared with the asset generator.
- `assets/manifest.json` — every art/audio asset by key. Code uses keys only.
- Event bus: `src/sim/bus.ts` (sim → presentation events).

### Non-obvious design points
- **The thread lives in the COMPARE box** (`docs/DESK_REDESIGN.md` §11, §14, D-055): take it up (click the box or TAB), then click an entry, then another; CONTESTED opens a card asking which end of the clerk's own disagreeing threads is wrong (`Shift.contestOptions()`), and the slip fills itself. The pen is only for faults no comparison shows. E2E tests press TAB (or `testCompare(true)`) before clicking entries.
- **Vignettes** (`content/dialogue/vignettes.yaml`, D-058) are authored people over generated permit cases, picked by `StoryDirector.pickVignettes()`; most leave the outcome to the draw (never force APPROVE: it makes the desk easier).
- **The evening board** (D-059): dialogues that `learn` leave a note by themselves (`Game.heard()`); the household budget is automatic (`householdBudget()`).
- **The canon is docs/STORY_BIBLE.md** (Round 16, D-079): the Quieting is **379**, the game 388 (nine years); the Jubilee Draw and excursion; the office is the **Hall of Records** under the **Recording Act** (no Closing Act, no closed numbers, no market in dead people's booklets). Check new writing against it. Bearers explain faults via `petitionerLines.motive[<error>]` and `afterFault["<error> <RULING>"]`. Visits to a host the Ledger has dead and Q (`host-dead`, VP, day 16) go in the tray; `Shift.closingCheck` keeps the counter's own look-ups (a number or name on today's papers, a deed's seller) free of Scrutiny.
- **The clerk's booklet** (D-080): chapters Map · Laws · Notices · Forms · Office (`src/sim/rules/chapters.ts`). A standing clause carries `law: 1–8` (headings `law.1`…`law.8` in `content/rules/laws.yaml`); a temporary rule has `until` and a `pin` (board card; two shown); `visitMax`/`workMin` on a notice change a permit's condition for its days (`RuleParams`, `limitsOn` in crossref). New notices: `content/rules/notices.yaml`; keep `until` on a working day and check vignettes with forced `to`/`visiting` don't fall inside a closure.
- **Deeds** (D-081, form `DR`, Law 7, `deed.lawful` with `check: deed`): Property Registration + Deed of Sale; faults `deed-unknown`, `deed-not-owner`, `deed-unwitnessed`, `deed-postdated`. The seller's truth is set on the deed (`sellerStatus`) and answers only after the name is queried (`Doc.checked`, marked in `Shift.query`).
- **How he finds out** (D-082): vignettes with `anomaly: 1–4` always come (by the last day of their window, `pickVignettes`); `content/story/liberties.yaml` has Oske's letters and the street preacher's lines by day (Commute). A letter is a desk paper (`tray_letter`, added by `StoryDirector.trayLetterDocs` on its days until flag `tray:<id>` is set): dragged into the tray it is `delivered`; clicked, `Desk.examineLetter()` offers *Open it* (flag `opened`, Scrutiny `TUNING.round16`).
- **The request is spoken** (D-083): no tag on the counter. After the greeting the person says `requestSpeech(form, values)` (permits.ts) in its own bubble; ASK repeats it (second press: the old `petitioner.ask` reason). `Desk.say()` bumps `speechToken`, cancelling a line still waiting. `testTicket()` returns the spoken request.
- **Day mechanics** (`mechanics:` on a day in the act YAML): `power-cut`, `watched`, `census`, `stopwatch`, `pocket` — rules in `Shift` (`dark()`, `watched()`, `par()`, `fellAtHatch()`, `pocket()`), visuals in `src/ui/DeskMechanics.ts`.
- **After Hours** (D-065, D-066): `AfterHours` scene + pure `NightRun` (`src/sim/night/night.ts`) + `content/night/night.yaml` (rooms, doors, the porter's round, hotspots, locks; validated by `checkNight`). Time passes by action. Puzzle progress lives in flags (`item:<id>`, `night:open:<hotspot>`, `night:done:<hotspot>`), so no save migration. The careful clerk in `tests/unit/nightbot.ts` (`nightAt`, `careful`, `lit`; used by `round9.test.ts` and `round15.test.ts`) must still solve every puzzle unseen when content changes. Rooms: oske, landing, maps, clock (upper); lodge, hall, clerks, tube (ground); archive (its own scene), cellar, boiler, strong (basement); the porter's round includes the boiler room. Dark rooms need the lamp for `dark: true` hotspots; noise on a hotspot (`noise: n`) diverts the porter within n rooms.
- **Actions vs rulings** (`src/sim/cases/verdict.ts`, `docs/DESK_REDESIGN.md`): the player has actions RECORD / CONTEST (+ correction slip, `slip.ts`) / TRAY / HERON, but content and story effects are still keyed by the old ruling names (`expected: [AMEND]`, `onStamp: APPROVE:`, petitioner `after:`). `actionFor()` maps between them — keep authoring rulings in YAML.
- Required corrections declare `correction: { field, truth, sources }`; the solver/audit (`src/sim/cases/solve.ts`, `src/sim/story/audit.ts`) must find ≥2 routes, so new cases need two independent proofs.
- Saves: bump `STATE_VERSION` (`src/sim/state.ts`) and add a migration in `src/sim/save/migrations.ts` whenever `GameState` shape changes; never edit a released migration.
- Phaser containers add `displayOrigin` to hit tests — interactive containers use a hit callback that subtracts `displayOriginX/Y` (see `Desk.ts`, `Pinboard.ts`). Grab areas are audited in `tests/e2e/deskfeel.spec.ts`.
- Story conditions use a small language (`src/sim/conditions.ts`): `flag:x=v`, `knows:`, `day>=`, `act>=`, `ally:`, `&`, `|`. `var:` flags are exposed to templates as `{@x}`.
- E2E tests drive scenes through `window.__ledger` and public `test*()` hooks on scenes (e.g. `Desk.testState()`, `testInk()`); add a hook rather than poking private state.
- Playwright starts its own Vite on **port 5174** with HMR and file watching off (`LEDGER_E2E=1`, see `vite.config.ts`), so editing while e2e runs is safe and `npm run dev` (5173) can run alongside. Edits made mid-run only reach the next run.
- **Touch screens** (D-067, docs/MOBILE.md): the canvas zoom counts device pixels; a two-finger pinch is a CSS transform on the canvas (`src/app/touchZoom.ts`) that cancels the first finger's Phaser touch, so handlers that care check `pointer.wasCanceled`. Never write a key into a label or text: use `keyHint(key)` for labels and `[key:action]` marks rendered through `keyed()` (`src/ui/keys.ts`) for prose; on touch both vanish and "click" reads "tap".
- **Developer mode** (D-068, docs/DEVMODE.md): `src/scenes/Dev.ts`, on in any build via Settings or five taps on the title's version number; a DEV badge, F9. Jumps play earlier days with the headless clerk `src/sim/dev/autoplay.ts` (`fastForward`, `forwardDay`, `forwardFinish`; tests import it through `tests/unit/playthrough.ts`). Desk hooks `devSolve()` / `devEndShift()`.
- **His thoughts away from the desk, the flat, the kiosk** (D-069, docs/ROUND11.md): `content/story/asides.yaml` (asides by place and day, Vida Prest's kiosk lines, the flat's objects), logic in `src/sim/world/errands.ts`, UI in `src/ui/errands.ts` (`offerThought`, `choiceCard`, `pagedCard`). The notebook of what he knows reads the journal's `journalNotes` in file order: keep them in story order. The loader checks every `knows:` in that content names a real entity.
- **Text that fits** (D-071; Round 12 in docs/PROGRESS.md and docs/BUGS.md): every `txt()` has a pixel of padding below/right (slanted faces more). Text in a fixed box (speech bubble, dialogue box, notes) goes through `fitWrapped(t, content, box, minK)` (`BaseScene.ts`), which re-wraps it smaller to fit and records the box for the audit's *spill* check. Document fields that may run long take `lines: N` in `content/documents/types.yaml` (wrap before shrinking). After changing layout or long strings, run the sweep or `audit:ui --scale 1.3 --device "iPhone 14 Pro Max landscape"` — the maintainer plays at A++ on an iPhone.
- **Full screen** (D-070): `src/app/fullscreen.ts` + `src/ui/fullscreen.ts` (title, pause, Settings). iPhone Safari has no page Fullscreen API, so it shows the Add to Home Screen steps; the home-screen app is already full screen.
- **Faults a page proves** (D-074, docs/ROUND14.md): a rule with `check:` (`map`, `prefix`, `altered`, `void`, `outlast`, `closed` + `closedTo`) is tied to an entry and judged in `handbookCheck` (crossref.ts). `altered`/`void` answer only after the paper was under the lamp / UV (`Shift.light(docId, mode)` sets `Doc.lit`; the desk calls it from `DeskTools`). Only `map`/`prefix` belong in the Handbook's Anselbury spread (`chapterOf`), which has no paging. A new permit fault needs: generator (`PERMIT_COMMON`/`PERMIT_OWN`, `PERMIT_ERROR_FROM_DAY`, `shown`, `fits`, the build switch, and a guard so clean permits never trip it), `permitChecks` issue with two sources, `motive` + `byFault` lines, the bot in `tools/permit-player.ts`, a test.
- **Days, circulars, Help** (D-075, D-076): the bell is `TUNING.shift.endMinute` (16:30), quotas cap at 4. Each working day without `deskDocs` gets its circular (`content/story/circulars.yaml`), folded on the mat. The Help button (`src/ui/help.ts`, logic `src/sim/story/help.ts`) appears in every `RoomScene` and the board when `progress:day` (set by `learn()` and assertions) is two days old, or after four idle minutes; hints live in `content/story/help.yaml`, one per board assertion (loader-checked).
- **Escape rooms at night** (D-077, docs/ROUND15.md): every night lock must be answerable from clues inside the building (add the clue hotspot with the lock); prior knowledge only saves minutes. A room may declare `exit:` (a condition) to be a way out (`NightRun.canLeaveHere()`, the boiler's coal chute). Night art: `tools/art/night.ts` (rooms, cutaway) + `tools/art/night2.ts` (clock, boiler, the dressing pass); new rooms need a cutaway rect, a picture, doors both ways, and the careful bot (`tests/unit/nightbot.ts`) must still solve everything unseen. The Archive's Drawer 0 (day 24+, word KEPT from the cabinet tabs) and Brannock's lines per act (`brannock.a2`…`a5`) live in `src/scenes/Archive.ts` and `content/dialogue/archive.yaml`.
- **The night's leads** (Round 14): `leads:` in `content/night/night.yaml` (`if`, `done` conditions) drive TONIGHT, the ◆ on the plan and the glints (`NightRun.leads()`, `night:seen:<hotspot>` flags).
- **Reactions to the verdict** (D-072, docs/ROUND13.md): a generated petitioner's parting line is picked in `Shift.act` by `reactionFor()` (`src/sim/story/reactions.ts`) from outcome × tone (`content/dialogue/reactions.yaml`, personality `tones:`), not from `petitioner.after`; lines written for a person or fault go in `petitioner.own` (from `afterFault`) and win. Story cases and vignettes keep `after`. Every outcome × tone needs ≥2 lines (loader check); `byFault` keys are generator error ids. A new personality needs `tones:` (all four weights), greet, question and after. The tone colours the bubble (`Desk.say(text, aside, tone)`, `testSpeech()`).
- The desk is not a `RoomScene`; its ESC pause launches `Pause` with `noSave` — shift progress lives in the scene, so mid-shift saves would replay the day's tips and standing.

## Conventions
- TypeScript strict, no `any` (ESLint error). Prefer plain data + functions in sim; classes only for stateful services.
- Player family names: **never hardcode**; always tokens (`{protagonist}`, `{spouse}`, `{child1}`…). See `docs/CONTENT_PIPELINE.md`.
- Player-facing UI strings go through `t('key')` (string table) — content text goes through `render(template, ctx)`.
- Tuning numbers live in `src/sim/tuning.ts`.
- Every sim system gets Vitest tests. Content changes must pass `npm run validate`.
- Record design decisions in `docs/DECISIONS.md` (D-nnn) and bugs in `docs/BUGS.md` (B-nnn, stable IDs).
- Commit small units to `main` locally (never push); update `docs/PROGRESS.md` + `docs/ROADMAP.md` in the same commit. Tag milestones `mN-done` / `pN-done`.
- Commit message trailer: `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Debug (dev builds only)
F1 overlay (meters, day, flags, seed) · F2 scene/day jumper · F3 reveal truths on current case · F4 set meters · `window.__ledger` exposes the `Game` facade and scene jumps for Playwright.

## TO-DO (open after Round 16, phase 4 — keep this list current)
1. **Verify phase 4 in full**: run `npm run test:e2e` and the sweep (`npx playwright test --grep @sweep`) — after the spoken request and the letter-as-paper change only `round8`, `deskfeel` and `round13` specs were run. Then a full `npx tsx tools/segment-tour.ts` (shots `12d-desk-letter-on-desk`, `12e-desk-letter-examined`, `06b-street-doomsayer` are new).
2. **Strings out of the Desk**: the letter's cards (*For the Deputy Registrar…*, *Put it down*, *Open it (a liberty)*, *Tuck it back…*) and the toast *Into the tray, unopened.* are hardcoded in `Desk.ts` (`examineLetter`/`offerTrayLetter`/`deliverLetter`); move them to `content/strings/en.yaml` (`t()`) or `liberties.yaml`.
3. **The spoken request for story forms**: `requestSpeech()` covers RP/WP/VP/PP/DR only; authored forms (L-12, Q-9, census…) rely on `petitioner.purpose` alone — check each story case's purpose says plainly what is asked, or add a line per form.
4. **Story follow-ups from docs/ROUND16.md "Problems found"**: (5) a line from Oske that the Varrow quarantine of 388 echoes 379; (7) Hallow Junction's chosen children changing onto the 6:10 special — not yet written anywhere; (3) re-read for any remaining "letters from the dead" addressed to the living (only misroutings are canon).
5. **The letter on a replayed day**: plans are cached per day and the desk replays a day from its start, so a letter delivered/opened and then the day restarted (quit mid-shift) shows again; harmless but check the Scrutiny isn't added twice.
6. **Deploy** (`npm run deploy:pages`) only when the maintainer asks — Round 16 has been pushed but not deployed.
