# PROGRESS — handoff file

> A fresh session should be able to continue from here with no memory of earlier conversations.

## Current milestone
**M6 — Acts III–IV content** (M0–M5 done and tagged)

## Last completed step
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
M6: write `content/acts/act3.yaml` (days 16–23) and `act4.yaml` (24–31) per docs/STORY_BIBLE.md:
UV + heron watermark (Joss Harrow, d16), map cabinet unlock (d17) + census/tonnage/postal sheets,
Tale + songs (`content/songs/`, collection book scene `Collection`), the seed requisition in the wife's
hand (d19, handwriting match → first colour, `photo.seed_packet`), Remembrance Day set-piece (d20: special
shift + Memorial Wall evening scene `Wall`, Oske at Panel 7 Row 32 → Crimson 0732), Amber archive criteria,
Fisk + cart manifest (d22), deletion spree (d23); Act 4 case chapters 4a–4d (Vane, Toll, Babb, Garrity),
SEAL stamp (d25), Crimson rosters (d28), family file + Oske signature (d29, via Pim's capsule), mirror
plaque photo (d30, `photo.plaque` with protagonist's name overlay), Oske confrontation (d31) + Heron code
rhyme (4910). Chapters 3 and 4a–4d + family assertions; gate assists `assist.act3`, `assist.act4`.
Headless test pattern: tests/unit/acts12.test.ts + tests/unit/playthrough.ts (extend `tryKnownCodes`).

## Work in progress
None.

## Known bugs / notes
- Doc ids come from a module-level counter (UI keys only; not persisted).
- Tutorial card overlaps the booth wall; fine for now.

## Open questions
None.
