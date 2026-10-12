# BUGS

> Every playtest round starts with a baseline run and ends with a re-run. Open bugs at the top; fixed bugs
> keep their entry with the fix and the commit. IDs are stable.

## Baseline — Playtest Round 2 (before any change), 12.X.2026

| Check | Result |
|---|---|
| `npm run validate` | Content OK — 42 files, 948 template renders |
| `npm run check` (typecheck, lint, unit + simulation) | 95/95 passed |
| Headless play-through, Acts I–V + epilogue, every Act V route + fallback (`tests/unit/act5.test.ts`) | passed |
| Balance (careful / sloppy / bad clerk) | passed |
| Playwright (`npm run test:e2e`) | 25/25 passed (6.1 min) |
| Desktop smoke | booted, no console errors |

Playtest Round 1 (= milestone M9) was complete when this round began.

## Open

None.

## Re-run — end of Playtest Round 2

| Check | Result |
|---|---|
| `npm run validate` | Content OK — 48 files, 1086 template renders |
| `npm run check` | 125/125 unit + simulation tests (incl. monkey on 4 seeds, two to day 36) |
| `npm run audit:progression` | every required correction has ≥ 2 routes (docs/PROGRESSION.md) |
| Playwright | 32 specs: 29 passed in the full run; the 3 failures were B-011, B-012 (fixed) and B-016 (flake), all passing on rerun |
| `npm run build` | OK |

## Pre-playtest pass (after P2), 12.X.2026

| Check | Result |
|---|---|
| `npm run check` | 125/125 unit + simulation |
| `npm run audit:progression` | ≥ 2 routes for every required correction |
| Playwright (`npm run test:e2e`) | 33/33 passed in one clean run (7.5 min), incl. the new desk-pause test; B-016's test passed |
| `npm run test:sweep` (new, opt-in) | Days 1–35: Home, Commute, every case at the Desk, Evening, Pinboard — no page errors, every paper on screen (18.5 min) |
| `npm run desktop:smoke` | booted, no console errors |

## Fixed

| ID | Bug | Fix |
|---|---|---|
| B-001 | (Round 1) Map town names drawn over rail lines | Haloed labels, lifted above the dot (`MapView.ts`) |
| B-002 | (Round 1) At A++ text size, one-line entries wrapped onto the label below | Shrink-to-fit instead of wrapping (`DocumentView.ts`) |
| B-003 | (Round 1) Hotspot outlines and focus entries leaked when a room rebuilt its hotspots | `RoomScene.clearHotspots()` |
| B-004 | (Round 1) Full e2e run once lost the dev server mid-run (8 fast failures) | Not reproduced in 3 later full runs; watch |
| B-005 | Papers' grab areas were offset by half the paper (Phaser containers add displayOrigin to the hit test): the top-left quarter couldn't be grabbed, empty desk past the bottom-right could | Hit callback subtracts displayOrigin; audited for every doc type, rotated and folded (`deskfeel.spec.ts`) |
| B-006 | Grab tests for papers didn't exist | `testGrabAudit()` probes 405 points per paper + the corner |
| B-007 | Private Ledger cards had the same half-card grab offset as B-005 | Same displayOrigin-correcting hit callback (`Pinboard.ts`) |
| B-008 | Two Act I tutorial lines still said "REFERRED" after the redesign | Reworded to Oske's tray (`act1.yaml`) |
| B-009 | World-event news never reached the newspaper (every day has an authored front page) and the morning wireless | Arc stories run under the day's headline; the arc's radio line is appended (`director.ts`) |
| B-010 | Margin thoughts were pale blue on dark wood (unreadable) and overlapped the rulebook | Pencilled on a paper scrap tucked into the window corner (`ui/innerLife.ts`) |
| B-011 | A dream waited for a click, so "Sleep" could appear to hang (caught by `dayloop.spec`) | Dreams advance on their own; a click only hurries them |
| B-012 | `acts12.spec` used the removed `tools.toggle('magnifier')` | Uses the lamp (`tools.set('lamp')`) |
| B-013 | Story ids for thoughts could name a case that doesn't exist, silently | Validator checks `when: case` ids |
| B-014 | Pinboard note titles were squashed vertically when long | Cut to one line with an ellipsis |
| B-015 | (content) The new porter shared a surname with the honest ferry clerk J. Pask | Porter renamed Arno Tibb |
| B-017 | Papers ran off the bottom of the screen: every full-height form landed 4 px low, and the 2nd/3rd papers of a case were staggered 40–80 px below the screen (day 12: memo and blotter), so their dates, signatures and a stamp near the edge were out of sight | `placeDoc` fits every paper wholly on screen (wider sideways fan instead); `sweep.spec` checks every paper of every case on every day |
| B-018 | The stamp's hit-stop froze all tweens and resumed them from `window.setTimeout`, which bailed out if the scene wasn't active — a pause or scene change in that 70 ms would leave tweens frozen and the stamp stuck down (and the tween manager outlives a restart, so the next day too) | Resumed from the scene clock (pauses and clears with the scene); `create` resets `tweens.timeScale` |
| B-016 | `deskfeel › the stamp lands exactly…` timed out once waiting for the desk to go idle | Root cause: content YAML was edited while that run was in flight; Vite reloaded the page under the test (back to Title, desk state `intro`). Reproduced on demand by touching a content file mid-test. Playwright now runs its own Vite on port 5174 with no HMR and no file watching (`LEDGER_E2E`), so edits can't reach a running test — verified by touching `Desk.ts` and content three times during repeated runs (3/3 pass) — and 25/25 under full CPU load |
| B-019 | ESC never paused at the desk (README promised it), so a seven-minute shift had no way to settings, the Handbook or the title screen | ESC with nothing in hand opens the pause menu and stops the desk and its clock; Save is shown disabled ("after the shift") because a mid-shift save would replay the day's tips and standing |
