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

## Playtest Round 3 — a full hand play-through, day 1 to the credits, 12–13.X.2026

Played as a new player through the real UI (mouse and keyboard, a Playwright-driven browser), every day from the
prologue to the credits, on one save: Acts I–V, Remembrance night, the archive (Grey, Amber by Pim's mnemonic,
Crimson, Heron by the four-bells rhyme), the plan (Pim, Tale, Fisk), the forgery (all seven checks passed), the
leak on Address night, Gate Nine by the paper route, the reunion, the Reunion Registry and the epilogue.
Every bug below was fixed as found, with a regression test where the sim could carry one
(`tests/unit/playtest3.test.ts`, `tests/e2e/finale.spec.ts`).

| ID | What the player hit | Fix |
|---|---|---|
| B-020 | "fi" drew as "A" in Pixelify Sans ("the Arst person") | Canvas ligatures off for every text style |
| B-021 | The proof picker cut the list at 24 rows; late in the game the clause a case needed was unreachable | Multi-column picker, every proof listed |
| B-022 | With the shift timer off the shift could not end (soft-lock) | END SHIFT on the desk when idle; each verdict moves the clock |
| B-023 | Papers slid under the slip pad and stamp rack, or off screen on TIDY/unfold; the booklet seal covered its own address | Depth bands fixed; papers kept on screen; unfolded papers open leftward clear of the pad; seal moved |
| B-024 | Greetings ignored the clock ("Morning." at four); D-1 petitioners named the relation backwards ("my mother" from the mother) | `timelyGreeting`; inverse relation in speech |
| B-025 | Every household shared one `childIds` array: children were their own children, a dead man could register his own death | Fresh arrays per citizen |
| B-026 | Moira Rook (and other applicants for someone else) showed the dead man's face at the window | The face is the applicant's |
| B-027 | "Someone else" in a booklet photo could look like the person at the window | Photo-other differs plainly (skin or hair) |
| B-028 | Asked about an innocent mismatch (married name, Fennick "c."), the petitioner shrugged | Herring-specific answers |
| B-029 | A story case sent to the tray left no card: the Private Ledger was empty on day 10 | Every decided story case leaves a card; old saves are back-filled |
| B-030 | The same citizen came to the window twice in one day with papers that disagreed | Generator avoids people already seen that day |
| B-031 | Q-9 forms gave the lost one's relation where the authored files give the inquirer's | Inquirer's relation on the form, the lost one's aloud |
| B-032 | Archive section labels unreadable on the crimson and heron bars; the board's count lagged confirmations | Label colour per bar; count follows `choose()` |
| B-033 | The journal recorded things the player never did: a lantern never bought (d20), her hand never matched (d19), the heron under a UV lamp never used (d16), the maps never opened (d17), Amber never read (d21), Crimson (d28), the signed family file (d29), the plaque photograph never collected (d30), the Murmur scrubbed (d23) | Journal days take `variants` (first matching `if` wins); defaults tell only what always happens |
| B-034 | ESC in the archive opened the pause menu over an open fiche | `escapeOverlay()` hook: ESC closes the reader first |
| B-035 | After typing a cabinet code the drawer asked for did not open (its timer died with the restarted scene) | The drawer travels through `scene.restart` data |
| B-036 | The Wall scene spelled out the Crimson code on day 20 ("Nought, nine, two, one"), so the Selection Order and the whole staging plan could be read a week before Act IV reveals each part | The panel and row stay (a sharp player can still deduce it); the digits are gone; Brannock's day-28 line makes the link |
| B-037 | Dorran Fisk's booklet photo was an assembled stranger next to his drawn portrait | Booklets of drawn characters use the drawn face (`photoKey`) |
| B-038 | Ada Merrin's card from OS 44 (a district that doesn't exist) scored "— none" as half right, while Heron Walk (OS 46) scored it full | `orNone` on authored corrections |
| B-039 | A generated "Hester Vane" came to the window on day 16; the St. Ide's nurse Hester Vane came on day 24 (also Lorne Babb) | Strangers never carry a story person's full name (renamed without an RNG draw, so saves keep their town) |
| B-040 | The same street scene every other morning (the lodger argument days 22, 24, 26); office news repeated (Mr Fell, days 29–30); a recurring sunny day "for the first time in weeks" | Arc scenes once each; overheard lines walked without repeats; colleague lines once |
| B-041 | A street line put the Deputy at "Panel Seven" (the panel varies per save) and ran on the morning of Remembrance Day itself | `{@oskePanelWordCap}`, days 22–26 |
| B-042 | Q-9 petitioners asked "where is he buried" over forms requesting the circumstances of death | Purpose lines per request |
| B-043 | Brannock's assists said "since you won't open it" / "you should have read Amber" to a player who had | Line `if:` on `code.crimson` / `code.amber` |
| B-044 | D-1 and Q-9 petitioners opened with district jokes ("Ah. Finally.") | A quiet `somber` greeting pool |
| B-045 | Act V's plan was only a hotspot on the cork board: a player could sleep through two of the three planning evenings | The first Act V evening opens the plan (after any memory) |
| B-046 | Pim sends down a real blank H-2, yet the forgery made the revision a guess | Pim's blank fixes Rev. 4 |
| B-047 | "Monday, 6 April. Sunday. No office today." | Rest-day caption names the real weekday |
| B-048 | The epilogue morning (a year on, sun) was the rainy flat with "two chairs, his hat on the other" | Sunlight on the window, five cups and her moth on the table, rain ambience only when raining |
| B-049 | The family's Heron address was a random Bell Lane number; the family file and its beat say 6 | Fixed at 6 (the roll is kept) |
| B-050 | Reunion claims had an empty signature line | Signed by the claimant |

**Notes, not bugs:** placeholder art shows its limits (the bed is a flat rectangle; the window art has rain painted
in); the kiosk has an empty gold plate above it;
on the reunion "Wynn found Bel" is said even if the player never met Wynn (the public leak can carry it).
Unauthorised archive access costs Scrutiny 8 that decays 3 a day, so it is mild.

### Re-run — end of Playtest Round 3

| Check | Result |
|---|---|
| `npm run validate` | Content OK — 48 files, 1164 template renders |
| `npm run check` | 145/145 unit + simulation (was 125 before the round) |
| `npm run audit:progression` | all 93 required corrections have ≥ 2 proof routes |
| Playwright (`npm run test:e2e`) | 35/35 passed in one clean run (9.3 min) |
| `npm run test:sweep` | days 1–35, every scene, every case: passed (20.6 min) |
| `npm run build` + `npm run desktop:smoke` | built; booted, no console errors |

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
