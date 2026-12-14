# BUGS

> Every playtest round starts with a baseline run and ends with a re-run. Open bugs at the top; fixed bugs
> keep their entry with the fix and the commit. IDs are stable.

## Baseline — Playtest Round 2 (before any change), 12.X.2026

| Check | Result |
|---|---|
| `npm run validate` | Content OK — 42 files, 948 template renders |
| `npm run check` (typecheck, lint, unit + simulation) | 95/95 passed |
| Headless play-through, Acts I–V + epilogue, every Act V route + fallback (`tests/unit/act5.test.ts`) | passed |
| Balance (careful / sloppy / bad clerk) | passed |
| Playwright (`npm run test:e2e`) | 25/25 passed (6.1 min) |
| Desktop smoke | booted, no console errors |

Playtest Round 1 (= milestone M9) was complete when this round began.

## Open

None.

## Round 16 — phase 4 follow-ups, 16.XII.2026

| ID | What the player hit | Fix |
|---|---|---|
| B-163 | (Sweep, A++) Oske's envelope on the desk: its heading FOR THE DEPUTY REGISTRAR squashed to 0.53× on every letter day | The envelope reads DEPUTY REGISTRAR (the cards keep the full address); `SWEEP_DAYS` re-checks chosen days |

## Round 15 — escape rooms after hours, the Archive's secret, text, 14.XII.2026

| ID | What the player hit | Fix |
|---|---|---|
| B-158 | (Sweep, A++) the audit called a long greeting "overflowing" by half a pixel: its 4 px tolerance was the speech's own padding | The overflow check allows for the text's own padding |
| B-159 | Oske, the tutorial and the epilogue still said the bell goes at five | Half past four |
| B-160 | Margin thoughts that didn't make sense: Ruth Coyle "given someone else's name"; "Two Ls, like a bell" | Rewritten |
| B-161 | Asides at odds with the story: Saturday as the lock day (it was Sunday); "the five of them" in the photograph for any family; a cork board "very short"; the census over-counting a house; "on the block" | Rewritten |
| B-162 | At night the rooms were too dark to read and plain; the strongroom's code could only be learned outside the building | Rooms re-dressed and lit; the clock room's chime card gives the bells |

## Round 14 — more to catch, the lamp, days with meaning, the night, Help, 14.XII.2026

| ID | What the player hit | Fix |
|---|---|---|
| B-151 | The thread's pins sat on the middle of each entry, and threads crossed the very words being compared | Pins go in at the entry's left margin, level with its label; settled matches fade |
| B-152 | Circling by hand left the player to find the TRUE and PROOF rows on the slip, from a list of fifty pages in Handbook order | Circling asks for the proof, then the true value, in turn; proofs that check something come first |
| B-153 | The prologue called the baby a would-be lock-keeper, had him a clerk in Ostrel who worked away in Hallow, told the official "Thursdays", and sent the fever "down the Varrow" | Rewritten (docs/ROUND14.md §6) |
| B-154 | At night, nothing said what he had come for or where; objects in dark rooms were hard to find | TONIGHT at the foot, ◆ on the plan, glints on what has not been looked at |
| B-155 | (Found by the iPhone audit) new Handbook pages with a `check` were filed under Anselbury, whose spread has no pages, and ran off the bottom | Only the map and the prefix table are Anselbury's; the rest are filed by kind |
| B-156 | (Found by the tour) the Help button never appeared on entering a room: it waited for the scene to be "running", which it is not while being created | Checked only for the idle case |
| B-157 | The UV VOID mark was small, pale, and under the reading tag | A large angled VOID in glowing ink with a dark edge across the permit's middle |

## Round 13 — reactions, more people, a visit to the closed, 14.XII.2026

Found by the all-days sweep at A++ (the round 12 changes' re-run) and while adding the new check.

| ID | What the player hit | Fix |
|---|---|---|
| B-144 | (Sweep, A++) the first letter of a speech at the window cut by a pixel on its left | The speech has a pixel's room on the left and three on the right (asides are italic) |
| B-145 | (Sweep, A++) Hester Vane's statement (day 24) was a long paragraph on a small slip, shrunk to 55% | It is on letter paper |
| B-146 | (Sweep, A++) "Wren Bridge quarantine ward" squeezed to half its width on the Remembrance File | The place has a whole row; Class beside the date |
| B-147 | (Tool) The sweep called fitted speech at A++ "squashed" at 72% though it read larger than at A | Squashed now means under 75% of its size at the normal setting, or out of shape |
| B-148 | (Latent) The Closing Act's free look-up compared numbers after taking out the letter *s* (`/s+/`) rather than spaces | `/\s+/`; a test spaces a number out |
| B-149 | (Tool, older than this round) The permit bot contested one ration-district permit for the wrong reason (seed PLAYER4, day 4: permit Corrow, booklet Ostrel, 87 Sallow Street): it excused *any* district mismatch on the redrawn streets | The bot excuses only Ostrel against Hallow Junction there (`boundaryExplained`), as the Handbook says; the case itself was fair. 824/824 EXACT over six saves |
| B-150 | (Sweep, A++, after B-144) two long speeches ran 3–4 px out of the right of the bubble | `fitWrapped` wraps short of the box by the text's own padding |

## Round 12 — text that clips, full screen, 14.XII.2026

Found by the UI audit run as an iPhone and an iPad in WebKit and in Chromium at A and A++, with the new checks
(letters cut by their canvas, text off its paper or under the dog-ear, text under the ☰), and by reading every
screenshot.

| ID | What the player hit | Fix |
|---|---|---|
| B-136 | On a phone at A++, the day-33 margin note grew down over the request tag | The note keeps above the tag; its writing shrinks a little instead |
| B-137 | The last stroke of large handwritten and italic lines cut by a few pixels ("Who waits for you at home?", the narrator in the archive); descenders (g, y, p) of many texts lost their last row in Chromium | Every text padded a pixel below and right; slanted faces in proportion to their size; the dialogue box pads the narrator's italic |
| B-138 | Every booklet's "IDENTITY BOOKLET" ran under the dog-eared corner; the census return's heading too | Paper headings stop short of the corner |
| B-139 | On a touch screen the ☰ menu covered the end of Oske's note lines and its ✕; at night it sat on the PLAN button | The note is narrower on a touch screen; PLAN moves left |
| B-140 | The family portrait's caption squashed to half size with long names at A++ | Three lines' room under the photograph |
| B-141 | The power-cut list's title was longer than its paper | Shortened ("CLOSED NUMBERS · EXTRACT FOR THE COUNTER") |
| B-142 | (Found by the sweep at A++) a long speech at the window ran out of the bubble onto the counter ("…letters come with no stamp on them."), and a long line out of the dialogue box; a tall bubble hid the ASK button | `fitWrapped`: the text re-wraps a little smaller to fit its box (never below 70%); the bubble ends above ASK; the audit's new *spill* check holds every boxed text to its box |
| B-143 | (Found by the sweep at A++) a booklet's Class mark printed below the foot of the booklet; long addresses squeezed to 60% width | The Class beside the photograph; the address, and the reason on forms L-12 and P-4, may wrap onto more lines (`lines:` on a field) before they shrink; the work permit's Trade a size smaller |

## Round 11 — readable lessons, thoughts, the flat and the street, 13.XII.2026

| ID | What the player hit | Fix |
|---|---|---|
| B-132 | Tutorial cards were a wall of 7-px text (a whole lesson in one card), and Oske's desk note was in a small handwriting face | Cards wider with 8.5-px type, a page lesson shown a paragraph at a time; the note printed at 7.5 px |
| B-133 | On a busy morning the street's caption ran three lines, under the "To work ›" button | The button stands above the caption strip |
| B-134 | (Found in testing) a thought shown over an open card covered it | Thoughts sit under cards and lessons (depth 1950) |
| B-135 | (Found in testing) the notebook of what he knows ran off the top of the screen by Act III | It reads a page at a time, newest first |

## Round 10 — mobile, 13.XII.2026

Found by playing in WebKit as an iPhone 14 Pro Max and an iPad, sideways, with touch (`tools/mobile-tour.ts`,
`tests/e2e/mobile.spec.ts`, `tests/e2e/mobile-pinch.spec.ts`).

| ID | What the player hit | Fix |
|---|---|---|
| B-126 | On an iPhone or iPad every letter was soft: the canvas was drawn at 640×360 and stretched 3.8× over a Retina screen | The touch-screen zoom counts device pixels (1920×1080) |
| B-127 | Labels and tutorials named keys a touch screen hasn't got: LAMP (L), COMPARE (TAB), "press 2", "LOOK (ENTER)" | Keys dropped on touch screens; tutorials say tap; case hints use [key:] marks |
| B-128 | The soft keyboard's hidden input sat at the foot of the page: iOS could scroll the game up to show it, and what was typed was under the keyboard | A visible input bar across the top while typing |
| B-129 | At text size A++ (a phone's default) the stamp names ran together ("SO RECORDEDCONTESTED") and HANDBOOK touched LAMP | The names nudged apart on the lip (`NAME_NUDGE`); HANDBOOK a pixel higher |
| B-131 | (Found by the text audit at A++) the family portrait squashed long names: Merriweather to 0.63 in the narrow maiden-name slot, any surname to 0.74 by height | The name slots two pixels taller; the maiden name gets the wider slot of its card (80, the given name 66) |
| B-130 | (Found in testing) a pinch zoom was undone a moment later: the first tap's full-screen request runs the resize handler | The zoom resets only when the window's size really changed |

## Round 9 — the office's lore, a mechanic every day, after hours, 12.XII.2026

Found by touring the desk at ten days at 2× (`tools/desk-tour.ts`), the night scene room by room, the unit
suite and the bots. Regression tests: `tests/unit/round9.test.ts`.

| ID | What the player hit | Fix |
|---|---|---|
| B-115 | The index-card paper's red rule ran through its printed header (the Census Return and Carter's Licence read as crossed out) | Rule moved under the header (`docCard`) |
| B-116 | The quota board's blue pin sat on the first line of the permit key, and the forms line hung off the card onto the cork | The key is its own card, pinned at its head, sized to what is on it; the forms line on the card (`Desk.buildBooth`) |
| B-117 | The stamp rack's names (4 px), the tray's label and the slip pad's last line were under the 5 px floor (D-057) | 5 px, fitted |
| B-118 | Day 1's lesson note covered the booklet's head and the terminal | Pinned on the wall above the desk, its foot on the dado rail |
| B-119 | With COMPARE up and the pointer off the canvas, the thread ran to the top-left corner of the screen | The hand (and its thread) is drawn only while the pointer is over the canvas |
| B-120 | A fourteen-year-old pit hand said "Good morning, young man. I've brought my reading glasses this time" | Personalities take an age range; "elderly" is 60 and over; its lines don't assume a sex |
| B-121 | The clock's time sat on the clock case's shadow | A brass plate under the clock, the time lettered on it |
| B-122 | Permits came to Closed Records with no reason given, and nobody said why their papers were wrong | The Closing Act (D-063); motive lines by fault (QUESTION / ASK) |
| B-123 | (night) A hover label appeared at the top-left corner until the mouse moved | Positioned at the pointer when shown (`RoomScene.hotspot`) |
| B-124 | (night) The clerk and the porter could pass through each other in a doorway unseen | Meeting in a doorway is being caught (`NightRun.tick`) |
| B-125 | Archive drawer labels were 3.5 px | 5 px, fitted |

## Round 8 — stories, the evening board, readable text, 10.XII.2026

Reported by the user (B-107) or found while building and playing Round 8 (screenshots of every step, the
unit and e2e suites, the vignette report and the fairness bot). Regression tests: `tests/unit/round8.test.ts`,
`tests/e2e/round8.spec.ts`.

| ID | What the player hit | Fix |
|---|---|---|
| B-107 | Grabbing a stamp, it disappeared (reported). The carry spring was integrated in one step per frame: at 50 ms a frame (20 fps, or a hitch) it was unstable and flung the stamp to −10¹¹ px | Small fixed steps (≤ 8 ms); a non-finite or far-off stamp is put back in the hand |
| B-108 | Small labels smeared ("COMPARE" read "OOMPARE", "CONTESTED" "OONTESTED"): Silkscreen drawn at sizes it can't draw | Labels in Atkinson Hyperlegible bold capitals (D-057) |
| B-109 | In buttons and toasts "5" read as "S" and "C" as "O" (Pixelify Sans) | UI text in Atkinson Hyperlegible |
| B-110 | Storied petitioners all came with clean papers: the desk got easier the more stories there were | Most leave the outcome to the day's draw; the generator never overwrites an entry a story forces |
| B-111 | A storied petitioner could take the place of an event's extra person (the ration review sent no Provision Permits) | Stories take ordinary places only |
| B-112 | The day's calendar card and the morning's dialogue (and the coach) came up together | The morning's scenes and lessons wait for the card |
| B-114 | Two petitioners in five said only "Morning." and never what they wanted: the purpose line fell back to a "default" pool that doesn't exist | The purpose is always said (`sayPurpose()`) |
| B-113 | A case's card on the board said its date twice ("Joss Harrow (17.III.388)" over "Tue 17.III") | The card's own foot carries the day |

## Round 7 — two papers, heavy stamps, pins, voices, 10.XII.2026

Found while building and playing Round 7 with the real mouse (screenshots of every step), the e2e suite
and the text audit. Regression tests: `tests/unit/round7.test.ts`, `tests/e2e/round7.spec.ts`.

| ID | What the player hit | Fix |
|---|---|---|
| B-099 | Threading a permit's CONDITIONS to the booklet's District offered only the booklet as the wrong end: the right contest was impossible from that thread | The card offers the entry the condition governs (FROM, DISTRICT, UNTIL), with the booklet's value as the truth (`governedKey()`) |
| B-100 | A permit's own expiry had one route to its fault (the calendar) | The In-date page proves it too |
| B-101 | The booklet sat over the permit's seal | Permit low left, booklet high right: neither hides a word |
| B-102 | The speech bubble was sized for an empty line once lines typed out | Sized for the whole line before typing |
| B-103 | The reading tag kept saying "tie the thread here" after the thread was tied, and stayed over the contest card | It follows the thread's state and hides under overlays |
| B-104 | Permit entries touched their labels; VALID UNTIL ran into CONDITIONS (text audit) | Entries a pixel lower, fields above the conditions strip |
| B-105 | The wall notice listed six form revisions that came to the window on no day | A key to the permits in force; a story form's revision on its day |
| B-106 | A thread that compared nothing stayed on the desk as clutter | Its pins come out after its label |

## Round 5 — simpler mechanics, clipping and polish, 9.XII.2026

The desk's contest flow rebuilt (docs/DESK_REDESIGN.md §11, D-041…D-043), then a text audit of every scene
at text scale 1 and 1.3 (`npm run audit:ui`, screenshots in `screenshots/audit/`, not committed).
Regression tests: `tests/unit/round5.test.ts` (8), `tests/e2e/round5.spec.ts` (3).

| ID | What the player hit | Fix |
|---|---|---|
| B-076 | Threading the removal clause first and the new district second said "That clause does not apply" — the clause was taken for the destination | The destination is the entry, whichever end it is |
| B-077 | A missing paper could only be contested through the proof picker; no thread could show it | A clause listing a form's papers, tied to the request, names what is missing |
| B-078 | The form-number box cut its second line ("REV. 4" half under the frame) | Box drawn 18 px tall; the text fits it |
| B-079 | An open booklet's heading ran across its spine ("CIVIC LEDGER · I│DENTITY") | Half on each page |
| B-080 | At larger text, booklet entries ran off the right page ("Hallow Junctic") and printed labels ran into their entries | Entries fit their box and the paper; labels stay small (`fit`) |
| B-081 | Rulebook clause titles that wrap ran over their text; four clauses a side overflowed the page at larger text | Text below the title; sides hold what fits by height |
| B-082 | Cork-board cards cut their note mid-word ("only one child … is marked decease") | Cut at a word, with "…", inside the card |
| B-083 | Button labels overflowed their buttons at larger text ("Sit at the typewriter (the office, after hours)") | Labels shrink evenly to fit, and refit when settings change |
| B-084 | The Plan's card texts ran into their buttons, and one ally's needs into the next, at larger text | Fitted to their space |
| B-085 | The forgery's opening line ("The office, after hours…") lay over the revision buttons | Along the foot of the screen |
| B-086 | A long room caption ran off the bottom of the screen | The strip grows upward |
| B-087 | The bell's toast ("Finish this one and go home") lay across the day's report | Cleared when the report opens |
| B-088 | The notebook's long hand names ran under their samples | A column of their own |
| B-089 | The stamp keys (1, 2) sat half off the bottom of the screen at larger text | Anchored above the edge |
| B-090 | The family portrait's motto collided with a two-line caption at larger text | Placed under the caption |
| B-091 | The thread pad cut each thread at 62 characters; the slip's PROOF line was squashed flat to fit | Short "Paper · Entry" lines; one-line fields shrink evenly |
| B-092 | A rulebook clause stayed highlighted after the pointer left it | Cleared on pointer-out |
| B-093 | A petitioner leaving the window sank through the counter and over the desk (arrivals rose through it) | Seen through the glass only (a mask on the booth window) |
| B-094 | The coach and the handbook named the stamp keys "ONE" and "TWO" | Keys shown as players read them (`shownKey`) |
| B-095 | A clerk who did the next thing while a "Next" card was up (clicked an entry during "Read the request first") was then made to wait for it again | The coach takes an action meant for the next step |
| B-096 | The second paper of a case landed 40 px under the first, hiding most of it (the first case's date of birth under the booklet) | Papers fan down the whole height of the desk |
| B-098 | At the largest text size the quota note wrapped "Quota 5" and "Done" fell off the paper | Fitted to the note |
| B-097 | The flat's window had rain painted into it on dry days; the bed was a beige block; the kiosk had a blank plate | Rooftops through the window (rain only when it rains); a quilt and an iron bed; the kiosk's keys, coin box and name |

## Playtest Round 4 — a hand play-through and a two-seed RNG comparison, 13–14.X.2026

Played as a new player through the real UI (a Playwright-driven browser, mouse and keyboard), seed P4XNMJ8H,
three children, prologue to credits: every day of Acts I–V (story cases by hand; from day 4 the routine
generated cases were resolved by the game's solver), the archive (Amber 1801 from Pim's blotter and the
Lottery card, Crimson 0827 from the Wall, Heron 4910 from the skipping rhyme), the cork board, the map
cabinet, the UV and carbon lamps, Remembrance night, the plan (Fisk, Pim, Oske, Wynn), the forgery (all seven
checks), the long crate, the leak, the reunion, the Reunion Registry and the epilogue. Then a headless
comparison of two seeds (`npx tsx tools/rng-compare.ts`): seed A replays identically; seed B differs in the
per-save codes, the town, every case, the street, surprises and posters.
Regression tests: `tests/unit/playtest4.test.ts` (11), `tests/e2e/playtest4.spec.ts` (6).

| ID | What the player hit | Fix |
|---|---|---|
| B-051 | Phaser keeps a scene's last start data when restarted without new data: after the first Sunday every weekday evening said "A whole day of his own"; after typing any archive code, **every later archive visit reopened that drawer by itself, logging an unauthorized access and +8 Scrutiny** | Scenes are always started with data (`BaseScene.goto`, every `scene.start`) |
| B-052 | After dragging any paper, a thread started on the face, the calendar, a clause or a known hand never landed on a paper (stale `dragMoved`) | Reset on every new press that isn't on a paper |
| B-053 | The keyboard stamp (ENTER) came down on whatever paper lay over the request's middle ("That's not the request. The ink's on it now.") | The request is opened and raised first |
| B-054 | The terminal's search list said "Ostrel" for a 380-boundary street while the printed extract said "Hallow Junction" | The list shows the Ledger's district |
| B-055 | World-event news wrapped round: STRIKE ENDS, then DOWN TOOLS again; the election result before polling day; Remembrance wireless the day after Remembrance | `arcBeat` spreads an arc's items over its days without wrapping; Remembrance arc ends on day 20; "VOTES ON THE 2ND" |
| B-056 | Day 1 records an L-12 its certificate supports; Penhallow's duplicate and Rook's date (form + ferry log) were the same kind of request but cited SO RECORDED as wrong | Both accept SO RECORDED as well as a contest, same effects (D-038) |
| B-057 | Getting Penhallow wrong meant "two digits transposed" was never learned: a Chapter 1 blank no answer could fill | A wrong story verdict teaches what its citation says |
| B-058 | The journal remembered things not done: Penhallow "found" when he was missed (d2); "Sunday in the archive" without going (d14); "Sunday. I opened a cabinet" opened on the Saturday (d21); the Tellmark "is mine now" before the typewriter (d32) | Day 2 and 14 variants; wording |
| B-059 | Keeping a Q file at the counter silently raised Scrutiny even when the game accepted it — including Remembrance Day, when Oske asks the counter to issue certificates | Waived on Remembrance Day; otherwise announced ("somebody writes something down") (D-039) |
| B-060 | Margin thought "Born the same day of the year as Iris." with Iris at the window (Reunion Registry) | No generic aching thoughts in the epilogue |
| B-061 | Hester Vane: "My name. Spelt wrong" on a date-of-birth correction; Edda Marrow: Pella "would be twenty-three now" (22 until June); the epilogue's "Old **Mr** Merrin" (a widow); Wynn's "Give me two nights" when recruited on the last night | Lines corrected |
| B-062 | A marriage recorded at the desk never reached the Ledger: Wanda Quill wed Oskar Dyer (d4) and Lorne Knowle (d32); Gerald Chalk was back with another L-12 five days after his first | M-7 leaves a "Married to" note and the generator respects it; people the desk amended in the last 14 days aren't sent back |
| B-063 | The same surprise again and again (the kettle five times, the cracked pane three, the coin on the stairs on consecutive days); the same In Brief items within days | 12-day cooldown; In Brief walks one shuffle per save |
| B-064 | An evening surprise card (Teo and his sums) opened over the night screen and the dream, and vanished unanswered | No surprise once he has gone to bed; cards take 1/2/SPACE/ENTER |
| B-065 | A tube capsule nobody clicked was never opened: the seed requisition, the Heron Register page, the plaque photograph could all be missed for good | Brought round at the bell (and its arrival beats play) |
| B-066 | Matching her hand on the seed requisition — the game's emotional peak — was optional and easy to miss | Two margin nudges, then the evening plays the discovery at home beside her letters (D-036) |
| B-067 | Leaving the Wall without clicking the man with his hat lost the Crimson clue, though day 28 narrates it as seen | He is passed on the towpath on the way home |
| B-068 | Only the first Act V evening opened the plan; the others could be slept through | Every Act V evening opens on the plan |
| B-069 | Amber (day 12) and Crimson (day 20) answered Acts III and IV outright: Ostrel Heights, the trades, the staging plan, "Ambrose — dead above" | Cards filed when their act begins, with Brannock's notes (D-037) |
| B-070 | The prologue's "Go on" sat under the dialogue box; SPACE/ENTER couldn't press it; coach cards and surprise cards outside the desk were mouse-only | Button above the box; keyboard for all three |
| B-071 | The assertion sheet scrolled with no cue that it did (Chapter 3 was invisible); the notes column showed only the last 26 notes, so the first week's clues were unreachable late in the game | Scroll cues, arrow/page keys; every note, scrollable |
| B-072 | Poster titles cut mid-word ("COAL: TWO HUNDREDWEI") | Whole words per line, scaled to fit |
| B-073 | The epilogue's street still said "No entry beyond the Rise Road gate"; the five cups were only in a caption; "Two chairs" with one drawn | Epilogue posters; cups and teapot drawn; caption |
| B-074 | The M-7 rule asked for "unmarried in the Ledger", which the desk can't show; the 380 boundary herring came from day 1 but its rule from day 3; "Left behind were fathers left behind." | Rule text; rule from day 1; option "the fathers" |
| B-075 | No money pressure (a careful save ends with ~690 cr) and Standing at 100 from day 4 | Tighter pay and rations (D-040); Standing left as is (note) |

### Re-run — end of Playtest Round 4

| Check | Result |
|---|---|
| `npm run validate` | Content OK — 48 files, 1182 template renders |
| `npm run check` | 156/156 unit + simulation (was 145) |
| `npm run audit:progression` | every required correction has ≥ 2 proof routes (Penhallow and Rook are no longer required corrections: SO RECORDED also solves them) |
| `npx tsx tools/rng-compare.ts P4XNMJ8H QW7ZK2LM` | seed A replays identically; seeds differ in codes, town, cases, street, surprises; a careful scripted clerk now ends with ~400 cr (was ~700) |
| Playwright (`npm run test:e2e`) | 41/41 passed in one clean run (11.3 min), incl. the 6 new Round 4 specs |
| `npm run test:sweep` | days 1–35, every scene, every case: passed (20.8 min) |
| `npm run build` | built |
| `npm run desktop:smoke` | **booted: false** on this machine at the end of the session — and equally for the unchanged previous commit (stashed and rebuilt), while it booted at the start; the same production build boots without errors in Chromium (`vite preview`). Environmental (no GPU context for the Electron window); re-run when the desktop is unlocked. |

**Notes, not bugs:** every signature is drawn in the same handwriting font, so a "Not the same hand" thread
can't be checked by eye; at native size the handwriting font makes a/i ambiguous (the thread is the safety);
the female portrait's scarf reads as a beard in the placeholder art; dreams, the evening wireless and office
gossip are authored per day and identical on every seed; Standing still has little use beyond the pay bonus.

## Playtest Round 3 — a full hand play-through, day 1 to the credits, 12–13.X.2026

Played as a new player through the real UI (mouse and keyboard, a Playwright-driven browser), every day from the
prologue to the credits, on one save: Acts I–V, Remembrance night, the archive (Grey, Amber by Pim's mnemonic,
Crimson, Heron by the four-bells rhyme), the plan (Pim, Tale, Fisk), the forgery (all seven checks passed), the
leak on Address night, Gate Nine by the paper route, the reunion, the Reunion Registry and the epilogue.
Every bug below was fixed as found, with a regression test where the sim could carry one
(`tests/unit/playtest3.test.ts`, `tests/e2e/finale.spec.ts`).

| ID | What the player hit | Fix |
|---|---|---|
| B-020 | "fi" drew as "A" in Pixelify Sans ("the Arst person") | Canvas ligatures off for every text style |
| B-021 | The proof picker cut the list at 24 rows; late in the game the clause a case needed was unreachable | Multi-column picker, every proof listed |
| B-022 | With the shift timer off the shift could not end (soft-lock) | END SHIFT on the desk when idle; each verdict moves the clock |
| B-023 | Papers slid under the slip pad and stamp rack, or off screen on TIDY/unfold; the booklet seal covered its own address | Depth bands fixed; papers kept on screen; unfolded papers open leftward clear of the pad; seal moved |
| B-024 | Greetings ignored the clock ("Morning." at four); D-1 petitioners named the relation backwards ("my mother" from the mother) | `timelyGreeting`; inverse relation in speech |
| B-025 | Every household shared one `childIds` array: children were their own children, a dead man could register his own death | Fresh arrays per citizen |
| B-026 | Moira Rook (and other applicants for someone else) showed the dead man's face at the window | The face is the applicant's |
| B-027 | "Someone else" in a booklet photo could look like the person at the window | Photo-other differs plainly (skin or hair) |
| B-028 | Asked about an innocent mismatch (married name, Fennick "c."), the petitioner shrugged | Herring-specific answers |
| B-029 | A story case sent to the tray left no card: the Private Ledger was empty on day 10 | Every decided story case leaves a card; old saves are back-filled |
| B-030 | The same citizen came to the window twice in one day with papers that disagreed | Generator avoids people already seen that day |
| B-031 | Q-9 forms gave the lost one's relation where the authored files give the inquirer's | Inquirer's relation on the form, the lost one's aloud |
| B-032 | Archive section labels unreadable on the crimson and heron bars; the board's count lagged confirmations | Label colour per bar; count follows `choose()` |
| B-033 | The journal recorded things the player never did: a lantern never bought (d20), her hand never matched (d19), the heron under a UV lamp never used (d16), the maps never opened (d17), Amber never read (d21), Crimson (d28), the signed family file (d29), the plaque photograph never collected (d30), the Murmur scrubbed (d23) | Journal days take `variants` (first matching `if` wins); defaults tell only what always happens |
| B-034 | ESC in the archive opened the pause menu over an open fiche | `escapeOverlay()` hook: ESC closes the reader first |
| B-035 | After typing a cabinet code the drawer asked for did not open (its timer died with the restarted scene) | The drawer travels through `scene.restart` data |
| B-036 | The Wall scene spelled out the Crimson code on day 20 ("Nought, nine, two, one"), so the Selection Order and the whole staging plan could be read a week before Act IV reveals each part | The panel and row stay (a sharp player can still deduce it); the digits are gone; Brannock's day-28 line makes the link |
| B-037 | Dorran Fisk's booklet photo was an assembled stranger next to his drawn portrait | Booklets of drawn characters use the drawn face (`photoKey`) |
| B-038 | Ada Merrin's card from OS 44 (a district that doesn't exist) scored "— none" as half right, while Heron Walk (OS 46) scored it full | `orNone` on authored corrections |
| B-039 | A generated "Hester Vane" came to the window on day 16; the St. Ide's nurse Hester Vane came on day 24 (also Lorne Babb) | Strangers never carry a story person's full name (renamed without an RNG draw, so saves keep their town) |
| B-040 | The same street scene every other morning (the lodger argument days 22, 24, 26); office news repeated (Mr Fell, days 29–30); a recurring sunny day "for the first time in weeks" | Arc scenes once each; overheard lines walked without repeats; colleague lines once |
| B-041 | A street line put the Deputy at "Panel Seven" (the panel varies per save) and ran on the morning of Remembrance Day itself | `{@oskePanelWordCap}`, days 22–26 |
| B-042 | Q-9 petitioners asked "where is he buried" over forms requesting the circumstances of death | Purpose lines per request |
| B-043 | Brannock's assists said "since you won't open it" / "you should have read Amber" to a player who had | Line `if:` on `code.crimson` / `code.amber` |
| B-044 | D-1 and Q-9 petitioners opened with district jokes ("Ah. Finally.") | A quiet `somber` greeting pool |
| B-045 | Act V's plan was only a hotspot on the cork board: a player could sleep through two of the three planning evenings | The first Act V evening opens the plan (after any memory) |
| B-046 | Pim sends down a real blank H-2, yet the forgery made the revision a guess | Pim's blank fixes Rev. 4 |
| B-047 | "Monday, 6 April. Sunday. No office today." | Rest-day caption names the real weekday |
| B-048 | The epilogue morning (a year on, sun) was the rainy flat with "two chairs, his hat on the other" | Sunlight on the window, five cups and her moth on the table, rain ambience only when raining |
| B-049 | The family's Heron address was a random Bell Lane number; the family file and its beat say 6 | Fixed at 6 (the roll is kept) |
| B-050 | Reunion claims had an empty signature line | Signed by the claimant |

**Notes, not bugs:** placeholder art shows its limits (the bed is a flat rectangle; the window art has rain painted
in); the kiosk has an empty gold plate above it;
on the reunion "Wynn found Bel" is said even if the player never met Wynn (the public leak can carry it).
Unauthorised archive access costs Scrutiny 8 that decays 3 a day, so it is mild.

### Re-run — end of Playtest Round 3

| Check | Result |
|---|---|
| `npm run validate` | Content OK — 48 files, 1164 template renders |
| `npm run check` | 145/145 unit + simulation (was 125 before the round) |
| `npm run audit:progression` | all 93 required corrections have ≥ 2 proof routes |
| Playwright (`npm run test:e2e`) | 35/35 passed in one clean run (9.3 min) |
| `npm run test:sweep` | days 1–35, every scene, every case: passed (20.6 min) |
| `npm run build` + `npm run desktop:smoke` | built; booted, no console errors |

## Re-run — end of Playtest Round 2

| Check | Result |
|---|---|
| `npm run validate` | Content OK — 48 files, 1086 template renders |
| `npm run check` | 125/125 unit + simulation tests (incl. monkey on 4 seeds, two to day 36) |
| `npm run audit:progression` | every required correction has ≥ 2 routes (docs/PROGRESSION.md) |
| Playwright | 32 specs: 29 passed in the full run; the 3 failures were B-011, B-012 (fixed) and B-016 (flake), all passing on rerun |
| `npm run build` | OK |

## Pre-playtest pass (after P2), 12.X.2026

| Check | Result |
|---|---|
| `npm run check` | 125/125 unit + simulation |
| `npm run audit:progression` | ≥ 2 routes for every required correction |
| Playwright (`npm run test:e2e`) | 33/33 passed in one clean run (7.5 min), incl. the new desk-pause test; B-016's test passed |
| `npm run test:sweep` (new, opt-in) | Days 1–35: Home, Commute, every case at the Desk, Evening, Pinboard — no page errors, every paper on screen (18.5 min) |
| `npm run desktop:smoke` | booted, no console errors |

## Fixed

| ID | Bug | Fix |
|---|---|---|
| B-001 | (Round 1) Map town names drawn over rail lines | Haloed labels, lifted above the dot (`MapView.ts`) |
| B-002 | (Round 1) At A++ text size, one-line entries wrapped onto the label below | Shrink-to-fit instead of wrapping (`DocumentView.ts`) |
| B-003 | (Round 1) Hotspot outlines and focus entries leaked when a room rebuilt its hotspots | `RoomScene.clearHotspots()` |
| B-004 | (Round 1) Full e2e run once lost the dev server mid-run (8 fast failures) | Not reproduced in 3 later full runs; watch |
| B-005 | Papers' grab areas were offset by half the paper (Phaser containers add displayOrigin to the hit test): the top-left quarter couldn't be grabbed, empty desk past the bottom-right could | Hit callback subtracts displayOrigin; audited for every doc type, rotated and folded (`deskfeel.spec.ts`) |
| B-006 | Grab tests for papers didn't exist | `testGrabAudit()` probes 405 points per paper + the corner |
| B-007 | Private Ledger cards had the same half-card grab offset as B-005 | Same displayOrigin-correcting hit callback (`Pinboard.ts`) |
| B-008 | Two Act I tutorial lines still said "REFERRED" after the redesign | Reworded to Oske's tray (`act1.yaml`) |
| B-009 | World-event news never reached the newspaper (every day has an authored front page) and the morning wireless | Arc stories run under the day's headline; the arc's radio line is appended (`director.ts`) |
| B-010 | Margin thoughts were pale blue on dark wood (unreadable) and overlapped the rulebook | Pencilled on a paper scrap tucked into the window corner (`ui/innerLife.ts`) |
| B-011 | A dream waited for a click, so "Sleep" could appear to hang (caught by `dayloop.spec`) | Dreams advance on their own; a click only hurries them |
| B-012 | `acts12.spec` used the removed `tools.toggle('magnifier')` | Uses the lamp (`tools.set('lamp')`) |
| B-013 | Story ids for thoughts could name a case that doesn't exist, silently | Validator checks `when: case` ids |
| B-014 | Pinboard note titles were squashed vertically when long | Cut to one line with an ellipsis |
| B-015 | (content) The new porter shared a surname with the honest ferry clerk J. Pask | Porter renamed Arno Tibb |
| B-017 | Papers ran off the bottom of the screen: every full-height form landed 4 px low, and the 2nd/3rd papers of a case were staggered 40–80 px below the screen (day 12: memo and blotter), so their dates, signatures and a stamp near the edge were out of sight | `placeDoc` fits every paper wholly on screen (wider sideways fan instead); `sweep.spec` checks every paper of every case on every day |
| B-018 | The stamp's hit-stop froze all tweens and resumed them from `window.setTimeout`, which bailed out if the scene wasn't active — a pause or scene change in that 70 ms would leave tweens frozen and the stamp stuck down (and the tween manager outlives a restart, so the next day too) | Resumed from the scene clock (pauses and clears with the scene); `create` resets `tweens.timeScale` |
| B-016 | `deskfeel › the stamp lands exactly…` timed out once waiting for the desk to go idle | Root cause: content YAML was edited while that run was in flight; Vite reloaded the page under the test (back to Title, desk state `intro`). Reproduced on demand by touching a content file mid-test. Playwright now runs its own Vite on port 5174 with no HMR and no file watching (`LEDGER_E2E`), so edits can't reach a running test — verified by touching `Desk.ts` and content three times during repeated runs (3/3 pass) — and 25/25 under full CPU load |
| B-019 | ESC never paused at the desk (README promised it), so a seven-minute shift had no way to settings, the Handbook or the title screen | ESC with nothing in hand opens the pause menu and stops the desk and its clock; Save is shown disabled ("after the shift") because a mid-shift save would replay the day's tips and standing |
