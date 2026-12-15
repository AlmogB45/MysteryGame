# PROGRESS — handoff file

> A fresh session should be able to continue from here with no memory of earlier conversations.

## Current milestone
**M0–M9 done and tagged; P2 — Playtest Round 2 done and tagged `p2-done`; Playtest Rounds 3 and 4 (full hand play-throughs) done; Rounds 5 and 6 (simpler mechanics, the Handbook, finished rooms) done; Round 7 (booklet + permit, stamps, pins, voices), Round 8 (stories at the window, the evening board, readable text) and Round 9 (the Closing Act, a mechanic every day, the Customs House after hours) done; Rounds 10–13 (mobile, his thoughts and developer mode, clipped text and full screen, reactions and more people) done.** The game is complete and playable start to finish.

## Last completed step
P2 (docs/DESK_REDESIGN.md, ROADMAP "P2"):
- **Desk:** two powers — SO RECORDED / CONTESTED (+ correction slip) — and Oske's tray; the Heron Seal in Act V only. Old rulings live on inside the sim (`src/sim/cases/verdict.ts`). Pen → pink slip (entry / true value from values seen / proof), scored full / partial / wrong reason (`slip.ts`). One neutral red thread (`thread.ts`) at the desk, on the cork board (card→card, card→blank) and in the map cabinet (edition→edition). Tools merged: lamp (magnifier/UV/carbon), drawer (maps, tube), notebook (known hands). Tactile stamping (hold/slam, hit-stop, dip, jostle, ink spread into the paper's own texture), exact grab areas, folding only by the dog-ear corner.
- **Deduction:** no auto-highlighting; six kinds of red herring explained in the rulebook (incl. the Saltmere flood grace); chains (Merrin, Rook, D-1, M-7); late cases where the Ledger is wrong; fewer, deeper cases; Gentle mode; tiered hints; every required correction has ≥2 routes (`npm run audit:progression` → docs/PROGRESSION.md).
- **Inner life and world** (`content/story/`, `src/sim/story/innerLife.ts`, `src/ui/innerLife.ts`): margin thoughts, journal, memories, dreams, unsent letters (one delivered in Act V), seven world-event arcs, street life, neighbours, colleagues, nightly broadcast; Coyle's day-11 return; epilogue lines for the clerk's corrections.
- **Saves:** state v2 migration (old stamp names → actions; journal + letters).
- **Tests:** 125 unit/simulation tests incl. `desk-model`, `progression`, `innerlife`, `monkey` (random play on 4 seeds, two kept alive to day 36, save round-trip each night); Playwright `deskfeel` (new desk, stamp placement/clipping, corner folding with the real mouse and keyboard, grab audit), `deduction` (pinboard thread, map thread), `innerlife` (margins, journal, letter, memory, wireless, dream, street).

**Pre-playtest bug pass (after P2):** B-017 (papers off screen), B-018 (hit-stop timer could freeze tweens), B-019 (ESC didn't pause at the desk; now pauses, no mid-shift save) fixed; new opt-in `npm run test:sweep` plays every day through every scene. See docs/BUGS.md.

**Playtest Round 3 (12–13.X.2026):** one save played by hand through the real UI from the prologue to the credits
(all five acts, archive codes found in play, the plan, a forgery that passed, the leak, the paper route, the
reunion, the epilogue). 31 bugs found and fixed as B-020…B-050 (docs/BUGS.md), mostly things a new player would
trip on: a soft-lock with the timer off, the proof picker cut short, a journal that remembered things the player
never did (journal days now take `variants`), the Crimson code spoken aloud a week early, repeated street life,
names shared between strangers and story people, and an Act V plan that could be slept through.
Regression tests: `tests/unit/playtest3.test.ts` (20 tests), `tests/e2e/finale.spec.ts` (the plan opens).

**Playtest Round 4 (13–14.X.2026):** a second full hand play-through (seed P4XNMJ8H, three children, prologue to
credits, all three Act V routes) and a two-seed RNG comparison (`npx tsx tools/rng-compare.ts [seedA] [seedB]`:
seed A replays identically; seed B differs in per-save codes, town, cases, street and surprises). 25 bugs
fixed as B-051…B-075 (docs/BUGS.md): stale Phaser scene data (a phantom +8 Scrutiny on every archive visit),
threads from the face lost after moving a paper, the keyboard stamp hitting the wrong paper, world-event news
wrapping round, journal false memories, repeating surprises, re-married petitioners. Reveal pacing reworked
(D-036…D-040): key discoveries have safety nets (her hand on the seed requisition, tube capsules at the bell,
Oske at the Wall, the plan every Act V evening), the archive files later acts' papers when those acts begin,
the grey coat appears after illicit archive access, a tighter purse. Regression tests:
`tests/unit/playtest4.test.ts` (11), `tests/e2e/playtest4.spec.ts` (6).

**Round 5 — simpler mechanics, clipping and polish (9.XII.2026):** the desk's contest flow rebuilt
(docs/DESK_REDESIGN.md §11, D-041…D-043). The thread needs no mode: click an entry, then another. CONTESTED
opens Oske's card — *which entry is wrong?* — listing both ends of the clerk's own disagreeing threads; the
chosen end's slip fills itself from the other end (`Shift.contestOptions()`). The pen remains, out for one
click, for faults no thread shows (3% of generated contests; `tools/thread-coverage.ts`). New comparisons: a
clause listing a form's papers against the request (what's missing), a permit clause from either end (B-076),
a seal against the seals clause. Corrections that go through are struck out in red pencil on the paper with
the true value above and an EXACT/HALF-RIGHT stamp on the slip; the day sheet lists every case. The cork board
ties cards by dragging from a pin; CERTAIN stamps down on a confirmed batch. A text audit tool
(`npm run audit:ui`) found and fixed 17 clipping/overlap faults (B-076…B-092), most at text scale 1.3.
Then polish (B-093…B-097): petitioners seen through the glass only, papers fanned down the desk, the coach
taking an eager action, key names as players read them, one-click look-ups at the terminal for the names and
numbers on the case's papers, a thread that twangs when tied, a pencil tally on the quota board, and new
placeholder art for the flat (bed, window) and the kiosk.
Tests: `tests/unit/round5.test.ts` (10), `tests/e2e/round5.spec.ts` (3). The last of Oske's hints names
the one thread to pull (`threadRoute()` in solve.ts) when one can show the fault.
Verified: 166 unit, 44/44 e2e, the all-days sweep, progression audit, build, desktop smoke, the UI audit at
text scale 1 / 1.15 / 1.3 and the readable font; and a bot that played all 35 days through the contest card
(every contest EXACT: 110 by one thread, 4 by the pen).

**Round 6 — finished rooms, people who walk in, the Handbook (9.XII.2026):** the flat (morning and night
share one layout: wallpaper, wainscot, sash window with a view of Coalgate's roofs, curtains, a tiled
stove, the table with the journal, lamp, household book, tin and writing things, the wireless on its
shelf, a panelled door, a rug; the evening cork board hangs where a picture once did), Coalgate (brick
terrace with sash windows and a green door, the railway pier for the chalk heron, the hoarding, the Rise
with its road and gate, wet setts and tram rails, a gas lamp) and the Murmur kiosk (cast iron and blue
enamel on the street; a CRT bezel with a brass maker's plate on screen) repainted in `tools/art/rooms.ts`.
Petitioners now step out of the queue, walk across the glass side-on and turn to face the clerk
(`src/ui/walker.ts`, D-047). The rulebook is now **the Clerk's Handbook** (`src/ui/HandbookPanel.ts`,
docs/DESK_REDESIGN.md §12, D-044…D-046): five chapters, a bold one-line fact on every rule, and a
**CROSS-REFERENCE** button that makes the page an end of the thread. New pages that check: the map of
Anselbury (`unknown-place`), the Ledger prefixes (`prefix-slip`, clerical), and sanctions — the Coal Order
(day 6) and the Elders' Dole (day 11) (`barred`). Logic in `src/sim/cases/handbook.ts`. The pause menu's
tutorial pages are "Notes for a New Clerk". Tests: `tests/unit/handbook.test.ts` (12); `round5.spec.ts`
drives the Handbook with the mouse.

Documents per petitioner (measured over four whole saves): 1–5 papers including the request, about 3.2
on average. L-12: 3 (form, booklet, birth certificate); R-3: 2, or 3 with a permit; D-1: 5 (form, death
certificate, informant's and deceased's booklets, undertaker's slip); P-4: 3; Q-9: 3; M-7: 5 (form, banns,
two booklets, marriage notice); story cases 1–4. Set per form in `build()` in `src/sim/cases/generate.ts`.

**Round 7 — two papers, heavy stamps, pins, voices (10.XII.2026)** (docs/DESK_REDESIGN.md §13, D-048…D-054):
everyday business is an **Identity Booklet + one colour-coded Permit** — Residence (green, day 1), Work
(ochre, day 2), Visitation (rose, day 3), Provision (blue, day 4) — each printing its own condition under
CONDITIONS (a thread from it, or from its Handbook page, checks it; `src/sim/cases/permits.ts`,
`generatePermit()`, `permitChecks()`, `conditionCheck()`). The booklet is the authority. Story cases keep
their papers; the Handbook shows a story form's pages only on its days. Near misses (16-year-old worker,
14-day visit) and the redraw of 380 keep it a deduction; days 1–4 allow a second warning. Stamps redrawn
(knob, neck, ferrule, plate with the key, inked die; a rack with an ink pad), carried on a spring with
lean and bob and an aiming ghost, slammed with hit-stop, shake, shockwave, dust, recoil; synthesised
thump/lift/set/swish/peel sounds. Thread ends are pins with a tap; the thread is drawn taut (pluck) and
MISMATCH lands with a heavy sting and a flash. People mutter as lines type out (`src/audio/voice.ts`,
`voice.<bank>.<n>`). A reading tag shows the hovered entry large with what a click will do.
Tests: `tests/unit/round7.test.ts` (9), `tests/e2e/round7.spec.ts` (2). Bugs B-099…B-106.
Verified: 187 unit, 46/46 e2e, the all-days sweep (19.6 min, no errors, every paper on screen), the
progression audit, the UI audit clean at text scale 1 and 1.3 (bar the family portrait's longest random
names), build and desktop smoke; and `tools/permit-player.ts`: a player using only the Handbook's stated
rules gets 557/557 permit cases right and EXACT over four saves (one who ignores the Exceptions misses ~7%).

**Round 8 — stories at the window, the evening board, readable text (10.XII.2026)** (docs/DESK_REDESIGN.md §14,
D-055…D-062): the carried stamp no longer disappears (its spring flew off the screen at low frame rates,
B-107), and a stamp can be dragged from the rack onto the permit. The red thread has its own **COMPARE**
box by the Handbook (TAB) — entries take pins only when it is up. The request is a **tag on the counter**
in one plain line, the permit and booklet come under the glass one at a time, and a booklet prints its
Class only when it is Q. Labels and UI text are **Atkinson Hyperlegible** (nothing under 5 px). **72
petitioners with stories of their own** (`content/dialogue/vignettes.yaml`: comic, tragic, mundane, lore;
series that return across the weeks; the story's share growing; most leave the papers' fault to the
draw). **The evening is the board**: his from the first evening; what he hears goes up by itself
(`Game.heard()`); after the evening's scenes it opens on the day's notes pinned up by day; three right
answers add up on a card; the story's turns (`reveal:`) are said on black. **No budget screen**: the
household pays its own way; money asks plain yes/no questions when the story does. **Each day opens on a
calendar leaf** with the act's name and the headline. The tutorial was rewritten for all of it.
Tools: `tools/vignette-report.ts`, `tools/make-save.ts`. Tests: `tests/unit/round8.test.ts` (11),
`tests/e2e/round8.spec.ts` (3). Bugs B-107…B-114.
Verified: 199 unit, 49/49 e2e, the all-days sweep (19.1 min, no errors, every paper on screen), the
progression audit (every correction ≥2 routes), the UI audit clean (0 flags) at text scale 1 and 1.3, build
and desktop smoke, the fairness bot 422/422 right and EXACT (storied petitioners included), the vignette
report (all 72 come over two saves, 2.2 a working day), and a replayed seed identical.

**Round 9 — the window in the office's own lore, a mechanic every day, the Customs House after hours (12.XII.2026)**
(docs/ROUND9.md, D-063…D-066): the booth, desk top and archive repainted to the flat's finish
(`tools/art/office.ts`) and the desk's text unclipped (B-115…B-125). **The Closing Act** (374): why permits come
to Closed Records at all (no permit takes effect in Ostrel until the office that keeps the closed names has
entered it), what each stamp does in the world, and why papers come wrong — said by Oske, in three Duties pages,
and by the bearers themselves when QUESTIONed or ASKed (`petitionerLines.motive`, `afterFault`). **Closed
numbers** (day 5): a dead person's number in a living booklet, found by the terminal look-up (allowed under the
Q memo), to Oske's tray. **A mechanic for every working day** (§2): the power cut (11: the desk by lamplight, the
printed Closed List), Oske at his door (15), the census return (22–27: a new paper and check), Mr Fell's
stopwatch (27–34), two ledgers (33: pocket misrouted blanks while Fell's hatch is shut; they feed the forgery);
shown by `src/ui/DeskMechanics.ts`, ruled by `Shift`. **After Hours** (§3): from day 12, "Go back to the
Customs House" opens the building at night (`src/scenes/AfterHours.ts`, `src/sim/night/night.ts`,
`content/night/night.yaml`, art `tools/art/night.ts`): a cutaway plan and nine rooms by moonlight or lamp;
time passes by action; Arno's round (later the grey coat's); hiding; light under doors and noise; five
escape-room puzzles (Pim's drawer, Oske's office, the Map Room's Revision 7, the D/IX diverter, the strongroom
and the Heron stamp), codes per save. Tests: `tests/unit/round9.test.ts` (a careful bot proves every puzzle
can be done unseen in one night), `tests/e2e/round9.spec.ts`; `tools/desk-tour.ts` screenshots the desk.
Verified: 217 unit, 52/52 e2e (+ the Round 9 specs re-run after the last fixes), the all-days sweep (26.9 min, now also every night room from day 12 to 35; no errors, every paper on screen), the UI audit clean (0 flags) at text scale 1 and 1.3 with the night and the day mechanics added, the progression audit (census corrections 2 routes), the fairness bot 553/553 right and EXACT (closed numbers and the census included), a replayed seed identical, build and desktop smoke.

**Round 10 — mobile: iPhone and iPad (13.XII.2026)** (docs/MOBILE.md, D-067): the game plays on a phone or tablet
held sideways, in Safari or as a home-screen app. On a touch screen the canvas is drawn in device pixels (1920×1080
on an iPhone 14 Pro Max and an iPad Air; it used to be 640×360 stretched 3.8×, every letter soft). **Two fingers
look closer**: a pinch zooms the whole canvas up to 3× in any scene and one finger keeps playing; a pinch never
clicks or drops anything (`src/app/touchZoom.ts`); 1× resets. No key is named on a touch screen (labels, stamp
plates, tutorials, case hints; `src/ui/keys.ts`), tutorials say tap, and a phone starts at text size A++. The soft
keyboard types into a bar above it; lock wheels turn by dragging their face. Home-screen install: web manifest and
icon (`tools/make-icons.ts`). `npm run mobile` serves it to a phone on the Wi-Fi. Fixes found at A++: the stamp
names ran together, the family portrait squashed long names (B-126…B-131). Tests: `tests/e2e/mobile.spec.ts`
(WebKit as iPhone and iPad, by taps), `tests/e2e/mobile-pinch.spec.ts` (real two-finger touches),
`tests/unit/mobile.test.ts`; `tools/mobile-tour.ts` screenshots both devices.
Verified: 221 unit, 56/56 e2e (4 new: WebKit as iPhone and iPad, real two-finger touches in Chromium), the UI audit clean (0 flags) at text scale 1 and 1.3, every family name fitting at 1.3, build and desktop smoke; the mobile tour by eye on both devices. Not yet on the real devices. The repo was made public at the maintainer's request; `npm run deploy:pages` publishes the build to GitHub Pages.

**Round 11 — readable lessons, his thoughts, the flat and the street, the cemetery, developer mode (13.XII.2026)**
(docs/ROUND11.md, docs/DEVMODE.md, D-068, D-069): **developer mode** in every build (Settings, or five taps on
the title's version number): a DEV badge over every scene; jump to any day 1–37 and any part of it, every day
before it played by the careful clerk (`src/sim/dev/autoplay.ts`, ~0.1 s for the whole game); the current
game's tools (do this case right, show the answers, end the shift, next morning, meters, fill the board,
archive codes, every tool, hints). **Readable lessons**: wider cards, 8.5-px type, a page lesson a paragraph at a
time; Oske's desk note printed. **His thoughts as they happen** (`content/story/asides.yaml`): ~55 asides on
entering the flat, the street, the evening and the Customs House at night, each once, some waiting on a
discovery, noticing what is amiss; desk thoughts for nine days. **The story clearer**: the notebook on the table,
*What he knows* (the journal's notes, story order, paged), twelve new notes between the reveals. **Loss and no
closure**: the cemetery's second line; the flat's objects (the photograph's paler square, her coat, the
children's heights on the door frame, the bed, the lamp, one plate), changing as he learns; a darker flat and
street. **Useful places**: breakfast at the stove (fatigue), the rent tin, Vida Prest's kiosk (tea; a line each
day 1–35, twenty of them tips that go on the board, some a second route to a clue). **The cemetery** repainted
(`tools/art/cemetery.ts`): fog layers, wall and gate, yews, varied weathered stones, a path to the grave; the
headstone's granite, lichen, rain and a small carved heron; a mourner with daffodils. **Wording**: the tutorials
rewritten. Tests: `tests/unit/round11.test.ts` (11), `tests/unit/devmode.test.ts` (3), `tests/e2e/round11.spec.ts` (3);
UI audit steps for the stove, the long notebook and the kiosk. Bugs B-132…B-135.
Verified: 235 unit (17 new), 59/59 e2e (3 new), the UI audit clean (0 flags) at text scale 1 and 1.3 with the stove, the long notebook and the kiosk card added, the progression audit unchanged (every correction ≥2 routes), build and desktop smoke; the new scenes looked at by eye on an emulated iPhone and iPad.

**Round 12 — text that clips, full screen (14.XII.2026)** (D-070, D-071): the UI audit now runs as the
maintainer's devices — an iPhone and an iPad in WebKit at their own text size (`--device`) — and checks what a
player would see cut: letters cut by their own canvas (re-drawn with room and compared), text off its paper or
under the dog-ear, text under the ☰ menu (checks in `tools/text-audit.ts`, shared with the sweep, which now runs
them on every scene and case of every day at text size A++). Every clip found is fixed (B-136…B-143): a pixel of
padding below and right on every text (slanted faces in proportion), paper headings clear of the dog-ear, Oske's
note clear of the ☰ on a touch screen, the margin note above the request tag, long speeches and dialogue lines fitted to their boxes, the booklet's Class beside the photo and addresses on two lines, the family caption's room, PLAN
at night, the power-cut list's title. **Full screen**: a button on the title, in the pause menu and in Settings
(`src/app/fullscreen.ts`); on iPhone Safari, which cannot put a page full screen, it shows how to Add to Home
Screen; in the home-screen app there is nothing to do. Tests: `tests/e2e/fullscreen.spec.ts` (3).
Verified: 235 unit, 62/62 e2e (fullscreen.spec.ts new), the UI audit at 0 flags as an iPhone and an iPad in WebKit and in Chromium at text size A and A++ (with the new clipped, off-paper, covered and spill checks), build.

**Round 13 — what people say to the verdict, more people, a visit to the closed (14.XII.2026)** (D-072, D-073,
docs/ROUND13.md): a generated petitioner's parting line is now chosen when the clerk acts (`reactionFor`,
`src/sim/story/reactions.ts`), by what the decision is from their side (recorded, waved through, caught, a good
permit contested, sent upstairs rightly or for nothing) and in a tone (funny, angry, sad, neutral) their
personality leans to; `content/dialogue/reactions.yaml` has every outcome × tone and lines for eighteen faults;
the tone shows in the bubble's ink. Eight new personalities (15 in all: the comedian, the self-important, in
mourning, suspicious, pedantic, rough and cheerful, devout, the earnest student). A new tray fault from day 16:
a Visitation Permit to a host the Ledger has closed (`host-dead`, rule `core.host`; the look-up by name is free).
Text found by the sweep at A++ fixed, and the permit bot's redraw exception narrowed (B-144…B-150).
Verified: 244 unit (9 new, `round13.test.ts`), 62/62 e2e, the all-days sweep at A++ clean, the permit bot 824/824
right and EXACT over six saves, the progression audit (every correction ≥2 routes).

**Round 14 — more to catch, the lamp, days with meaning, the night made clearer, Help (14.XII.2026)** (D-074–D-076,
docs/ROUND14.md): four new ways a permit is void, each a Handbook page to tie an entry to — *void if altered* (from
day 4; the lamp's raking light shows the figure under the heavier ink), *no permit outlasts its booklet* (day 8),
*VOID in violet ink* (day 17; only the UV bulb shows it), the Board of Health's *Varrow closed* notice (days 18–23,
pinned red on the office board) — and the two lamp ones answer only after the paper has been under that light
(`Shift.light`). Permits are refused a little more often. The thread's pins go in at the entry's margin (no longer
on the words compared); the pen pencils its circle before it draws and asks for the proof, then the true value.
Shorter days (the bell at 16:30, four at most) and a **circular** on every working day without a memo (26 of
them). The Archive and the night are explained in the story (Pim's words on day 12, Brannock's, the first night's);
cabinets say what they hold; at night **TONIGHT** says what he has come for, the plan marks rooms with ◆, and things
not yet looked at glint; the night rooms are repainted lighter. A **Help** button offers a vague hint (and a
little more) when the story has stood still two days or after four idle minutes (hints for every board
assertion). The prologue rewritten where it made no sense (the baby, his work at Hallow, "Thursdays", the river).
`tools/segment-tour.ts` screenshots every part of the game. Tests: `tests/unit/round14.test.ts` (11). Bugs B-151…B-157.
Verified: 255 unit, 62/62 e2e, the permit bot 824/824 right and EXACT over six saves, the progression audit (every
correction ≥2 routes), the UI audit as an iPhone in WebKit at 0 flags, the all-days sweep at A++ clean after B-158.

**Round 15 — the Customs House as escape rooms, the Archive's secret, a text pass (14.XII.2026)** (D-077, D-078,
docs/ROUND15.md): every night lock can now be opened from clues inside the building, with prior knowledge only
saving time; two new rooms — the **clock room** (set the clock stopped since the fire; behind the face, Pim's notebook
with his drawer's number; the chime card gives the strongroom bells) and the **boiler room** (bank three valves from a
chalk chart, a plate, a card and a note; the coal chute opens as a second way out; a wrong setting is loud; the
stoker's book) — and every night room re-dressed and lit, the plan redrawn. The **Archive** deepens act by act (its
caption, Brannock's lines) and from day 24 its plinth holds **Drawer 0** (KEPT, from the cabinet tabs): the Ledger's first
fair copy of 372, where the family is written *removed*, not dead. Sentences that made no sense rewritten (B-159…B-161).
Tests: `tests/unit/round15.test.ts` (6); the night bot in `tests/unit/nightbot.ts`.
Verified: 261 unit, 62/62 e2e, the all-days sweep at A++ clean, the screenshot tour (33 parts, no page errors).

**Round 16 — the story streamlined; the clerk's booklet; notices; deeds; how he finds out (15.XII.2026)** (D-079–D-082,
docs/ROUND16.md, docs/STORY_BIBLE.md rewritten): the Quieting is 379 — the secret health checks, the Jubilee Draw and the
excursion to the Belvedere Gardens, the bridge shut behind it, the 6:10 that never ran, Ward C with nobody in it, the
fire, burials in ash; nine years on; the children older. The **Hall of Records** under the **Recording Act**; no market
in dead people's booklets (closed numbers removed). The booklet: **Map · eight Laws · Notices · Forms · Office**. **Day
notices** pinned on the board change the rules for a day or two. **Property Registration** with deeds (look the
seller up). **Anomalies** drawn per save but always coming; **sealed letters in Oske's tray** (a liberty); the **man with
the sandwich board**; Varrow now. Tests: `tests/unit/round16.test.ts` (13).
Verified: 272 unit; the permit bot 824/824 right and EXACT over six saves (deeds and notices included); e2e 62/62;
the sweep passes. **Phase 4** (D-083): no request tag — the request is said at the window, ASK repeats it; Oske's
letter is a greenish envelope among the day's papers: into the tray, or look at it and open it. 273 unit.
**Phase 4 follow-ups (16.XII.2026):** the story cases' forms say their request too (`requestSpeech` for L-12, R-3,
D-1, P-4, Q-9, M-7, RR-1: the form's own entries said plainly; statements on S-1 keep their own words); the
letter's cards and toast in the string table (`letter.*`); the letter's effects moved into `Game.trayLetter(id, how)`,
once only, and the desk leaves a letter already in the tray or opened off a replayed day (the plan is cached), so
Scrutiny is charged once. Story: Oske's intro on day 18 (`oske.d18`: the Board's "no fever" notice, *I typed one like
it once, the autumn before the Quieting*); a Hallow father on the Murmur (day 26, `m.hallow-tickets`: Hallow's
children changed at the Junction onto the special); the 6:10's date made 14 November 379 where it was still the old
6 February 380 (the woman who meets it, the Box 2 post, the timetable at night); Garrity's ASK no longer contradicts
his statement (the special went up in the morning, singing). 275 unit (`round16.test.ts`: every story form speaks
its request with no gaps; the letter charged once). PROGRESSION.md regenerated (it was stale; every correction ≥2).
Verified: 275 unit, e2e 62/62, the all-days sweep at A++ — which caught the envelope's heading squashed (0.53×) on every
letter day; it now reads DEPUTY REGISTRAR (B-163), re-swept clean on days 6, 7, 18 (`SWEEP_DAYS=6,7,18`), build.

**Round 17 (16.XII.2026, in progress; docs/ROUND17.md, D-084…):** after three days played, the maintainer asked for a
better thread and pen, more varied cases (typos, forgeries, booklets from nowhere), a one-page Lawbook, plain
notices and a wall to pin them on, new instruments, more requests and people who do something when refused.
**Phase 1 done** (D-084, D-085): the thread is drawn as string (shadow, underside, glint) with bouncing pins; what it
found hangs at its middle on a tag; a loose end snaps to the entry under the pointer (a ghost pin, a dashed run);
press an entry and drag to another to tie it; click a tied pin to pull it out. The pen is a red pencil in the hand
(the cursor); its circle is pencilled on the paper (`DocumentView.setCircle`, traced with overshoot, turns with
the paper, under papers on top); the slip opens as a short card beside the circle (`src/ui/SlipCard.ts`) offering
the proofs and values that bear on that entry (`relevantSources`/`relevantValues` in `slipChoices.ts`; "more…"
for the old full list); when complete, CONTESTED glints on the rack (no longer put in the hand). New sounds:
pencil, pen take/put (and, for later phases, shutter, alarm bell, glass, ink, revolver, tear, loupe, dropper).
**Phases 2–4 done** (D-086–D-088). *Cases:* more kinds of slip (a dropped letter; the year's figures swapped); a
district misspelt on a permit (`place-typo`, from day 3: not on the Map as written); a deed copied wrong onto the
registration (`deed-seller-typo`, `deed-address-typo`); booklets from districts on no map from day 2, mostly on the
booklet itself (`unknown-place`, new plausible names); forgeries (`Doc.forgery`, `src/ui/forgery.ts`): crude from day 2
(crayon, VERY OFFICIAL, a Lamb and Flag beer mat, a duck for an emblem), careful from day 5 (heading misspelt, band a
shade off, another permit's emblem, the wrong typewriter), proved against the specimen (`core.specimen`, Law 5, or the
permit's own page in Forms, which now shows its specimen card) and by the bearer asked; the new faults are weighted up
(`ERROR_WEIGHT`, ~13% of cases). *The booklet:* the Laws chapter is one spread — eight laws, a plain sentence each,
"not a fault" lines, ⇄ buttons for each clause in force (`chip:` on a rule, `lawRole()`); permit pages moved to Forms;
the eight laws and every notice reworded plainly. *The wall:* each notice in force is a slip on the desk (doc type
`notice`, planned by `StoryDirector.noticeDocs`); drag a notice, the circular or a memo up onto the office wall to pin
it (`src/ui/WallBoard.ts`: a cork strip on the wainscot; click it for the wall close up, ⇄ from a notice, TAKE DOWN);
pins are flags `wall:<docId>`; the auto-pinned red cards on the tally board are gone. *Instruments:* the loupe (day 9,
M; the band's microprint read out under the lens) and the reagent (day 25, R; a drop on an entry: blue-black, or a
brown bleed where it was washed and rewritten) with their Law 5 pages (`core.microprint`, `core.ink`) and a
`forged-invisible` fault each answers (`Shift.light(…, 'loupe')`, `Shift.drop`); DRAWER/TIDY and LOUPE/REAGENT share
rows; the last hint names the instrument. The permit bot plays them all (419/419 EXACT over 3 seeds). 289 unit.
**Phase 5 done** (D-089). *The Dog Licence* (`DL`, olive, a paw; from day 6): owner, the dog's name and breed; its
condition and its page in Forms list the Board's dangerous breeds (`BANNED_BREEDS`); fault `dog-banned`; comic lines.
*Trouble at the window* (`src/sim/story/incidents.ts`, `content/dialogue/incidents.yaml`, `src/ui/incidents.ts`):
after a decision some people do something, by temper and outcome, seeded per case, two a shift at most — the gun
(from day 12; once for certain by day 15; never within six days of the last), ink at the glass, a fist (a crack for
the day), the permit torn up, papers snatched, a faint, a sit-down. The counter has a shutter lever (S) and an alarm
push (A); a prompt with a countdown says what to do; the steel shutter rolls down over the glass, constables or the
porter walk in behind it. How it ends is paid for in the sim (`Game.resolveIncident`, `TUNING.round17.incident`:
fatigue, Standing, Scrutiny, minutes); lines carry [m]/[f] marks and the loader wants words for both. About one
incident every three working days. Tests: `round17.test.ts` (14), `tests/e2e/round17.spec.ts` (4).
Verified: 289 unit; e2e 66/66; the all-days sweep at A++ clean; the UI audit at A++ (new steps: Forms, the slip card,
the wall, the loupe, the gun) 0 flags; the permit bot 419/419 right and EXACT over 3 seeds; the progression audit
(every correction ≥2 routes).
*Canon (D-090):* Ada Merrin's card (d23) no longer comes "from the hill": it reaches her in a sack the sorting
office couldn't place, a quince loose in it, under a sorting label — a misrouting, as the story bible allows.

**Round 18 (16.XII.2026; docs/ROUND18.md, D-091–D-094):** the maintainer asked for a string that follows the mouse,
more to contest (a photograph that doesn't match), notices that are clearer and change the game, and (later) a play
check of everything, a more relevant Help, and a polished flow. *The string* is a verlet rope (`Rope`,
`src/ui/string.ts`): the loose end is the pointer, it trails and swings, tied threads swing with their papers, the
loose rope becomes the tied one; entries light during a drag-to-tie. *Photographs:* `photo-missing` (torn out, glue,
a corner left), `photo-lookalike`, `photo-resealed` (the dry-stamp ring printed on every booklet no longer meets; the
loupe reads it), weighted up with `photo-other`; lines for each. *Notices:* every pinned rule has `who`/`do`/`verb`
(loader-checked) and a stamp on its slip and wall card; new mechanics `demand` (Health Certificate, Letter of
Engagement, Lodging Certificate, handed over at ASK; `demand-missing/-expired/-other`), `tray` (`notice-tray`, REFER)
and `lookup` (`borrowed-number`); recording without the ASK or the look-up is a mistake (`Shift.noticeSkipped`);
eight new notices (days 3–4, 5, 9–10, 16–17, 22–23, 25–26, 26–27, 33–34); the generator draws 40% of a notice day's
permits from the people it is about (`noticeFocus`) and a third of their refusals for it (`noticeFault`). The solver,
the permit bot and the thread tests know it all. *Help:* a "?" on the desk's counter (today's notices; "And this
one?" — is a notice about the bearer); at night, tonight's lead. The gun's prompt is 4.2 s (6.5 relaxed), was 3.
*Gallery:* `npx playwright test --grep @gallery` → `screenshots/gallery/` (58 shots: photographs, forgeries, typos,
the Dog Licence, every notice mechanic, the wall, Help, every incident with its prompt and ending).
Verified: 300 unit; the permit bot 553/553 right and EXACT over 4 seeds.

## Exact next step (optional — nothing is broken)
0. Mobile: play it on the real iPhone and iPad (frame rate, Safari's bars, the soft keyboard, the feel of the pinch), away from home it is at https://almogb45.github.io/MysteryGame/ after `npm run deploy:pages` (docs/MOBILE.md §4).
1. Bring the Wall up to the finish of the rooms (the booth and archive were done in Round 9; `tools/art/office.ts`).
2. Replace placeholder art/audio (`npm run assets:swap`, docs/ART_AUDIO.md §3); the margin scrap, journal and dream would benefit most.
3. Writing pass: more margin thoughts for generated cases, more district voices in petitioner lines.
4. Give each known hand its own signature drawing (now all signatures share one font, so "Not the same hand" can only be taken on the thread's word); per-seed variety for dreams and the evening wireless; a use for Standing beyond the pay bonus.

## Work in progress
None.

## Known bugs
See docs/BUGS.md ("Open").

## Open questions
None.
