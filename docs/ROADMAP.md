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
- [ ] Title screen
- [ ] Family Portrait naming screen (index cards, pickers, random, 1–3 children)
- [ ] Cemetery reveal, carved-stone engraving with player names, rain
- [ ] Population generator + Ledger + tests
- [ ] Documents model + renderer (draggable, overlapping, z-order, shuffle feel)
- [ ] Rules engine + rulebook binder UI
- [ ] Cases: model, generator, verdict evaluation + tests
- [ ] Stamps (APPROVE/AMEND/REJECT/REFER) with juice
- [ ] Cross-reference mode → Findings (n-way, rule clauses, calendar) + tests
- [ ] Ledger terminal (query, extract slips, redaction, query log)
- [ ] Window petitioner (portrait compositor, dialogue)
- [ ] Quota + clock + end-of-day report
- [ ] Day 1 authored content
- [ ] Screenshots: portrait, cemetery, desk, report

## M2 — Day loop
- [ ] Morning: home (newspaper, mail, letters box, radio) → commute (posters, weather, queue, grey coat)
- [ ] Evening hub: budget, letters reader, sleep
- [ ] Meters (Standing, Scrutiny, money, fatigue, health) + effects + tests
- [ ] Random daily events + tests
- [ ] Autosave at day boundary, checkpoint retry, game-over screen
- [ ] Settings (audio, text size, contrast, font, timer, keys, reduced motion)

## M3 — The Murmur
- [ ] Feed simulation (procedural grammar + authored posts) + tests
- [ ] Kiosk UI: browse, search (handle/tag/district/date/keyword), profiles
- [ ] Censorship: delete rules, tombstones, recovery
- [ ] Pin to notebook; reactions to player actions/world flags

## M4 — Deduction & archives
- [ ] Knowledge graph + notebook + tests
- [ ] Private Ledger pinboard (pin, drag, string)
- [ ] Assertions with batch-of-three confirmation + tests
- [ ] Archive: card catalogue, keypad clearances, access log, microfiche reader (zoom/pan)
- [ ] Map cabinet (editions, overlay compare)
- [ ] Pneumatic tube (async arrivals)
- [ ] Magnifier, UV lamp, carbon scrub, handwriting overlay tools

## M5 — Acts 1–2 content
- [ ] Days 1–15 authored scripts, cases, memos, calls, posts, letters
- [ ] Oske's behavior change, Pim's transfer, report/protect choice
- [ ] Chapters 1–2 assertions + evidence

## M6 — Acts 3–4 content
- [ ] Days 16–31: Garden folklore, maps, census, tonnage, seed requisition, Remembrance Day set-piece
- [ ] Selection criteria deduction, Quieting event chapters 4a–4d, family file, mirror plaque
- [ ] Chapters 3–4 assertions + evidence; codes Amber/Crimson/Heron

## M7 — Act 5 + endings
- [ ] Typewriter forgery mini-game, Heron stamp
- [ ] Allies + recruitment conditions
- [ ] Paper, Cart, Exposure routes (combinable) + fallback
- [ ] Reunion scene (1–3 children), public reunion variants
- [ ] Epilogue Reunion Registry shift, amended wall, new map
- [ ] Credits

## M8 — Polish
- [ ] Juice pass, audio pass
- [ ] Accessibility pass
- [ ] Balancing (sim-driven)
- [ ] Performance
- [ ] Desktop packaging
- [ ] Automated full play-through (all routes) + screenshot set
