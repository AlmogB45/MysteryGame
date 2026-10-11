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
