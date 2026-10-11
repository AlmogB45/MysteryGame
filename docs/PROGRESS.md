# PROGRESS — handoff file

> A fresh session should be able to continue from here with no memory of earlier conversations.

## Current milestone
**M8 — Polish** (M0–M7 done and tagged)

## Last completed step
M7: Act V sim (src/sim/act5/act5.ts: allies, Heron stamp, forgery checks, cart, leak, resolution with
Oske fallback), Act V + epilogue content (act5.yaml, endings.yaml, allies.yaml), Reunion Registry RR-1 cases,
scenes Plan, PlanDialogue, Forgery, Infiltration, Reunion, Epilogue, Credits. tests/unit/act5.test.ts plays
Acts I–V + epilogue on every route and the fallback.

M6: Acts III–IV (content/acts/act3.yaml, act4.yaml), chapters 3 and 4a–4f, songs + Collection scene,
Wall scene (Remembrance night), seed requisition with hand beat, family file + Oske's hand, plaque photo,
Oske confrontation, Brannock's Four Bells (Heron 4910). Headless clerk reaches day 32 certain for 1–3 children.

M5: Acts I–II authored (content/acts/act1.yaml, act2.yaml, characters/citizens.yaml, rules/act1_2.yaml,
assertions/chapter2.yaml, feed posts, mail). Hatch conversations, conditional mail, desk papers at shift
start, backdated-certificate referral, sim dialogue resolver (src/sim/story/dialogue.ts), headless clerk
(tests/unit/playthrough.ts) playing days 1–15.

M4: knowledge entities (content/entities), deduction chapters with batch-of-three confirmation + soft
gate assists, Pinboard scene (cards, string, assertion sheet), archive content (Grey/Amber 1411/Crimson 0732/
Heron 4910) + Archive scene (keypad, drawers, microfiche reader, access log falsify), map editions +
map cabinet, desk tools (magnifier, UV, carbon scrub, handwriting compare, tube requests/deliveries, note-it).

M3: the Murmur — deterministic procedural chatter per district (grammar in content/feed/grammar.yaml),
authored story posts (content/feed/posts_*.yaml) with conditions, search (@ # in: day:), profiles,
censorship (afterDays/onViewAuthor/onPin/onFlag) with tombstones + recovery, copy-to-notebook; kiosk
scene from Commute (morning) and Evening (night).

M2: Home (post, newspaper, letters tin, wireless), Commute (posters, weather, queue, grey coat), Evening
(budget with extras, letters, sleep → night report), Game.sleep() economy/health/debt, random events,
game over (reassigned/collapse/evicted) with checkpoint retry from the morning autosave, Pause/Settings
(volumes, text size, timer, contrast, readable font, motion, patterns, fullscreen, key remap)/SaveLoad.

## Earlier
M1: Title → Family Portrait (pickers, random, 1–3 children) → Cemetery (engraved names, rain, wind-down)
→ Desk shift for Day 1 (petitioners, documents, cross-reference Findings, terminal, rulebook, stamps,
phone call, clock, quota, citations, end-of-day report). Sim: population (~3k, Selection, Heron Register),
Ledger view with amendments, analyzer (truth), case generator (validated against analyzer), crossref,
shift engine, story director (day scripts + procedural), idempotent day planning.

## Exact next step
M8 polish:
1. Fix known visual issues: plaque photo caption overflow (doc.photo body), forgery checklist hints,
   map label overlaps, tutorial card placement.
2. Juice/audio pass: music per act (strings_tense from Act II), radio motif broken in Act III, desk sfx review.
3. Accessibility pass: verify text scale/readable font/high contrast in Desk + Pinboard; keyboard path
   through Plan/Forgery; reduced motion.
4. Balancing: run the headless clerk with mistakes (accuracy 0.7) across 36 days; tune pay/costs.
5. Performance: population generation time, Murmur feed caching.
6. Desktop packaging (Electron; no Rust toolchain) — `desktop/` + npm script.
7. Playwright full UI walkthrough of key moments into screenshots/ (keep existing specs).
8. Final README "how to run/build", summary for the user.

## Work in progress
None.

## Known bugs / notes
- Doc ids come from a module-level counter (UI keys only; not persisted).
- Tutorial card overlaps the booth wall; fine for now.

## Open questions
None.
