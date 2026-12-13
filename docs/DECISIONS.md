# DECISIONS

Decisions made where the brief was silent or where a trade-off was needed. Newest at the bottom. Format: **D-NNN — title** — decision — why.

**D-001 — Engine: Phaser 3.90, pinned.** `npm install phaser` resolved to Phaser 4; the brief specifies Phaser 3 and the Phaser 3 API is stable and well documented. Pinned `phaser@^3.90.0`. TypeScript 6 strict, Vite 8, Vitest 5, Zod 4.

**D-002 — Hybrid pixel rendering.** All art is authored at the internal resolution **640×360** and drawn with nearest-neighbour filtering at an **integer zoom** (letterboxed). The canvas itself is sized to `640·z × 360·z` and every camera is zoomed by `z` from the top-left, rather than CSS-upscaling a 640×360 canvas. Text objects render at `resolution = z`, so they stay crisp at native screen resolution. *Why:* this is a reading game. A 640×360 canvas makes text-scaling, the dyslexia font and handwriting legibility impossible. Pixel art remains pixel-perfect; only glyphs get extra resolution. (Papers, Please gets away with bitmap fonts because it has far less text.)

**D-003 — Fonts (all SIL OFL / Apache, bundled via @fontsource).**
UI: *Pixelify Sans*; small caps labels: *Silkscreen*; terminal: *VT323*; typewriter: *Special Elite*; handwriting: *Caveat* (legible at 2×); carved stone & headstone: *Cinzel*; newspaper headlines: *IM Fell English*; dyslexia-friendly / high-legibility option: *Atkinson Hyperlegible* (OpenDyslexic isn't packaged on npm; Atkinson is designed for low-vision legibility and is the closest maintained option).

**D-004 — Asset pipeline and swap workflow (user requirement).** Every art and audio asset is declared once in `assets/manifest.json` with key, kind, intended size/format and status (`placeholder` | `final`). `npm run assets:gen` writes generated placeholders to `assets/placeholder/` (PNG via pngjs, WAV via a tiny synth). At runtime the Boot scene loads `assets/final/<file>` when the entry's status is `final`, otherwise `assets/placeholder/<file>`. `npm run assets:swap <key> <file>` validates a final file (format, dimensions, frame grid, audio sample rate) against the manifest, copies it into `assets/final/`, and flips the status. `assets:revert <key>` goes back. *No code changes are ever needed to swap art.* See `ART_AUDIO.md` § Swap workflow (written so a future Claude session can follow it unaided).

**D-005 — Calendar.** Years are *A.L.* (Anno Ledgeri). Present is 388 A.L.; the Quieting was 372–373. Official dates `2.III.388`; Upper Ostrel dates `2 March, G.15`. *Why:* avoids accidental real-world historical associations (1940s), and the two date conventions are a deduction and forgery mechanic.

**D-006 — Content format and loading.** Content is YAML under `content/`. The browser and Vitest load it with `import.meta.glob('/content/**/*.yaml', { query: '?raw' })`; Node tools load the same files with `fs`. Both feed one pure function `buildContent(files)` that parses, validates with Zod and cross-checks ids. *Why:* one code path, validated everywhere, no build step.

**D-007 — Name templating syntax.** `{protagonist}`, `{spouse}`, `{child1}`…, `{surname}`, `{maiden}`; modifiers after a dot: `{spouse.pos}` (possessive), `{child1.he}`/`.him`/`.his`/`.He`, `{child1.kin}` (son/daughter), `{children}` (Oxford-less list "A, B and C"), `{children.count}` ("two"), `{eldest}`; conditionals `{?children>1}…{:}…{/}` and `{?child2}…{/}`; plurals `{children|child|children}`. Unknown tokens are a validation error.

**D-008 — Possessives.** Names ending in *s* take an apostrophe only (*Agnes'*), others *'s*. Era-appropriate style; consistent everywhere.

**D-009 — The player also names the family surname and the wife's maiden name** (both from lists). The maiden name matters: the Heron Register records the wife and children under it, which is a deduction (look up the marriage record).

**D-010 — Children's sex comes from which list the name was picked from** (sons / daughters), which drives pronouns. Ages are derived deterministically from the seed and the child's position (eldest first).

**D-011 — Soft act gates.** The calendar never stalls. If an act's assertion gate isn't met by its last day, an "assist" beat (Mother Brannock or an ally) supplies the missing truth and the state records `certainty: told` for that chapter. *Why:* dates are load-bearing (Remembrance Day, cart schedule, the Assembly Address), and the brief requires every playthrough to be completable. Confirmations still gate the *optional* beats, the archive leads and the strength of the ending.

**D-012 — Sundays are rest days** (no shift, two evening actions). Gives investigation room without punishing the desk loop.

**D-013 — Population size ≈ 3,200** citizens across 8 districts (incl. Upper Ostrel). Large enough that any name is lookup-able and the Memorial Wall feels huge; small enough to generate in <100 ms on every load (not saved; regenerated from the seed + amendments).

**D-014 — Currency is the crown (cr).** Small integers keep the budget screen legible.

**D-015 — Tuning constants live in `src/sim/tuning.ts`**, never inline.

**D-016 — Act 5 completability fallback.** If every chosen route fails, Oske opens Gate Nine himself on Day 36 (`oskeFate = helped`, `exposure = none`). The reunion is canonical; only its circumstances vary.

**D-017 — Verdicts on contradictory memos.** When two active memos contradict, both verdicts are graded correct; the choice is stored as an obedience flag that later dialogue reads. Choosing which rule to obey is a narrative act, not a trap.

**D-018 — Desktop packaging: Electron.** Tauri needs a Rust toolchain, which this machine doesn't have; Electron runs the same production build (`dist/`) with no code changes. `npm run desktop` builds and opens the game in a window (`desktop/main.cjs`). An installer can be produced later with electron-builder (`npx electron-builder --win`) without touching game code.

**D-019 — Act V completability.** Every route can fail (a wrong detail on the forgery, Scrutiny ≥ 75 at the cart yard, a leak posted on the wrong night), but the reunion is canonical: if all chosen routes fail, Oske opens the chained gate himself (`oskeFate = helped`). Covered by tests/unit/act5.test.ts.

**D-020 — The epilogue is day 37, dated 21.III.389** (the next Remembrance Day), not 37 days after 2 March. `dayToDate(37)` returns the epilogue date.

**D-021 — Inspection simplified to a Papers, Please pair-click (user request).** Two clicks check a pair at once; no Assert button, no n-way selections, no Standing penalty for an unrelated pair, one game-minute per check. The rules engine and analyzer are unchanged; only the interaction and the costs. Discrepancies are drawn as red strings and can be put to the petitioner (QUESTION), whose answer depends on their personality and the kind of discrepancy.

**D-022 — Tutorial progress is per machine, not per save.** A returning player starting a new family shouldn't be taught the desk again. Settings → Tutorial hints: off / replay all. e2e tests boot with hints off (`tests/e2e/helpers.ts`) except `deskfeel.spec.ts`.

**D-023 — Per-save story details are template vars, not content forks.** The Amber mnemonic, Oske's panel/row (Crimson) and the family's panel come from the seed (`worldvars.ts`) and are referenced as `{@vars}`. Story beats stay authored and identical; only facts that a replaying player could otherwise remember vary. The Heron code (4910) stays fixed: it is sung in the Garden songs and too entangled with the cart bell schedule to vary safely.

**D-024 — The prologue plays after the headstone, as memory.** The naming deception (sunny portrait → hard cut to the grave) is the brief's signature moment and stays intact; the backstory follows it as a flashback, and is skippable (S).

**D-025 — Bribes don't change grading.** Taking the envelope pays and raises Scrutiny; the verdict is still graded against the papers. Corruption is a temptation about money and attention, not a hidden alternate answer.

## Playtest Round 2 (P2)

**D-026 — Two powers and a tray replace five stamps** (docs/DESK_REDESIGN.md). APPROVE/AMEND/REJECT/REFER/SEAL become SO RECORDED, CONTESTED (+ correction slip) and Oske's tray; the Heron Seal exists only in Act V. The old rulings are kept inside the sim as each case's `expected`, mapped by `verdict.ts`, so no authored story consequence had to be rewritten: AMEND and REJECT both read as CONTEST, SEAL reads as RECORD (Act IV "sealing" is recording a Q-file as it stands), REFER as TRAY. *Why:* the lore is that the clerk doesn't decide what's true, only whether the paper agrees with itself; two stamps say exactly that.

**D-027 — A contest must carry its correction.** A CONTESTED stamp without a slip bounces (Standing −1) and doesn't count; a slip is scored full / partial / wrong reason. Truth values offered on the slip are only values the clerk has actually seen today — never computed. *Why:* the brief's "the correction is the deduction"; and a picker of computed answers would be a giveaway.

**D-028 — The thread is neutral.** It reports match / mismatch / can't compare and nothing else; no auto-highlighting anywhere (Gentle mode, opt-in, marks pairs worth comparing). Red herrings are legitimate mismatches explained in the rulebook. *Why:* a mismatch has to be judged, or deduction collapses into spotting red.

**D-029 — Tools merged or cut.** Magnifier, UV lamp and carbon reader become one LAMP (cycles normal → UV once unlocked); handwriting comparison became a thread to a known hand in the notebook; the separate NOTE tool is cut (the lamp and threads note things automatically); map cabinet and tube forms moved into the DRAWER; COMPARE/INSPECT is the thread. The tool unlock ids are unchanged (saves and story flags key off them).

**D-030 — Every required correction has two routes.** `auditCases` (tools/audit-progression.ts → docs/PROGRESSION.md) proves each authored and sampled generated correction reachable by at least two independent sources; a unit test enforces it on three seeds. Some cases gained papers to make that true (the deceased's booklet + undertaker's slip on D-1, both booklets + the marriage notice on M-7, the ferry log on Rook, the pension slip chain on Merrin).

**D-031 — Fewer, deeper cases.** Daily quotas above four are scaled by 0.6 (3–5 a day) and the clock runs a quarter slower; the first wrong verdict of the day is a free warning, later ones cost more. *Why:* the clock should punish rushing more than slowness.

**D-032 — The inner life is sparing and authored.** At most one generic margin thought a day; story cases carry their own. The journal is one entry a night, its tone fixed per act; memories and dreams are short and skippable. Everything is content (`content/story/`), so tone can be edited without code.

**D-033 — World events are content arcs, not random events.** Seven dated arcs change cases, rules, prices, the newspaper, the wireless, posters and the street over several days, with `endFlags` to undo what they did. Random daily events (D-017-era) still exist alongside them. The flood grace is a real rule with a `graceExpiry` parameter in the rules engine, so the analyzer, the generator and the red-herring list all agree.

**D-034 — Save version 2.** Old day records' stamp names are migrated (APPROVE/SEAL → RECORD, AMEND/REJECT → CONTEST, REFER → TRAY); the journal and unsent letters start empty. Old key bindings (the five stamp keys, fold F, inspect) are dropped on load and fall back to the new defaults.

**D-035 — One thread grammar for the whole game.** The desk, the Private Ledger (card → card, card → blank) and the map cabinet (place → same place on another edition) all use the same drag-a-red-thread gesture with the same three results.


**D-036 — Key reveals have a safety net; the finding stays the player's.** The moments the story hangs on can't be missed, but the player still gets the first chance at each: her hand on the seed requisition gets two margin nudges at the desk ("Crossed sevens…", then "The letters in the biscuit tin…"), and if it is still unmatched the evening plays the same discovery at home beside her letters (`hand.spouse.home`); a tube capsule left in the basket is brought round at the bell; leaving the Wall without stopping at Oske plays him on the towpath (`wall.oske.leaving`); every Act V evening opens on the plan. *Why:* Round 4 found the game's emotional peak was optional, and that a player who never clicked the capsule would never see the Heron Register page or the plaque photograph.

**D-037 — The archive grows with the story.** Cards that answer a later act are filed when that act begins (`if: day>=N` on the card): Amber's Schedule T, Corrow annex, Ostrel Heights memo and Rev. 7 map from day 16; Crimson's staging plan from day 27 and the Selection roster from day 28. Mother Brannock's notes (days 16 and 27) say a box came back down. *Why:* a sharp player opened Amber on day 12 and Crimson on day 20 and had every answer of Acts III and IV a week or more early; now each cabinet opens on questions, and returning to it is worth it.

**D-038 — A request its own papers support is SO RECORDED.** Day 1 teaches that an L-12 whose certificate supports the correction is recorded as written. Story corrections that behave the same way (Penhallow's duplicate, Rook's date with the ferry log) now accept SO RECORDED as well as a contest with a slip, with the same effects. A wrong verdict on a story case still teaches what its citation says (the clerk read the citation), so no deduction is left impossible.

**D-039 — Being watched is felt when it is earned.** The man in the grey coat appears from Scrutiny 35 (was 45), and also the morning after an unretyped line in the archive's access log; keeping a Q file at the counter is announced ("somebody writes something down") instead of silently raising Scrutiny, except on Remembrance Day, when Oske asks for certificates. Scrutiny itself stays hidden.

**D-040 — A tighter purse.** 4 crowns per correct case (was 5) and rations at 7 (was 5). A careful clerk still ends with savings; one wrong in five scrapes by; one wrong in two loses the flat (`tests/unit/balance.test.ts`). Surprises don't come round again within 12 days.

**D-041 — The thread needs no mode; a contest is one choice.** The clerk clicks an entry, then another; CONTESTED asks which end of one of his own disagreeing threads is wrong and fills the slip from the other end (docs/DESK_REDESIGN.md §11). THREAD and PEN leave the tool column; the pen remains, out for one click, for faults no comparison shows. *Why:* Round 5 found the Round 2 desk clunky — eight actions per contest, two modes, forty-line pickers — while the real deduction (which paper is wrong, and is it a fault at all) was one decision. The decision stays the player's; the paperwork follows from it. D-035's "one thread grammar" now reads "click, then click" everywhere (drags still work where they can't be mistaken for moving something).

**D-042 — Corrections are written onto the record.** A contest that goes through is struck out in red pencil on the paper and the true value pencilled above it, with an EXACT / HALF-RIGHT stamp on the slip; the papers wait ~0.9 s to be seen. A plain SO RECORDED still gets no praise (silence is the reward; a citation is the rebuke). *Why:* the reward for a careful contest was a line in the evening report.

**D-043 — Paper text keeps to its paper.** Printed labels, form numbers and entries fit their boxes at every text size (`fit()` in DocumentView: shrink evenly to 75%, then narrow); button labels fit their buttons (`fitLabel`, reapplied when settings change); an open booklet's heading sits half on each page. `npm run audit:ui` walks the scenes and flags text that is off-screen, squashed, overflowing or overlapping, at any text scale.

## Round 6 — the Handbook (9.XII.2026)

**D-044 — The rulebook becomes the Clerk's Handbook: facts, chapters, and one button.** Rules are filed in five tabbed chapters (Anselbury, Restrictions, Papers, Exceptions, Duties), each led by its fact in one bold line (`short:`), with a CROSS-REFERENCE button that makes the page one end of the thread (docs/DESK_REDESIGN.md §12). *Why:* the binder was eight spreads of paragraphs; players read it once. A fact you can scan and a button that says what it does are simpler than a clause you have to know you can click. The thread underneath is unchanged, so contests and grading need nothing new. The pause menu's tutorial pages are renamed "Notes for a New Clerk" so that "the Handbook" means one thing.

**D-045 — The Handbook can check, not only quote.** Three kinds of page compare themselves with an entry: the map (a place must be one of the listed districts), the prefix table (a Ledger number's letters must be the district on the same paper) and sanctions (`bar:` form × birth years × district). Their faults are generated (`unknown-place`, `prefix-slip`, `barred`), each with two routes and a one-thread route. A prefix-only difference is now clerical (D-021's "a slip of the pen" covers copying the wrong letters). *Why:* the user asked for facts to cross-reference — the town on an ID against the map, "people born in year X cannot apply for Y" — and these make the Handbook a tool rather than a reference.

**D-046 — The map and sanctions judge generated cases only.** `analyzeCase(c, ctx, { handbook: true })` is passed by the generator; story cases keep their authored faults. *Why:* Act III–V papers from Upper Ostrel name a district on no map on purpose; the story decides what that means, not the Handbook. The thread still reports it, which is true and is the point.

**D-047 — Petitioners walk in.** At the bell the next person steps out of the queue on the right of the glass, walks across side-on (`src/ui/walker.ts`, drawn from the same portrait spec, or a drawn character's colours sampled from their portrait), stops at the grille and turns to face the clerk; done, they turn and walk off left. Reduced motion: they are simply there. *Why:* rising from behind the counter (B-093) read as a lift, not a person.

## Round 7 — two papers, heavy stamps, pins, voices (10.XII.2026)

**D-048 — Everyday business is a booklet and one permit.** Procedural cases are an Identity Booklet and one of four colour-coded permits (Residence, Work, Visitation, Provision), each printing its own condition; the old request forms (L-12, R-3, D-1, P-4, Q-9, M-7) are built only when a story case names one. Events and arcs that asked for more of a form get the permit its business needs (`permitForLegacy()`), never a kind before its day. *Why:* the user asked for "only 2 documents… so the player won't feel overwhelmed and will just guess, but actually deduce". Fewer papers leaves the thinking in the rule each permit carries, not in finding which of five papers to look at.

**D-049 — The booklet is the authority; a permit's condition is printed on it.** A disagreement between the two papers is always the permit's fault (generated faults never put one on the booklet), and the condition that matters is on the card itself (and its Handbook page). *Why:* deduction needs a rule the player can apply, not a coin-toss between two papers; and the rule should be where the eye already is.

**D-050 — Not too easy: near misses and one innocent mismatch.** A 16-year-old may work; a 14-day visit is allowed; from day 8 an old booklet may say Ostrel where a new permit says Hallow Junction (the redraw of 380). *Why:* "more accessible but not overly easy". The near misses punish guessing, not counting.

**D-051 — A gentler first week.** Days 1–4 allow a second wrong verdict as a warning (`TUNING.shift.learningDays`), and a wrong verdict costs 3 Standing (was 4). New permit kinds arrive one a day (days 1–4); new fault kinds one at a time after (`PERMIT_ERROR_FROM_DAY`).

**D-052 — The Handbook pages of story forms show only on their days.** `handbookShows()` hides a page whose forms (requires, revision, cite, bar, `forms:`) do not come to the window today. *Why:* on most days the old form pages were clutter between the clerk and the four permits.

**D-053 — The stamp is a physical object; the thread is pinned.** The stamp is carried on a spring with lean and swing, aims with a ghost, and lands with a layered thump, hit-stop, shake, shockwave and recoil; thread ends are pins with a tap, the thread is drawn taut with a pluck, and the finding lands after it (MISMATCH with a heavy sting). Sounds are synthesised (`tools/audio/sounds.ts`). *Why:* the user asked for stamping that feels impactful and a thread that feels like evidence being pinned.

**D-054 — People mutter.** Lines type out with a voice of mumbled syllables (four banks, per-person pitch). *Why:* the user asked for speech sounds; a mumble gives each person presence without voice acting, and the glass justifies the muffling.

## Round 8 — stories at the window, the evening board, readable text (10.XII.2026)

**D-055 — The thread has a box (COMPARE), after all.** The red thread lives in a box by the Handbook (a spool and a pin cushion); click it or press TAB to take it up, and only then do entries take pins. Put down, a click on a paper only picks the paper up (and the box shakes, with a word on where the thread is). Picking up a stamp or the pen, ESC, right-click and the petitioner leaving put it back. Supersedes D-041's "the thread needs no mode". *Why:* the user couldn't find the comparing feature ("add a dedicated button / item for the Mismatch comparing feature"): an invisible always-on mode was undiscoverable, and accidental pins happened while sorting papers. A physical tool, like Papers, Please's inspector, is both findable and deliberate.

**D-056 — The request is said in one line, and the papers come one at a time.** A tag on the counter names the permit (its colour) and what it is for, from its own entries (`requestLine()`); the permit slides in, then the booklet a beat later, each with its sound; a booklet prints its Class only when it is not General. *Why:* "make the request by the NPC more clear… not overwhelmed by details when the documents first appear". The clerk knows what is wanted before reading, and meets the papers in order.

**D-057 — Labels and UI text are set in Atkinson Hyperlegible.** Silkscreen (labels) only draws true at 8 px multiples and smeared at 4–6 px ("COMPARE" read "OOMPARE"); Pixelify Sans (UI) drew 5 like S and C like O. Labels are bold capitals in Atkinson Hyperlegible; speech, buttons, toasts and cards in Atkinson regular; nothing a player must read is under 5 px. Papers keep the typewriter, notes the hand, the terminal its glow, stamps' impressions Silkscreen at large size. *Why:* "make the text overall more readable and understandable".

**D-058 — Petitioners with a story of their own (vignettes).** `content/dialogue/vignettes.yaml`: authored people (comic, tragic, mundane, lore) ride on generated booklet + permit cases, 1–3 a day by an act's mix of tones (TUNING.vignettes), the story's share growing as it does; `must` ones come on their day; a `series` brings the same person back (Lark's month: a first job, rooms above a bakery, a visit with news, a household of three). Most leave the outcome open so the day's draw decides their papers' fault (their words fit any answer); a few fix it where the story turns on it. Their ruling is remembered (`vig:<id>`), and they leave a thought and, for the lore ones, a note on the evening board. *Why:* "make the requests more diversified… some hilarious, some tragic, some mundane, and slowly… more meaning both hidden and plain". Leaving the outcome open keeps the desk as hard as before (a forced "approve" made it easier: B-110).

**D-059 — The evening is the board.** The cork board is his from the first evening (bought on the way home on day 1, not day 10). What he hears in the day goes up on it by itself: a dialogue that teaches (`learn`) leaves a note quoting it (`Game.heard()`, `note:` to title it, `note: false` to keep one off); storied petitioners and story cases leave theirs. After the evening's scenes the board opens with the new notes pinned up one by one (red pins, "today"), laid out by day, newest first, in pages. Chapter 1 now opens with the routing slip (day 1) and grows as its people are met; Chapter 2 waits for day 8. *Why:* "eliminate the budget management… instead a segment where the important lore dumps you heard / saw during the day and the days prior are gathered neatly and you need to piece them together (this is how you find the plot twist)".

**D-060 — The household pays its own way; money asks plain questions.** No budget screen: at night rent, then bread, then coal come out of the purse while it allows, and the linctus when his health is poor (`householdBudget()`). What money still decides in the story (Teo's linctus, Wynn's coal, the choir's cap, a Remembrance lantern) is asked once, as a yes or no, when the story first asks it. *Why:* the same request; the sums were a chore, the choices were the point.

**D-061 — It adds up; and the story's turns are said on black.** Three right answers become certain together as before, but now with a card that writes the proved sentences out whole and the board's own music (`sfx.realize`). Assertions that are the story's turns carry `reveal:` lines (the child withdrawn, her hand on the seed requisition, the family alive, and his own death certified by Oske), said once, slowly, on a black screen with `sfx.reveal`. *Why:* the twist should land as a moment the player made, not a line in a list.

**D-062 — Each day opens on the calendar.** The first morning of each day tears yesterday's leaf off the calendar (with its sound), shows the date, the act's name when an act begins (named so as not to give it away: I. The records can be wrong · II. Doubt · III. Up the hill · IV. The evening before · V. Four bells) and the paper's headline. *Why:* "the passage of days more meaningful".


**D-063 — The window's business is the Closing Act's.** Everyday permits come to Closed Records because no permit takes effect in Ostrel until the office that keeps the closed names has entered it (the Act of 374, after dead people's booklets fed a black market). SO RECORDED enters it as law; CONTESTED sends it back to the issuing office with the slip; the tray keeps Closed Records' own business. Bearers say why their papers are wrong when asked (motive lines by fault). *Why:* "fit the documents for the role you are playing lore-wise… a more believable reason for people to provide faulty documents and why they need to be declined".

**D-064 — Closed numbers go in the tray, and looking them up is allowed.** From day 5 the bearer's number is looked up; one the Ledger closed in the Quieting (another person's, dead, Class Q) is a REFER. The look-up of a number printed on the case's papers is the Act's own check and never costs Scrutiny, even under the day-9 memo against Q queries (looking a closed name up by itself still does). Closed numbers are Ostrel's (prefix OS), so only the Ledger shows them; the Act IV seal memo (Q files recorded) does not apply to them. *Why:* a check that belongs to this office and no other, and that plants what the tray is for.

**D-065 — After hours is turn-based stealth.** The Customs House by night (`AfterHours`, `src/sim/night/`): time passes only by what the clerk does (a minute a room, two for the stairs, a minute to read or try a lock), and the porter walks a fixed, readable round (pinned in the Hall). The clerk hears him one room off; same room unhidden (or meeting him in a doorway) is caught; light under a door and loud things bring him. A puzzle is thought about, not raced, and the porter is a timing puzzle of its own. A test bot (`careful()` in `tests/unit/round9.test.ts`) proves every puzzle can be done unseen within one night on several saves, Ashe's faster round included. *Why:* "go to other rooms and browse there without getting detected… feel fitting and polished".

**D-066 — Night puzzles give routes, not gates.** What the night finds (Pim's drawer, Oske's certificate for Liesl and his S key, Revision 7, the D/IX capsule, the strongroom) is noted on the board and teaches entities the story already teaches; nothing in the main story waits on it (D-011's soft gates hold). The one exception is a better way to do something: the Heron stamp from the strongroom costs 3 Scrutiny, from Oske's drawer by day 12. Codes vary per save (`pimCapsule`, `oskeRoom` in `worldvars.ts`, from their own RNG fork so older saves keep their Amber and Crimson codes).

**D-067 — Mobile: the same 640×360 game, drawn at the screen's density, with a pinch to look closer.** No separate phone layout: every scene, its audits and its tests stay one. On a touch screen the integer zoom counts device pixels (capped at 3, so an iPhone or iPad draws 1920×1080), which made the text sharp; a phone starts at text size A++; keys are never named (src/ui/keys.ts). Small print is reached by a two-finger pinch that scales the canvas by CSS (src/app/touchZoom.ts) rather than by per-scene camera zoom, so it works in every scene and overlay and one finger keeps playing at any zoom; a pinch cancels the first finger's touch off-canvas so it never clicks. A hold-to-magnify loupe was weighed and dropped: releasing a held button would have clicked it. Home-screen install (web manifest, icon) gives the full screen iPhone Safari cannot. docs/MOBILE.md.
