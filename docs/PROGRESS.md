# PROGRESS — handoff file

> A fresh session should be able to continue from here with no memory of earlier conversations.

## Current milestone
**M0–M9 done and tagged; P2 — Playtest Round 2 done and tagged `p2-done`.** The game is complete and playable start to finish.

## Last completed step
P2 (docs/DESK_REDESIGN.md, ROADMAP "P2"):
- **Desk:** two powers — SO RECORDED / CONTESTED (+ correction slip) — and Oske's tray; the Heron Seal in Act V only. Old rulings live on inside the sim (`src/sim/cases/verdict.ts`). Pen → pink slip (entry / true value from values seen / proof), scored full / partial / wrong reason (`slip.ts`). One neutral red thread (`thread.ts`) at the desk, on the cork board (card→card, card→blank) and in the map cabinet (edition→edition). Tools merged: lamp (magnifier/UV/carbon), drawer (maps, tube), notebook (known hands). Tactile stamping (hold/slam, hit-stop, dip, jostle, ink spread into the paper's own texture), exact grab areas, folding only by the dog-ear corner.
- **Deduction:** no auto-highlighting; six kinds of red herring explained in the rulebook (incl. the Saltmere flood grace); chains (Merrin, Rook, D-1, M-7); late cases where the Ledger is wrong; fewer, deeper cases; Gentle mode; tiered hints; every required correction has ≥2 routes (`npm run audit:progression` → docs/PROGRESSION.md).
- **Inner life and world** (`content/story/`, `src/sim/story/innerLife.ts`, `src/ui/innerLife.ts`): margin thoughts, journal, memories, dreams, unsent letters (one delivered in Act V), seven world-event arcs, street life, neighbours, colleagues, nightly broadcast; Coyle's day-11 return; epilogue lines for the clerk's corrections.
- **Saves:** state v2 migration (old stamp names → actions; journal + letters).
- **Tests:** 125 unit/simulation tests incl. `desk-model`, `progression`, `innerlife`, `monkey` (random play on 4 seeds, two kept alive to day 36, save round-trip each night); Playwright `deskfeel` (new desk, stamp placement/clipping, corner folding with the real mouse and keyboard, grab audit), `deduction` (pinboard thread, map thread), `innerlife` (margins, journal, letter, memory, wireless, dream, street).

**Pre-playtest bug pass (after P2):** B-017 (papers off screen), B-018 (hit-stop timer could freeze tweens), B-019 (ESC didn't pause at the desk; now pauses, no mid-shift save) fixed; new opt-in `npm run test:sweep` plays every day through every scene. See docs/BUGS.md.

## Exact next step (optional — nothing is broken)
1. Playtest Round 3 — see the suggestions at the end of the P2 report (docs/BUGS.md lists open items).
2. Replace placeholder art/audio (`npm run assets:swap`, docs/ART_AUDIO.md §3); the margin scrap, journal and dream would benefit most.
3. Writing pass: more margin thoughts for generated cases, more district voices in petitioner lines.

## Work in progress
None.

## Known bugs
See docs/BUGS.md ("Open").

## Open questions
None.
