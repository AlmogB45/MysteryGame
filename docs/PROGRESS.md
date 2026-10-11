# PROGRESS — handoff file

> A fresh session should be able to continue from here with no memory of earlier conversations.

## Current milestone
**M2 — Day loop** (M0, M1 done and tagged)

## Last completed step
M1: Title → Family Portrait (pickers, random, 1–3 children) → Cemetery (engraved names, rain, wind-down)
→ Desk shift for Day 1 (petitioners, documents, cross-reference Findings, terminal, rulebook, stamps,
phone call, clock, quota, citations, end-of-day report). Sim: population (~3k, Selection, Heron Register),
Ledger view with amendments, analyzer (truth), case generator (validated against analyzer), crossref,
shift engine, story director (day scripts + procedural), idempotent day planning.

## Exact next step
M2: build `Home` (morning flat: newspaper, mail, letters box, radio) and `Commute` (posters, weather,
kiosk stub, grey coat) scenes, then `Evening` hub (budget, letters reader, sleep), then meters/economy
day-boundary logic in sim (`Game.sleep()`), random events, autosave + checkpoint retry + game over,
Settings + SaveLoad overlays. Replace the stubs in `src/main.ts` as each is built.

## Work in progress
None.

## Known bugs / notes
- Doc ids come from a module-level counter (UI keys only; not persisted).
- Tutorial card overlaps the booth wall; fine for now.

## Open questions
None.
