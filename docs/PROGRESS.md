# PROGRESS — handoff file

> A fresh session should be able to continue from here with no memory of earlier conversations.

## Current milestone
**M0–M9 done and tagged; P2 — Playtest Round 2 done and tagged `p2-done`; Playtest Rounds 3 and 4 (full hand play-throughs) done.** The game is complete and playable start to finish.

## Last completed step
P2 (docs/DESK_REDESIGN.md, ROADMAP "P2"):
- **Desk:** two powers — SO RECORDED / CONTESTED (+ correction slip) — and Oske's tray; the Heron Seal in Act V only. Old rulings live on inside the sim (`src/sim/cases/verdict.ts`). Pen → pink slip (entry / true value from values seen / proof), scored full / partial / wrong reason (`slip.ts`). One neutral red thread (`thread.ts`) at the desk, on the cork board (card→card, card→blank) and in the map cabinet (edition→edition). Tools merged: lamp (magnifier/UV/carbon), drawer (maps, tube), notebook (known hands). Tactile stamping (hold/slam, hit-stop, dip, jostle, ink spread into the paper's own texture), exact grab areas, folding only by the dog-ear corner.
- **Deduction:** no auto-highlighting; six kinds of red herring explained in the rulebook (incl. the Saltmere flood grace); chains (Merrin, Rook, D-1, M-7); late cases where the Ledger is wrong; fewer, deeper cases; Gentle mode; tiered hints; every required correction has ≥2 routes (`npm run audit:progression` → docs/PROGRESSION.md).
- **Inner life and world** (`content/story/`, `src/sim/story/innerLife.ts`, `src/ui/innerLife.ts`): margin thoughts, journal, memories, dreams, unsent letters (one delivered in Act V), seven world-event arcs, street life, neighbours, colleagues, nightly broadcast; Coyle's day-11 return; epilogue lines for the clerk's corrections.
- **Saves:** state v2 migration (old stamp names → actions; journal + letters).
- **Tests:** 125 unit/simulation tests incl. `desk-model`, `progression`, `innerlife`, `monkey` (random play on 4 seeds, two kept alive to day 36, save round-trip each night); Playwright `deskfeel` (new desk, stamp placement/clipping, corner folding with the real mouse and keyboard, grab audit), `deduction` (pinboard thread, map thread), `innerlife` (margins, journal, letter, memory, wireless, dream, street).

**Pre-playtest bug pass (after P2):** B-017 (papers off screen), B-018 (hit-stop timer could freeze tweens), B-019 (ESC didn't pause at the desk; now pauses, no mid-shift save) fixed; new opt-in `npm run test:sweep` plays every day through every scene. See docs/BUGS.md.

**Playtest Round 3 (12–13.X.2026):** one save played by hand through the real UI from the prologue to the credits
(all five acts, archive codes found in play, the plan, a forgery that passed, the leak, the paper route, the
reunion, the epilogue). 31 bugs found and fixed as B-020…B-050 (docs/BUGS.md), mostly things a new player would
trip on: a soft-lock with the timer off, the proof picker cut short, a journal that remembered things the player
never did (journal days now take `variants`), the Crimson code spoken aloud a week early, repeated street life,
names shared between strangers and story people, and an Act V plan that could be slept through.
Regression tests: `tests/unit/playtest3.test.ts` (20 tests), `tests/e2e/finale.spec.ts` (the plan opens).

**Playtest Round 4 (13–14.X.2026):** a second full hand play-through (seed P4XNMJ8H, three children, prologue to
credits, all three Act V routes) and a two-seed RNG comparison (`npx tsx tools/rng-compare.ts [seedA] [seedB]`:
seed A replays identically; seed B differs in per-save codes, town, cases, street and surprises). 25 bugs
fixed as B-051…B-075 (docs/BUGS.md): stale Phaser scene data (a phantom +8 Scrutiny on every archive visit),
threads from the face lost after moving a paper, the keyboard stamp hitting the wrong paper, world-event news
wrapping round, journal false memories, repeating surprises, re-married petitioners. Reveal pacing reworked
(D-036…D-040): key discoveries have safety nets (her hand on the seed requisition, tube capsules at the bell,
Oske at the Wall, the plan every Act V evening), the archive files later acts' papers when those acts begin,
the grey coat appears after illicit archive access, a tighter purse. Regression tests:
`tests/unit/playtest4.test.ts` (11), `tests/e2e/playtest4.spec.ts` (6).

**Round 5 — simpler mechanics, clipping and polish (9.XII.2026):** the desk's contest flow rebuilt
(docs/DESK_REDESIGN.md §11, D-041…D-043). The thread needs no mode: click an entry, then another. CONTESTED
opens Oske's card — *which entry is wrong?* — listing both ends of the clerk's own disagreeing threads; the
chosen end's slip fills itself from the other end (`Shift.contestOptions()`). The pen remains, out for one
click, for faults no thread shows (3% of generated contests; `tools/thread-coverage.ts`). New comparisons: a
clause listing a form's papers against the request (what's missing), a permit clause from either end (B-076),
a seal against the seals clause. Corrections that go through are struck out in red pencil on the paper with
the true value above and an EXACT/HALF-RIGHT stamp on the slip; the day sheet lists every case. The cork board
ties cards by dragging from a pin; CERTAIN stamps down on a confirmed batch. A text audit tool
(`npm run audit:ui`) found and fixed 17 clipping/overlap faults (B-076…B-092), most at text scale 1.3.
Then polish (B-093…B-097): petitioners seen through the glass only, papers fanned down the desk, the coach
taking an eager action, key names as players read them, one-click look-ups at the terminal for the names and
numbers on the case's papers, a thread that twangs when tied, a pencil tally on the quota board, and new
placeholder art for the flat (bed, window) and the kiosk.
Tests: `tests/unit/round5.test.ts` (10), `tests/e2e/round5.spec.ts` (3). The last of Oske's hints names
the one thread to pull (`threadRoute()` in solve.ts) when one can show the fault.
Verified: 166 unit, 44/44 e2e, the all-days sweep, progression audit, build, desktop smoke, the UI audit at
text scale 1 / 1.15 / 1.3 and the readable font; and a bot that played all 35 days through the contest card
(every contest EXACT: 110 by one thread, 4 by the pen).

## Exact next step (optional — nothing is broken)
1. Replace the placeholders the play-through noticed most: the bed, the rain painted into the window, the kiosk's empty plate.
2. Replace placeholder art/audio (`npm run assets:swap`, docs/ART_AUDIO.md §3); the margin scrap, journal and dream would benefit most.
3. Writing pass: more margin thoughts for generated cases, more district voices in petitioner lines.
4. Give each known hand its own signature drawing (now all signatures share one font, so "Not the same hand" can only be taken on the thread's word); per-seed variety for dreams and the evening wireless; a use for Standing beyond the pay bonus.

## Work in progress
Round 6 (9.XII.2026): finished-look art for the flat, Coalgate and the Murmur kiosk (`tools/art/rooms.ts`); petitioners walk in side-on and turn to face the clerk (`src/ui/walker.ts`). Next: the Handbook and its CROSS-REFERENCE button.

## Known bugs
See docs/BUGS.md ("Open").

## Open questions
None.
