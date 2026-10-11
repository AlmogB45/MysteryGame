# Original Brief (verbatim, preserved for continuity)

> Saved on the very first step of the build (2026-10-11) so it survives context loss.
> Addendum from the user at kickoff is at the bottom.

---

# Project Brief for Claude Code: "THE LEDGER OF OSTREL" (working title)

You are the lead engineer and technical game designer on a 2D narrative deduction game in the spirit of *Papers, Please* (desk-based document inspection under time pressure) with the tone of *Return of the Obra Dinn* (quiet, melancholic, methodical dread; satisfaction from certainty).

**Your job: build the complete game in one go, from empty repository to a finished, polished, fully playable game covering every act, system and ending described below.** Do not stop at intermediate milestones to ask for review. Work autonomously through every milestone in Section 5 until the whole game is done, tested and playable start to finish. Aim for the feel of a polished commercial indie game, not a prototype.

Read this whole brief before writing code. Where this brief is silent, make sensible decisions, record them in `docs/DECISIONS.md`, and keep going.

---

## 1. Story Bible (source of truth for all content)

### The country and its districts
- **Anselbury** is a fictional country in an alternate, retro-analog era (roughly 1950s–60s texture: typewriters, rubber stamps, carbon paper, pneumatic tubes, microfiche, public terminal kiosks, radio). Not apocalyptic. Ordinary-bad: rationing that never quite ended, tired streets, coal smoke, chronic coughs.
- Anselbury has several districts, each with its own character, economy, dialect quirks and reputation. Invent and document them in `docs/WORLD.md` (for example: a port district, a mining district, a farming district, a capital/government district, a rail junction town). They appear on official maps, in newspapers, on forms, in petitioners' stories and in feed posts, so the country feels large and real beyond the player's desk.
- **Ostrel** is the district where the player lives and works. No sightline to or contact with Upper Ostrel. A missing generation of children; schools half-empty.
- **Upper Ostrel** is the hidden district. It is **off the record and off every map.** It does not appear in official atlases, census tables, rail timetables or district lists. Its absence is itself a clue the player can deduce: a blank region on maps, roads and a rail spur that end abruptly, supply tonnage that leaves Ostrel and never arrives anywhere listed, a postal code range that skips a block of numbers. To the public it exists only as rumor and folklore, called **"the Garden"**, where the good and the loved are said to go "up the hill" when they die. Folk songs, lullabies and children's rhymes describe it with oddly specific details (a cracked bell, a heron fountain, orchards); these later match real documents. Heron iconography is Upper Ostrel's visual motif.
- **The Civic Ledger is law.** If the Ledger says you live somewhere, you do. If it says you're dead, you legally are; no testimony can overrule it. Citizens treat it with near-religious respect. This is the one "fictional" pillar that makes the conspiracy possible.
- **The Grey Fever + famine** struck 15 years ago. The period is remembered as **"the Quieting."**
- **Remembrance Day**: an annual national ritual. In Ostrel, citizens visit the **Memorial Wall** engraved with thousands of names of "the lost," float lanterns down the canal, tie ribbons, sing in widowers' choirs. It is beautiful, and it was quietly encouraged by the office that caused the grief.

### Upper Ostrel, the truth
Home to **the Pure**: children whose fever records marked them as resistant, plus the family members deemed necessary to raise them. Green grass, clean air, schools, orchards, concerts, a strict curfew, residents told that Ostrel below is fever-ridden and dangerous. Paradise from outside, gilded quarantine from inside. "Pure" began as a medical classification and hardened into an identity and a class.

### The conspiracy ("the Selection")
- During the Quieting, the Ledger Office secretly selected families for relocation to Upper Ostrel. To prevent desperate searches, contagion and unrest, **each side was recorded as dead to the other.** Those moved got amended records; those left behind got grief.
- Resources were diverted upward to sustain Upper Ostrel, and it was erased from all maps and records. Ostrel stayed poor and was implicitly blamed for the famine.
- Intentions were good (save the nation's future). The results separated and destroyed families. No cartoon villains: every decision made sense to someone at the time. The game should never fully villainize the government; it should make the player understand it, then make them undo it.
- Over time the criteria were quietly corrupted (connected families slipped in; inconvenient records "adjusted"). The player can discover this as an optional deeper layer.

### The protagonist's family (player-named)
The protagonist, his wife and his children are **named by the player**, so nothing in code or content may hardcode their names. Use tokens throughout all content: `{protagonist}`, `{spouse}`, `{child1}`, `{child2}`, etc., with a robust templating system that also handles possessives and pronouns.

- **The protagonist** (default description): mid-40s records clerk in Ostrel. Officially a widower whose wife and children "died" in the Quieting. He keeps his wife's old letters and rereads them at night. He is himself recorded as dead in Upper Ostrel; his name is engraved on a memorial there.
- **The wife:** alive in Upper Ostrel. Her handwriting, habits and private nickname for her husband (from the letters) become reference samples the player uses to recognize her through paperwork alone. Recognizing her hand on an Upper Ostrel form should land as a love-story moment.
- **The children:** the player chooses how many (1 to 3). All were among the Pure. They were young at the Quieting and are now teenagers/young adults who barely remember their father. The eldest is the emotional center of the late game.

### The opening: the naming deception (critical set-piece)
This is the very first interactive moment and must be executed with care.
1. After the title screen, present a warm, inviting **"Family Portrait" setup screen**: a sepia-tinted photograph frame of a happy family on a sunny day, soft music-box melody, gentle typography. The framing implies the player is creating a living family for a cozy life sim: e.g. "Who waits for you at home?"
2. The player picks the husband's name, the wife's name, and the number and names of the children **from curated, era-appropriate name lists** (scrollable pickers or index-card style, with a "random" option). Lists are defined in `content/names/`.
3. Everything about this screen should feel hopeful. No hint of tragedy.
4. On pressing **Confirm**, hard cut: silence, then the music box winds down. The camera fades in on a **grave in an Ostrel cemetery**, in grey rain. The wife's and children's names the player just chose are **engraved on the headstone** with dates of death from the Quieting. The protagonist (named by the player) stands before it holding flowers. A single line of text, then the game begins on his first morning.
5. Later in the game (Act 4), the mirror moment: a photograph or fiche from Upper Ostrel shows a **memorial plaque bearing the protagonist's own chosen name**, with flowers left by his family.
6. The engraving must render the player's chosen names convincingly (a carved-stone text effect with proper kerning for long names; handle all names in the lists).

### Other characters
- **Deputy Registrar Halvard Oske** (employer): kind, tired, almost fatherly. Signed false casualty lists believing it saved lives; has protected the secret for 15 years. Also partitioned from his own family (a late reveal). His growing wariness toward the protagonist's questions is the player's first real signal that something is wrong.
- **The accidental hiring:** the protagonist applied for a dull clerk post; a misfiled form routed him to the **Office of Closed Records**, the only department that handles Remembrance files. He was never vetted. Oske realizes this on day one but cannot fire him without creating a record of *why*, so he keeps him close with narrow instructions. The protagonist being officially family-less made him look like an ideal placement, an irony caused by the conspiracy itself.
- Supporting cast (expand in `docs/CHARACTERS.md`): a colleague who asks too many questions and is "transferred"; a cart driver who runs the dawn supply carts uphill; a neighbor widow and her surviving son (optional found-family subplot); a choir leader who collects Garden songs; a censor who moderates the public feed; an old archivist; petitioners from other districts of Anselbury.

### Narrative arc (5 acts, ~35–45 in-game days)
1. **The records can be wrong.** Small harmless errors (typos, wrong dates, a man listed in two districts). Correcting them earns praise. Teaches tools and the idea that paper is not truth.
2. **Doubt.** A correction touches a Remembrance file; Oske's reaction changes. New restrictive rules appear. The questioning colleague is transferred. The protagonist starts a private ledger.
3. **The Garden is real.** Folk songs, sealed cart manifests, gaps in maps and census tables, stray Upper Ostrel forms and feed posts prove the hidden district exists. The player deduces the selection criteria by comparing records of the selected vs. the left behind (never stated outright).
4. **The government's role, and your family.** Major Quieting events (a hospital fire, a closed bridge, a "burial lottery," a train accident that never happened) unravel as case chapters. Final file: the protagonist's own family, alive, and his own death record, signed in a hand he recognizes: Oske's. The mirror memorial plaque appears here.
5. **The inversion.** Verification skills turn into forgery and infiltration: altering transfer orders, reclassifying himself as Pure, rerouting carts, recruiting allies whose families were also taken, choosing how and when to expose the truth. Ends in reunion (intimate first, public second) and the conspiracy's exposure.
- **Epilogue: the Reunion Registry.** A final playable shift at the same desk, now matching families across districts while the Memorial Wall is amended name by name, beginning with the headstone from the opening. Upper Ostrel appears on a newly printed map of Anselbury. Society copes with having been saved and broken by the same decision. Variations depend on allies, exposure method and choices, but the reunion is canonical.

---

## 2. Gameplay Design

### Core day loop
Each in-game day has three phases. The structure itself carries the plot.
1. **Morning (home + commute), ~1–2 min:** the protagonist's flat. Read the national newspaper headline, check letters, glance at the **Murmur** public feed kiosk on the way to work, notice ambient world changes (posters, weather, queues). Light choices.
2. **Shift (the desk), timed, the main game:** process a queue of record cases under a quota and clock. This is the Papers, Please layer, with far richer tools.
3. **Evening (private work), untimed:** the **Private Ledger** pinboard (deduction), the budget screen (rent, coal, rations, medicine, optional spending), rereading his wife's letters, side-thread choices. Over time the protagonist does secret investigation in the evenings at a cost to sleep and health.

### The desk: tools beyond two stamps
Every tool is physical and diegetic. Tools unlock gradually, and each act introduces at least one new verb.
- **Stamps:** APPROVE, AMEND, REJECT, REFER (to supervisor), later SEAL/CLASSIFY and (Act 5) stolen Upper Ostrel stamps. Stamping wrong things has consequences.
- **Cross-reference mode:** select a field on one document and a field on another (or several) to assert a match or discrepancy. Correct discrepancies become **Findings** that can be cited in a case verdict. Wrong assertions cost time and Standing. Supports n-way comparisons across the desk, the Ledger terminal and archive fiche.
- **Rulebook binder with dated amendments:** rules change daily; some contradict others; some memos are clearly written to stop you looking at specific things. Choosing which rule to obey is a narrative act.
- **Ledger terminal:** query the Civic Ledger by name, ID, district, date range. Results are redacted by clearance. Every query is logged and Oske can see the log (feeds Scrutiny).
- **Map cabinet:** official maps of Anselbury across different years and revisions. Comparing editions reveals where Upper Ostrel was erased.
- **Magnifier and UV lamp:** reveal erased text, overwritten digits, mismatched ink, heron watermarks on Upper Ostrel paper.
- **Carbon copies:** recover what was typed on a missing original by scrubbing a carbon impression.
- **Handwriting/signature comparison:** overlay a signature on reference samples (including the wife's letters and Oske's signature).
- **Pneumatic tube:** request archive files; arrivals are asynchronous (hours later or next day), so the player plans ahead.
- **Telephone:** Oske and other departments call. Some calls are warnings.
- **Window petitioners:** citizens from Ostrel and other districts come with requests (face-to-face, Papers, Please style), offering testimony, pleas, bribes and rumors.
- **Typewriter (Act 5):** draft forged amendments; must match typeface, form revision, date conventions and ink to pass.

### The Murmur (social feed)
A diegetic public kiosk network where citizens post short messages, an analog-era social feed.
- Mix of procedural chatter and authored clue posts: everyday life, ration complaints, Remembrance memories, Garden rumors, strange sightings (a dawn cart, a child's drawing of a heron fountain), anniversary posts for the "dead," news from other districts.
- Searchable by handle, tag, date, district and keyword. Citizen profiles show post history.
- **Censorship is a mechanic:** posts get deleted, sometimes right after you look into their author. Deleted posts leave tombstones. The censor is a character. A recovered deleted post is strong evidence.
- Posts can be pinned to the Private Ledger. The feed reacts to world events and to the player's actions.

### Archives and clearances
- Sealed archive sections behind clearance levels: **Grey → Amber → Crimson → Heron**.
- Codes are never handed over. They're deduced: a colleague's desk blotter, a date pattern in memos, a filing convention, carbon impressions, an overheard phone call, a trade with an ally.
- Archive UI: card catalogue + microfiche reader with zoom/pan. Fiche contain Quieting-era records, manifests, medical classifications, unrevised maps and the Selection rosters.
- Using a clearance you don't officially hold raises Scrutiny and leaves traces in the access log, which the player later learns to falsify.

### Private Ledger (deduction board)
- Evening pinboard where evidence (documents, findings, posts, fiche, maps, letters, song lyrics) is pinned and linked with string.
- The player forms **Assertions** from structured fill-in-the-blanks, Obra Dinn style: "[Citizen] is alive in [District] under the name [Name]," "[Event] was staged by [Office] on [Date]," "Selection criterion: [Criterion]."
- Assertions confirm only in **batches of three correct**, preventing brute-forcing. Confirmations unlock story beats, archive leads and act progression.
- Each major Quieting event is a "case chapter" with its own assertions.

### Meters and systems
- **Standing:** job performance (quota, accuracy). Affects pay, access and Oske's trust.
- **Scrutiny:** attention drawn (terminal queries, wrong stamps, unauthorized clearances, censor visits). Partly hidden; signalled diegetically (Oske's tone, desk searches, a man in a grey coat on the commute). Too high causes setbacks (lost tools, reassignment, game-over states with checkpoint retry).
- **Money and needs:** rent, coal, rations, medicine. Pressure comes from his own health, optional dependents (the neighbor's family), bribes, and Act 5 costs (buying a stamp, paying the cart driver).
- **Health/Fatigue:** evening investigation costs sleep; fatigue blurs documents slightly and reduces shift effectiveness.
- **Relationships/Allies:** colleagues, petitioners, the cart driver, choir leader, neighbor. Allies unlock routes in Act 5 and alter the epilogue.
- **Knowledge graph:** internal model of what the player has proven; drives which content can appear.

### Dynamic, random and optional content
- **Persistent simulated population:** seed-generated citizens across all districts of Anselbury (thousands), with consistent family trees, addresses, IDs, Ledger records, Quieting fates and Murmur handles. Procedural cases draw from this population, so any name can be looked up, cross-referenced and stays consistent all game. Authored story citizens and the player-named family are injected into the same population.
- **Procedural record errors** with realistic causes (digit swaps, backdated forms, wrong revision, smudged carbon), alongside authored conspiracy errors that look similar on the surface.
- **Random daily events:** power cuts (terminal down), inspection days, fever scares, strikes, ration changes, weather, news from other districts, Remembrance Day (a special set-piece day), rule amendments.
- **Optional side mysteries:** other partitioned families to reunite or ignore; the colleague's transfer; Oske's own family; the corrupted Selection criteria.
- **Collectibles:** Garden folk songs and rhymes (original lyrics written for this game), children's drawings, the wife's letters, posters, newspapers, district postcards, map editions. A collection book in the evening screen.
- **Choices with weight:** help a petitioner at a cost to quota; report or protect a colleague; delete or preserve evidence; accept or refuse bribes.

### Act 5 infiltration routes (implement all three, combinable)
1. **Paper route:** forge a reclassification of the protagonist as Pure and a transfer order (typewriter, ink, signature tracing, correct form revision, stolen Heron stamp).
2. **Cart route:** time a ride on the dawn supply carts using manifests and schedules, with the driver as an ally.
3. **Exposure route:** leak recovered evidence to the Murmur at the right moment to force the gates open publicly.
Each requires managing Scrutiny and allies. The reunion scene is authored and quiet, uses the player's chosen names, and adapts to the number of children.

### Endings
Canonical reunion with variations: how much of the conspiracy is exposed, which allies succeed, Oske's fate (exposed, redeemed, or choosing to help), whether other families are reunited. Then the Reunion Registry epilogue shift and credits.

---

## 3. Art, Audio, Feel
- **Resolution:** 2D pixel art, internal resolution 640×360 with integer scaling (pixel-perfect), letterboxed. Desk layout inspired by Papers, Please: booth/window view on top, desk surface below, documents draggable and overlappable with physical-feeling shuffle.
- **Palette:** restrained and era-faithful. Ostrel in sepia, soot greys, faded ink blues, tired greens. Upper Ostrel in warm, saturated greens and golds, seen only in documents and photographs until late game. The first time real color appears should feel like a revelation. The opening Family Portrait screen uses warm sepia that collapses to cold grey on the cemetery cut.
- **Typography:** open-license pixel fonts for UI; distinct typewriter, handwriting, stamp and carved-stone faces (handwriting must be legible at 2× scale).
- **Juice:** stamp thunk with slight screen shake and ink spread, paper rustle on drag, terminal key clicks, pneumatic tube whoosh, clock ticking, end-of-shift bell. Subtle, never flashy.
- **Audio:** sparse ambient score (low strings, a music-box Garden motif that also plays on the Family Portrait screen), diegetic radio. Audio manager with categories and volume settings; placeholders until real assets arrive.
- **Placeholder art:** generate clean, consistent placeholder art programmatically (correct sizes and palette) so everything is visually coherent and replaceable. Keep a manifest of every asset with intended dimensions so real art can be swapped in without code changes.

---

## 4. Technical Plan

### Stack
- **TypeScript (strict) + Vite + Phaser 3** for rendering, input, scenes, tweens and audio. Browser-testable, headless-testable, packageable for desktop (Tauri or Electron). If you see a compelling reason to choose differently, explain it in `docs/DECISIONS.md` before switching.
- **Zod** schemas for all content data; content authored as YAML or JSON under `content/`, validated at build time and in tests.
- **Vitest** for unit and simulation tests; **Playwright** for smoke tests and screenshot captures of key screens (use these to visually verify your work, including the naming deception and headstone engraving).
- ESLint + Prettier. No `any` without justification.

### Architecture principles
- **Simulation is pure TypeScript, separate from rendering.** `src/sim/` has zero Phaser imports and is fully unit-testable: population, Ledger, cases, rules, meters, events, knowledge graph, day progression.
- **Deterministic seeded RNG** for everything procedural, so a save + seed reproduces the world exactly.
- **Data-driven content:** cases, documents, rules, feed posts, events, districts, maps, characters, songs, names, dialogue and assertions live in `content/`, never hardcoded in scenes.
- **Name templating:** every string referencing the protagonist's family uses tokens resolved from the save file; include tests that render all content with the longest and shortest names in the lists, and with 1, 2 and 3 children.
- **Event bus** between sim and presentation.
- **Save/load:** versioned save format with migrations, multiple slots, autosave at day boundaries.
- **Localization-ready:** all player-facing strings go through a string table.
- **Accessibility:** text scaling, high-contrast mode, dyslexia-friendly font option, colorblind-safe discrepancy highlights, optional relaxed timer, full keyboard support, remappable keys.
- **Dev tools (debug builds only):** debug overlay, jump to any day/act, reveal truths, set meters, spawn a specific case, reseed population, content validator report.

### Suggested repository layout (adjust if you have a better idea; document why)
```
/
├─ CLAUDE.md                  # working agreements & commands for future sessions
├─ README.md
├─ docs/
│  ├─ GDD.md                  # full game design doc derived from this brief
│  ├─ STORY_BIBLE.md
│  ├─ CHARACTERS.md
│  ├─ WORLD.md                # Anselbury, its districts, institutions, daily life, folklore
│  ├─ SYSTEMS.md              # meters, economy, scrutiny, assertions, generation
│  ├─ CONTENT_PIPELINE.md     # how to author cases, posts, events, name tokens
│  ├─ ART_AUDIO.md            # style guide + asset manifest
│  ├─ ROADMAP.md              # milestones with acceptance criteria and status
│  └─ DECISIONS.md
├─ content/
│  ├─ acts/ cases/ documents/ rules/ feed/ events/ characters/
│  ├─ districts/ maps/ archives/ assertions/ songs/ letters/
│  ├─ names/ strings/
├─ src/
│  ├─ main.ts
│  ├─ sim/                    # pure game logic (no Phaser)
│  │  ├─ rng/ population/ ledger/ cases/ rules/ feed/ archives/ maps/
│  │  ├─ deduction/ meters/ economy/ events/ calendar/ family/ save/
│  ├─ content/                # loaders + zod schemas + name templating
│  ├─ scenes/                 # Boot, Title, FamilyPortrait, Cemetery, Home, Commute,
│  │                          # Desk, Evening, Archive, Infiltration, Reunion, Epilogue, Credits
│  ├─ ui/                     # document renderer, stamps, terminal, feed, pinboard, binder, maps...
│  ├─ audio/ input/ i18n/ settings/ debug/
├─ assets/                    # placeholder + final art, fonts, audio
├─ tools/                     # placeholder art generator, content validator, population preview
└─ tests/                     # vitest + playwright
```

---

## 5. Milestones (complete all of them in this session, in order)
Each milestone must be playable, tested and committed before moving to the next. Do not pause for review between them.
- **M0 – Foundation:** repo scaffold, tooling, CLAUDE.md, all docs drafted from this brief and enriched with your own world-building (districts of Anselbury, institutions, slang, holidays, street names, newspapers, brands, songs, rumors), pixel-perfect scaling, scene skeleton, seeded RNG, save system, debug overlay, placeholder art generator.
- **M1 – Opening + desk slice:** title screen, Family Portrait naming screen, cemetery reveal with engraved names, then one complete shift: draggable documents, rulebook, 4 stamps, cross-reference mode producing Findings, Ledger terminal, window petitioner, quota and clock, end-of-day report.
- **M2 – Day loop:** home/commute morning, evening budget, the wife's letters, newspaper, Standing/Scrutiny/money/fatigue, random daily events, autosave, settings.
- **M3 – The Murmur:** feed simulation, search, profiles, censorship/tombstones, pinning, reactions to player actions.
- **M4 – Deduction and archives:** Private Ledger pinboard, Assertions with batch-of-three confirmation, clearance codes, card catalogue + microfiche, map cabinet, pneumatic tube, UV/magnifier/carbon tools.
- **M5 – Acts 1–2 content:** full authored arc including Oske's change in behavior and the colleague's transfer.
- **M6 – Acts 3–4 content:** Garden folklore as evidence, the missing-from-maps deduction, Quieting event chapters, selection-criteria deduction, family discovery, the mirror memorial plaque.
- **M7 – Act 5 + endings:** typewriter forgery, all three routes, allies, reunion, exposure variants, Reunion Registry epilogue, credits.
- **M8 – Polish:** juice, audio pass, accessibility pass, balancing, performance, desktop packaging, full start-to-finish playtest via automated play-through tests and screenshots.

---

## 6. Continuity: resuming if work is interrupted
This is a long build that will likely span multiple sessions or context resets. Design for interruption from the start.

**At the start of every session (including this first one):**
1. Check whether the repository already exists and contains `docs/PROGRESS.md`. If it does, **you are resuming, not starting fresh.** Do not re-scaffold, regenerate docs, or redo completed work.
2. Read, in order: `CLAUDE.md`, `docs/PROGRESS.md`, `docs/ROADMAP.md`, `docs/DECISIONS.md`, then `git log --oneline -30` and `git status`.
3. Run the test suite and content validator to confirm the current state is healthy. If anything is broken, fix it first.
4. Resume from the exact next step recorded in `docs/PROGRESS.md`.

**Keep these files current as you work:**
- `docs/PROGRESS.md` is the handoff file. Always contains: current milestone, last completed step, **the exact next step**, work in progress (files touched, what's half-done), known bugs, and open questions. Write it so a fresh session with no memory of this conversation can continue immediately.
- `docs/ROADMAP.md`: every milestone broken into a checklist of small tasks, each ticked off when done and tested.
- `CLAUDE.md`: commands, conventions, architecture summary, gotchas. Must include the instruction "Before doing anything, read docs/PROGRESS.md and resume from the next step."
- Keep this full brief saved in the repo as `docs/ORIGINAL_BRIEF.md` on the very first step, so it survives any context loss.

**Checkpoint discipline:**
- Work in small units (roughly 30–60 minutes of work each). After each unit: run tests, commit with a descriptive message, and update `docs/PROGRESS.md` and `docs/ROADMAP.md` in the same commit.
- Never leave the repo uncommitted at a natural stopping point. If you sense you're running long, stop starting new features, finish or stash the current unit, commit, and write a thorough handoff in `docs/PROGRESS.md`.
- Tag each finished milestone in git (`m0-done`, `m1-done`, ...) so there are clean restore points.
- If a milestone is too large to finish, split it into sub-milestones in the roadmap rather than leaving vague half-done work.

**Resume command for the user:** if a session ends early, the user will simply say "Continue the build." That must be enough for you to pick up exactly where you left off.

---

## 7. How to work
1. Briefly restate your understanding of the game, then proceed straight through all milestones without waiting for approval.
2. Only stop to ask me if you hit a true blocker (something you cannot resolve or work around). For every other question, decide, record it in `docs/DECISIONS.md`, and continue.
3. Keep `CLAUDE.md` updated with commands, conventions and gotchas, and `docs/ROADMAP.md` updated with status.
4. Commit in small, well-described steps. Write tests for every sim system. Run the content validator and tests before each commit. Use Playwright screenshots to visually check every scene you build.
5. Include an automated full play-through test (scripted inputs through all five acts and the epilogue) to prove the game is completable on every Act 5 route.
6. When everything is done, give me: how to run and build it, a summary of what was built, screenshots of key moments, what remains placeholder (art/audio), and recommended next steps.
7. Prioritize *feel*: the desk must feel tactile and the writing restrained and human. Avoid melodrama; let documents carry the emotion.

---

## Addendum from the user (kickoff)

> "For Art and Audio use PlaceHolders for now but later on add the ability for Claude to swap them for final permanent ones."

Interpretation (see `docs/DECISIONS.md`, D-004): all art and audio are generated placeholders, registered in a single asset manifest. A documented, scriptable swap workflow (`npm run assets:swap`) lets a future Claude session (or a human) drop in final files, validates them against the manifest's intended dimensions/format, and flips the manifest entry to "final" with no code changes.
