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
M6 continues. DONE in M6 so far: engine hooks (scheduled tube deliveries `tube:` in day scripts, clipped
images on papers `image`/`imageOverlay`, doc `beat`/`beatOn` dialogues, SEAL verdict via rule `seal:`,
`shiftEnd`, `eveningScene`), songs (content/songs/songs.yaml), Act III days 16–23 (content/acts/act3.yaml),
chapter 3, Act III/IV posts, form_s1 + cart_licence doc types, new entities.
NEXT:
1. `content/acts/act4.yaml` (days 24–31): d24 Vane (L-12 subject vane APPROVE + statement extraDoc,
   entities clue.ward-c/date.stides-eve/cause.carried-out/place.ward-c); d25 unlock seal + memo rule with
   `seal: [qclass]` + Toll Q-9 with pay-slip extraDoc (clue.toll-paid, person.annis); d26 Babb form_s1
   statement (STORY, expected [APPROVE, REFER], clue.sand-coffins, cause.sand); d27 Garrity form_s1
   (clue.never-ran, place.rise-spur); d28 Sunday; d29 scheduled tube: family file (Heron Register extract,
   signature hand oske, beat 'hand.oske.family') + Pim's note; d30 tube: photo doc image photo.plaque with
   imageOverlay names incl. {protagonist.upper}, back reads "For Papa. Every year."; d31 shiftIntro
   oske.d31 confrontation (ask/accuse/silent) + evening brannock.d31 giving song four-bells (code 4910);
   dialogues assist.act4. Chapter 4 (4a–4d + family, gate 9) in content/assertions/chapter4.yaml.
2. Scenes: `Wall` (Remembrance night, bg.wall_night, img.wall_panel: family on Panel 22; Oske at Panel 7
   Row 32 → learn clue.oske-liesl + allow Crimson 0732; choir → collect song:lantern-carol) and
   `Collection` (songs, papers, mail, maps, photos from state.collections). Register both in src/main.ts.
3. Extend tests/unit/playthrough.ts `tryKnownCodes` (crimson after clue.oske-liesl, heron after
   clue.four-bells) and add tests/unit/acts34.test.ts like acts12.test.ts. Then commit + tag m6-done.
Then M7 (Act 5, routes, reunion, epilogue, credits) and M8 (polish, packaging, full play-through).

## Work in progress
None.

## Known bugs / notes
- Doc ids come from a module-level counter (UI keys only; not persisted).
- Tutorial card overlaps the booth wall; fine for now.

## Open questions
None.
