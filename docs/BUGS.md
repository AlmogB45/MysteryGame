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

_(none yet — filled in as Round 2 proceeds)_

## Fixed

| ID | Bug | Fix |
|---|---|---|
| B-001 | (Round 1) Map town names drawn over rail lines | Haloed labels, lifted above the dot (`MapView.ts`) |
| B-002 | (Round 1) At A++ text size, one-line entries wrapped onto the label below | Shrink-to-fit instead of wrapping (`DocumentView.ts`) |
| B-003 | (Round 1) Hotspot outlines and focus entries leaked when a room rebuilt its hotspots | `RoomScene.clearHotspots()` |
| B-004 | (Round 1) Full e2e run once lost the dev server mid-run (8 fast failures) | Not reproduced in 3 later full runs; watch |
| B-005 | Papers' grab areas were offset by half the paper (Phaser containers add displayOrigin to the hit test): the top-left quarter couldn't be grabbed, empty desk past the bottom-right could | Hit callback subtracts displayOrigin; audited for every doc type, rotated and folded (`deskfeel.spec.ts`) |
| B-006 | Grab tests for papers didn't exist | `testGrabAudit()` probes 405 points per paper + the corner |
