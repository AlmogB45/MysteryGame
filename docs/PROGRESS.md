# PROGRESS — handoff file

> A fresh session should be able to continue from here with no memory of earlier conversations.

## Current milestone
**M7 — Act V + endings** (M0–M6 done and tagged)

## Last completed step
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
M7 (Act V, days 32–36, + epilogue day 37 + credits) per docs/STORY_BIBLE.md:
1. Sim `src/sim/act5/` : allies (fisk: Nell's Heron record known + relationship; wynn: Bel's record +
   helpedTeo; tale: metTale + ≥4 songs; quill: ≥2 recovered/pinned deleted posts and not exposed her;
   pim: protectedPim + pimFound; oske: oskeAsked/silent + shown Liesl's record), Heron stamp acquisition,
   forgery scoring (form H-2 Rev 4, Vale Pica, verdigris, G.16 date after 21 March, Carrow signature trace,
   Heron stamp), cart plan (Thursday or 6.IV after the Address, long crate, one warden, Fisk), exposure
   (leak ≥3 evidence items on 5.IV with Quill or desk empty), resolution + fallback (Oske opens Gate Nine),
   `resolveEnding()` → exposure / oskeFate / allies / familiesReunited / certainty.
2. Content `content/acts/act5.yaml`, `content/endings/` (reunion variants by child count, public reunion,
   epilogue lines), Act V dialogues.
3. Scenes: `Plan` (route board), `Forgery` (typewriter mini-game on bg.typewriter_desk), `Infiltration`
   (cart night / leak kiosk / gate), `Reunion` (bg.seed_room → bg.orchard_square, music.reunion),
   `Epilogue` (Reunion Registry desk shift with RR-1 matching cases, amended Wall + headstone RETURNED,
   map rev13), `Credits`. Replace stubs in src/main.ts.
4. Full play-through test on every route (paper, cart, exposure, combos, fallback).
Then M8 polish (plaque photo caption overflow, juice, audio, accessibility, balancing, packaging).

## Work in progress
None.

## Known bugs / notes
- Doc ids come from a module-level counter (UI keys only; not persisted).
- Tutorial card overlaps the booth wall; fine for now.

## Open questions
None.
