# ROADMAP

Status legend: `[x]` done & tested · `[~]` in progress · `[ ]` not started. Each milestone ends with a git tag `mN-done`.

## M0 — Foundation
- [x] Save brief to `docs/ORIGINAL_BRIEF.md`
- [x] Tooling: package.json, TS strict, Vite, Vitest, Playwright, ESLint, Prettier
- [x] Docs drafted: GDD, STORY_BIBLE, CHARACTERS, WORLD, SYSTEMS, ART_AUDIO, DECISIONS, ROADMAP, PROGRESS, CONTENT_PIPELINE, CLAUDE.md, README
- [x] Seeded RNG (`src/sim/rng`) + tests
- [x] Calendar (A.L. dates, formats) + tests
- [x] Event bus
- [x] Save system (versioned, migrations, slots, storage adapters) + tests
- [x] Content loader skeleton (YAML → Zod → registry) + templating engine + tests
- [x] Palette + asset manifest + placeholder generator (PNG/WAV) + swap tool + tests
- [x] Pixel-perfect integer-zoom viewport + BaseScene + text helper
- [x] Scene skeleton (all scenes registered, navigable via debug)
- [x] Debug overlay (dev builds)
- [x] Playwright smoke + screenshot harness

## M1 — Opening + desk slice
- [x] Title screen
- [x] Family Portrait naming screen (index cards, pickers, random, 1–3 children)
- [x] Cemetery reveal, carved-stone engraving with player names, rain
- [x] Population generator + Ledger + tests
- [x] Documents model + renderer (draggable, overlapping, z-order, shuffle feel)
- [x] Rules engine + rulebook binder UI
- [x] Cases: model, generator, verdict evaluation + tests
- [x] Stamps (APPROVE/AMEND/REJECT/REFER) with juice
- [x] Cross-reference mode → Findings (n-way, rule clauses, calendar) + tests
- [x] Ledger terminal (query, extract slips, redaction, query log)
- [x] Window petitioner (portrait compositor, dialogue)
- [x] Quota + clock + end-of-day report
- [x] Day 1 authored content
- [x] Screenshots: portrait, cemetery, desk, report

## M2 — Day loop
- [x] Morning: home (newspaper, mail, letters box, radio) → commute (posters, weather, queue, grey coat)
- [x] Evening hub: budget, letters reader, sleep
- [x] Meters (Standing, Scrutiny, money, fatigue, health) + effects + tests
- [x] Random daily events + tests
- [x] Autosave at day boundary, checkpoint retry, game-over screen
- [x] Settings (audio, text size, contrast, font, timer, keys, reduced motion)

## M3 — The Murmur
- [x] Feed simulation (procedural grammar + authored posts) + tests
- [x] Kiosk UI: browse, search (handle/tag/district/date/keyword), profiles
- [x] Censorship: delete rules, tombstones, recovery
- [x] Pin to notebook; reactions to player actions/world flags

## M4 — Deduction & archives
- [x] Knowledge graph + notebook + tests
- [x] Private Ledger pinboard (pin, drag, string)
- [x] Assertions with batch-of-three confirmation + tests
- [x] Archive: card catalogue, keypad clearances, access log, microfiche reader (zoom/pan)
- [x] Map cabinet (editions, overlay compare)
- [x] Pneumatic tube (async arrivals)
- [x] Magnifier, UV lamp, carbon scrub, handwriting overlay tools

## M5 — Acts 1–2 content
- [x] Days 1–15 authored scripts, cases, memos, calls, posts, letters
- [x] Oske's behavior change, Pim's transfer, report/protect choice
- [x] Chapters 1–2 assertions + evidence

## M6 — Acts 3–4 content
- [x] Days 16–31: Garden folklore, maps, census, tonnage, seed requisition, Remembrance Day set-piece
- [x] Selection criteria deduction, Quieting event chapters 4a–4d, family file, mirror plaque
- [x] Chapters 3–4 assertions + evidence; codes Amber/Crimson/Heron

## M7 — Act 5 + endings
- [x] Typewriter forgery mini-game, Heron stamp
- [x] Allies + recruitment conditions
- [x] Paper, Cart, Exposure routes (combinable) + fallback
- [x] Reunion scene (1–3 children), public reunion variants
- [x] Epilogue Reunion Registry shift, amended wall, new map
- [x] Credits

## M8 — Polish
- [x] Juice pass, audio pass
- [x] Accessibility pass
- [x] Balancing (sim-driven)
- [x] Performance
- [x] Desktop packaging
- [x] Automated full play-through (all routes, tests/unit/act5.test.ts) + screenshot set (tests/e2e → screenshots/)

## M9 — Feel, variety, onboarding (post-release request)
- [x] Desk inspection simplified to Papers, Please pair-clicks; red discrepancy strings; QUESTION
- [x] Tactile stamps (lift, lag, press, thump, spatter, varied impressions)
- [x] Fold papers; TIDY
- [x] Randomness: petitioner personalities, tips, bribes, clean runs; new faults (stranger's photo, counterfeit seal, expired permit); paper wear; more events, front pages, wireless, posters, ordinary post; surprises; per-save story details (Amber, Crimson, the family's panel)
- [x] Coach-mark tutorials across the desk, tools, evenings, investigation, Act V; the Clerk's Handbook
- [x] Prologue: the memory at the grave (371 → Monday), two new backgrounds
- [x] Bug pass: map labels, large-text fields, hotspot cleanup

## P2 — Playtest Round 2 (desk redesign, lore, feel)
Round 1 = M9 (finished, tagged `m9-done`). Rationale: docs/DESK_REDESIGN.md. **Done — tagged `p2-done`.**
### 0. Continuity
- [x] Baseline: all tests + play-through run, results in docs/BUGS.md
- [x] docs/DESK_REDESIGN.md written before implementation
### 1. Desk: two stamps, one pen, one thread
- [x] Oske explains the two powers on Day 1 ("whether the paper agrees with itself")
- [x] SO RECORDED / CONTESTED stamps; old stamps removed; Heron Seal (Act V) with its own ink, sound, weight
- [x] Oske's tray (refer as a physical action; always safe; costs time and Standing)
- [x] Pen: circle a field → correction slip (field / true value from seen values / source)
- [x] Slip scoring: full / partial (Oske's note) / wrong reason / false contest (+Scrutiny on Q files)
- [x] Thread: one drag gesture (match / mismatch / can't compare), persists, citable; replaces inspect, handwriting overlay, map overlay
- [x] Desk holds only papers, 2 stamps, pen, thread, terminal, rulebook, lamp; drawer for map cabinet + tube form; carbon and note tools cut (decision recorded)
### 2. Harder, fairer deduction
- [x] No automatic highlighting
- [x] Red herrings with lore reasons (married names, 380 boundary, ration-era dates, old revisions, Fennick ages) + rulebook/world explanations
- [x] Multi-step chain cases
- [x] Source authority; late cases where the Ledger is wrong and a lower source is right
- [x] Fewer, deeper cases; clock rebalanced
- [x] Evening assertions use the thread and slip grammar; batch-of-three kept
- [x] Difficulty: Gentle mode (thread hints)
### 3. Lore and inner life
- [x] Inner voice in the margins at the desk (sparing; can linger)
- [x] Evening journal, first person, tone by act, discoveries recap
- [x] Object memories (heron, lullaby, oranges, rain) in a warm palette
- [x] Dreams between days, growing stranger
- [x] Unsent letters; one delivered late
- [x] Ongoing world events that change cases, rules, feed, paper, street
- [x] Recurring petitioners with arcs; neighbours' lives; colleagues' dramas
- [x] Nightly radio broadcast; articles; posters that change
- [x] District voices; folklore in the street (rhymes, choir, heron graffiti)
- [x] STORY_BIBLE.md and WORLD.md updated
### 4. Stamping
- [x] Imprint at the cursor anywhere, clipped to the paper
- [x] Hold to wind up, release to slam; hit-stop; paper dip; jostle; camera dip; ink spread; variation
- [x] Layered sounds (record / contest / heron); gamepad rumble; reduced motion
### 5. Paper handling
- [x] Exact grab areas (rotated, folded); topmost wins; grab-point drag; rise; hover lift
- [x] Fold only by the corner (own hit area); folded slips keep a corner; keyboard/gamepad focus + activate
- [x] Tests: grab areas vs rendered bounds for every document type, rotated and folded
### 6. Tutorial
- [x] Day 1 through Oske, one thing at a time; Handbook updated; tiered hints on the correction flow
### 7. Testing
- [x] Save migration from the old stamp/tool model
- [x] docs/PROGRESSION.md: every required correction solvable by two routes (+ test)
- [x] Tests: slip scoring, thread, red herrings, grab areas, corner folding, stamp placement/clipping, journal & inner-voice triggers, world events
- [x] Full play-through on all Act V routes + randomized monkey test
- [x] Bugs fixed, docs/BUGS.md updated; Playwright screenshots of the new desk

## P3 — Playtest Round 3 (a full hand play-through)
- [x] One save played by hand through the real UI, prologue to credits (all acts, archive codes found in play, plan, forgery, leak, paper route, reunion, epilogue)
- [x] 31 bugs fixed (B-020…B-050, docs/BUGS.md); regression tests in `tests/unit/playtest3.test.ts` and `tests/e2e/finale.spec.ts`
- [x] Journal days take `variants`; authored corrections take `orNone`; RoomScene `escapeOverlay()` hook
- [x] Art for the placeholders the play-through noticed most (bed, window rain, kiosk plate) — done in P6

## P4 — Playtest Round 4 (a hand play-through and an RNG comparison)
- [x] One save played by hand through the real UI, prologue to credits; a second seed compared headlessly (`tools/rng-compare.ts`)
- [x] 25 bugs fixed (B-051…B-075, docs/BUGS.md); regression tests in `tests/unit/playtest4.test.ts` and `tests/e2e/playtest4.spec.ts`
- [x] Reveal safety nets and pacing (D-036…D-039): her hand, tube capsules, Oske at the Wall, the plan every Act V evening, archive cards filed by act, the grey coat
- [x] Economy tightened (D-040)
- [ ] A drawn signature per known hand; per-seed dreams and wireless; Standing with consequences

## P5 — Round 5 (simpler mechanics, more rewarding solving, clipping and polish)
- [x] The thread needs no mode (click, click); the map cabinet and the cork board follow
- [x] CONTESTED asks which end of your thread is wrong; the slip fills itself; the pen for the rest
- [x] Comparisons that let a thread carry a missing paper, a permit (either end), a false seal
- [x] Corrections pencilled onto the paper; EXACT / HALF-RIGHT; a day sheet with every case; CERTAIN stamps down
- [x] Text audit tool (`npm run audit:ui`); 17 clipping/overlap faults fixed (B-076…B-092)
- [x] Tutorials, handbook and case lessons rewritten for the new flow

## P6 — Round 6 (finished rooms, people who walk in, the Handbook)
- [x] Finished-look art: the flat (morning and night), Coalgate, the Murmur kiosk and its screen (`tools/art/rooms.ts`); the coal queue in coats and hats
- [x] Petitioners walk in side-on and turn to face the clerk; turn and walk off (D-047)
- [x] The Clerk's Handbook: five chapters, one-line facts, a CROSS-REFERENCE button on every fact; the page lies on the desk as a thread end (D-044)
- [x] Pages that check: the map of Anselbury, the Ledger prefixes, sanctions (the Coal Order, the Elders' Dole); generated faults `unknown-place`, `prefix-slip`, `barred` with two routes each (D-045, D-046)
- [x] Tests: `tests/unit/handbook.test.ts` (12), `round5.spec.ts` drives the Handbook with the real mouse
- [ ] Replace placeholder art elsewhere (desk booth, archive, wall) to the same finish as the rooms

## P7 — Round 7 (two papers, heavy stamps, pins, voices)
- [x] Everyday business is an Identity Booklet + one colour-coded Permit with its own printed condition (D-048, D-049)
- [x] Near misses and the 380 boundary keep it a deduction; a gentler first week (D-050, D-051)
- [x] The Handbook: permit pages with swatches; story-form pages only on their days (D-052); the wall notice is a permit key
- [x] Stamps redrawn and carried on a spring; the slam's hit-stop, shake, shockwave, recoil; synthesised thump (D-053)
- [x] Thread pins, a taut thread, MISMATCH with a sting; a reading tag on hover
- [x] Muttering voices for petitioners and speakers (D-054)
- [x] Tests: `tests/unit/round7.test.ts`, `tests/e2e/round7.spec.ts`; bugs B-099…B-106
- [ ] Rewrite the story's own cases as booklet + permit where the story allows (they keep their papers for now)

## P8 — Round 8 (stories at the window, the evening board, readable text)
- [x] The stamp never disappears when carried (B-107); a stamp can be dragged from the rack onto the permit
- [x] COMPARE: the red thread in its own box by the Handbook (TAB) (D-055)
- [x] The request on a tag on the counter; papers one at a time; Class printed only when it isn't General (D-056)
- [x] Readable text: labels and UI in Atkinson Hyperlegible, nothing under 5 px (D-057)
- [x] 72 petitioners with stories of their own, comic to tragic, the story's share growing; series that come back (D-058)
- [x] The evening is the board: the day's notes pinned up, piece it together, it adds up, the story's turns on black (D-059, D-061)
- [x] No budget screen: the household pays its own way; money asks plain questions (D-060)
- [x] A calendar leaf for each new day, the act's name, the headline (D-062)
- [x] The opening tutorial rewritten for all of it
- [x] Tests: `tests/unit/round8.test.ts`, `tests/e2e/round8.spec.ts`; `tools/vignette-report.ts`, `tools/make-save.ts`; bugs B-107…B-114
- [ ] More story-bearing vignettes for days 26–31 (story-heavy days leave few ordinary places)


## P9 — Round 9 (the window in the office's lore, a mechanic every day, the Customs House after hours)
Design: docs/ROUND9.md.
- [x] Office polish: the booth, desk top and archive repainted (`tools/art/office.ts`); the quota card's key no longer under its pin; the stamp rack's names, the tray, the slip pad at 5 px; the tutorial note pinned on the wall, not over the papers; the thread no longer runs to the corner when the pointer leaves; the "elderly" voice only for the old
- [x] The Closing Act: why permits come to Closed Records (Oske, day 1; three Duties pages); why papers come wrong, in the bearer's words (QUESTION / ASK); what they say going
- [x] Day 5: closed numbers (the terminal look-up; Oske's tray); the fairness bot makes the check (553/553)
- [x] Day mechanics: the power cut (11), under Oske's eye (15), the census return (22–27), Mr Fell's stopwatch (27–34), two ledgers (33); every working day named with its mechanic (docs/ROUND9.md §2)
- [x] After Hours: the Customs House at night (`AfterHours`, `src/sim/night/`, `content/night/night.yaml`): the porter's round, hiding, the lamp, five escape-room puzzles; a bot proves each solvable unseen in one night
- [x] Tests: `tests/unit/round9.test.ts`, `tests/e2e/round9.spec.ts`; the fairness bot (census, closed numbers); UI audit steps for the night and the day mechanics; bugs B-115…B-125

## P10 — Round 10 (mobile: iPhone and iPad)
Design: docs/MOBILE.md.
- [x] Sharp on Retina: the touch-screen canvas is drawn in device pixels (1920×1080 on both targets)
- [x] Two fingers look closer: a pinch zoom of the whole canvas in every scene; one finger keeps playing; a pinch never clicks; 1× resets
- [x] No keys on a touch screen: labels, stamp plates, tutorials and case hints; "tap"; a phone starts at text size A++
- [x] Typing: the soft keyboard's input shows as a bar above the keyboard; lock wheels turn by dragging or tapping their face
- [x] Home-screen app: web manifest, icon (`tools/make-icons.ts`), full screen; `npm run mobile` / `mobile:preview` serve it to a phone on the Wi-Fi
- [x] Tests: `tests/e2e/mobile.spec.ts` (WebKit, iPhone and iPad), `tests/e2e/mobile-pinch.spec.ts` (two-finger touches), `tests/unit/mobile.test.ts`; `tools/mobile-tour.ts`; bugs B-126…B-130
- [x] Away from home: GitHub Pages from the `gh-pages` branch (the repo made public at the maintainer's request; `npm run deploy:pages`)

## P11 — Round 11 (readable lessons, his thoughts, the flat and the street, the cemetery, developer mode)
Design: docs/ROUND11.md, docs/DEVMODE.md.
- [x] Developer mode in every build: the DEV badge, a jump to any day and part (played through by a careful clerk), the current game's tools (answers, solve, end shift, next morning, meters, board, codes, tools, hints)
- [x] Readable lessons: wider cards, larger type, a page lesson a paragraph at a time; Oske's desk note printed
- [x] His thoughts as they happen (asides in the morning, on the street, in the evening, at night) and desk thoughts for the days; about 55 asides, 9 day thoughts
- [x] The story clearer: the notebook of what he knows (the journal's notes, story order, paged), twelve new notes between the reveals
- [x] Loss and no closure: the cemetery's second line; the flat's objects (the photograph's square, her coat, the heights on the door frame, the bed, the lamp, one plate); a darker flat and street
- [x] The flat and the street useful: breakfast at the stove, the rent tin, Vida Prest's kiosk (tea, a line a day, tips on the board)
- [x] The cemetery, headstone and mourner repainted (`tools/art/cemetery.ts`)
- [x] Wording: the tutorials rewritten; tests `round11.test.ts`, `devmode.test.ts`, `round11.spec.ts`; UI audit steps; bugs B-132…B-135

## P12 — Round 12 (text that clips, full screen)
- [x] The UI audit as an iPhone and an iPad in WebKit; new checks: clipped letters, off the paper / under the dog-ear, under the ☰; the sweep runs them on every case at A++
- [x] Every clip found fixed (B-136…B-143): padding for descenders and slanted faces, paper headings clear of the corner, Oske's note clear of the ☰, the margin note above the tag, the family caption
- [x] Full screen: a button on the title, in the pause menu and in Settings; iPhone Safari shows how to Add to Home Screen; nothing on the home-screen app

## P13 — Round 13 (reactions to the verdict, more people, a visit to the closed)
Design: docs/ROUND13.md.
- [x] Parting lines chosen at the verdict by outcome (recorded, waved through, caught, contested clean, trayed, trayed needlessly) and tone (funny, angry, sad, neutral); the tone in the bubble's ink
- [x] Eight new personalities with tone leanings (15 in all)
- [x] A new tray fault from day 16: a Visitation Permit's host closed in the Ledger (`host-dead`, rule `core.host`), proved by the fairness bot
- [x] The sweep's remaining text faults fixed, and the permit bot's redraw exception (B-144…B-150); tests `round13.test.ts`

## P14 — Round 14 (more to catch, the lamp, days with meaning, the night made clearer, Help)
Design: docs/ROUND14.md.
- [x] Four new faults: void if altered (lamp), outlasting the booklet, VOID in violet ink (UV), the Varrow quarantine; bot 824/824 EXACT
- [x] The needle: pins at the entry's margin; the pen: a pencilled preview, proof then true value asked in turn
- [x] Shorter days (16:30, four at most); a circular on every working day without a memo
- [x] The Archive and the night explained in the story; cabinets labelled; TONIGHT, plan marks, glints; night rooms repainted lighter
- [x] Help button with vague hints for every board assertion
- [x] Prologue dialogue rewritten where it made no sense
- [x] Screenshot tour of every part (`tools/segment-tour.ts`); tests `round14.test.ts`; bugs B-151…B-157

## P15 — Round 15 (escape rooms after hours, the Archive's secret, a text pass)
Design: docs/ROUND15.md.
- [x] Every night lock answerable from clues in the building; knowing beforehand only saves time
- [x] Two new rooms: the clock room (set the stopped clock; Pim's notebook; the chime card) and the boiler room (bank the valves; the coal chute out; the stoker's book)
- [x] Night rooms re-dressed and lit; the plan redrawn with the new rooms
- [x] The Archive deepens act by act; Drawer 0 (KEPT) and the Ledger's first fair copy of 372
- [x] Text that didn't make sense fixed (B-159…B-161); screenshot tour of 33 parts; tests round15.test.ts

## P16 — Round 16 (the story streamlined; the booklet; notices; deeds; how he finds out)
Design: docs/ROUND16.md, docs/STORY_BIBLE.md.
- [x] Canon: the Jubilee excursion, 379, nine years, older children, the Hall of Records, the Belvedere Gardens, the Draw
- [x] The Recording Act; closed numbers removed; Oske's tray explained vaguely
- [x] The booklet: Map, eight Laws, Notices, Forms, Office
- [x] Day notices (closures, graces, sanctions, condition changes) pinned on the board
- [x] Property Registration and deeds (Law 7), the seller looked up at the terminal
- [x] Anomalies that always come; sealed letters in the tray; the street preacher; Varrow now
- [x] The request said at the window (no tag; ASK repeats it); Oske's letter as a paper among the rest
- [x] Phase 4 follow-ups: the story forms (L-12, R-3, D-1, P-4, Q-9, M-7, RR-1) say their request too; the letter's cards in the string table; a letter put in the tray or opened stays so on a replayed day (`Game.trayLetter`, Scrutiny once); Oske on the Varrow notice (day 18); Hallow's children on the special; the 6:10's date and Garrity's line made canon

## P17 — Round 17 (the thread and the pen; cases with more in them; the Lawbook on one page; the wall; instruments; trouble at the window)
Design: docs/ROUND17.md.
- [x] Phase 1: the thread as string (pins, tags, magnet, drag to tie, pull a pin out); the pen in the hand, its circle on the paper, the slip as a short card beside it
- [x] Phase 2: typos in every entry; forgeries crude and careful, against the specimen; booklets from districts on no map
- [x] Phase 3: the Laws on one spread; plain notices; the office wall board
- [x] Phase 4: instruments (the loupe, the reagent) and forgeries only they show
- [x] Phase 5: the Dog Licence; reactions with consequences (the gun, the shutter, the guards; ink, snatching, a faint)

## P18 — Round 18 (the string that follows the hand; photographs; notices that change the day; Help about now)
Design: docs/ROUND18.md.
- [x] The thread as a rope (D-091)
- [x] Photographs torn out, a lookalike's, put back (D-092)
- [x] Notices with who/do/verb; papers at ASK, the tray, the look-up; the hall full of the people a notice is about (D-093)
- [x] Help at the desk and at night (D-094)
- [x] The gallery: a screenshot of every kind of case, notice and incident (`--grep @gallery`)
