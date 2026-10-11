# PROGRESS — handoff file

> A fresh session should be able to continue from here with no memory of earlier conversations.

## Current milestone
**M0–M8 done and tagged; M9 (feel, variety, onboarding — a post-release request) done and tagged `m9-done`.** The game is complete and playable start to finish.

## Last completed step
M9: Papers-Please inspection (pair-clicks, red strings, QUESTION), tactile stamps, folding/TIDY, petitioner
personalities/tips/bribes/clean runs, new desk faults (stranger's photo, counterfeit seal, expired permit),
more events/front pages/post/surprises, per-save Amber/Crimson/Wall panels (src/sim/world/worldvars.ts),
coach-mark tutorials + the Clerk's Handbook (content/tutorials), the prologue (src/scenes/Prologue.ts,
content/prologue), map-label and large-text fixes. Docs: SYSTEMS §Inspect/§14/§15, DECISIONS D-021..D-025.

Earlier: M8: Electron desktop shell (app:// protocol), per-act music, balance tests, keyboard stamping, accessibility
check, finale e2e tests, README. 88 unit/simulation tests and 20 Playwright specs pass; `npm run desktop:smoke` boots.

## Exact next step (optional improvements — nothing is broken)
1. Replace placeholder art/audio with final assets via `npm run assets:swap` (docs/ART_AUDIO.md §3).
2. Writing pass: more procedural petitioner lines per district; more Murmur grammar; more authored posts in Act V.
3. Installer: `npx electron-builder --win` (D-018).
4. Localization: strings already go through `content/strings/en.yaml` / `t()`; authored content would need per-language YAML.
5. Known small issues: at text scale A++ some document labels crowd their values; map town labels can touch
   district labels; the Wall scene re-creates hotspots on "Walk along" (harmless).

## Work in progress
None.

## Known bugs
None known that block play. See "Known small issues" above.

## Open questions
None.
