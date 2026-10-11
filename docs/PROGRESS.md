# PROGRESS — handoff file

> A fresh session should be able to continue from here with no memory of earlier conversations.

## Current milestone
**M4 — Deduction & archives** (M0–M3 done and tagged)

## Last completed step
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
M4: (1) sim `src/sim/deduction/` — assertions content schema (chapters, slot types, answers), option
pools from knowledge entities (+ entity catalogue `content/entities/`), batch-of-three confirmation,
notebook → pinboard pins/strings; (2) `Pinboard` scene (Evening hotspot already wired when tool
'pinboard' unlocked); (3) archives: catalogue/drawers/fiche content, clearance codes Grey/Amber/Crimson/
Heron, access log + falsify, `Archive` scene (Evening door when tool 'archive'); (4) desk tools:
magnifier, UV lamp, carbon scrub, handwriting overlay, pneumatic tube requests/arrivals, map cabinet.
Note: Murmur posts can be copied into the notebook already (`Game.pinPost`).

## Work in progress
None.

## Known bugs / notes
- Doc ids come from a module-level counter (UI keys only; not persisted).
- Tutorial card overlaps the booth wall; fine for now.

## Open questions
None.
