# SYSTEMS

> How the simulation works. Code lives in `src/sim/` (pure TypeScript, no Phaser).
> Numbers here are the defaults; tuning constants live in `src/sim/tuning.ts`.

## 1. Game state and day flow

`GameState` (serialized in saves) holds: family config, seed, current day/phase, meters, flags, knowledge, notebook/pinboard, assertion fills, feed state, archive state, relationships, collections, ledger amendments, day history. The **population** is *not* saved; it is regenerated from the seed and then the saved amendments are re-applied.

```
Title → FamilyPortrait → Cemetery → [Day loop] → Act 5 resolution → Reunion → Epilogue → Credits
Day loop: Morning (Home → Commute/Kiosk) → Shift (Desk) → Evening (Hub) → Sleep → autosave
Sunday:   Morning → Evening (two evening actions) → Sleep
```

The `StoryDirector` turns the day's authored script (`content/acts/actN.yaml`) plus procedural generation into a `DayPlan`: newspaper, mail, weather, events, rule changes, tool unlocks, case queue, timed phone calls, feed injections, evening beats.

## 2. Meters

| Meter | Range | Start | Visible? | Notes |
|---|---|---|---|---|
| Standing | 0–100 | 50 | yes (performance slip) | Pay bonus at ≥70; Oske's trust. |
| Scrutiny | 0–100 | 0 | **no** (diegetic only) | Decays 3/day. |
| Money | crowns | 30 | yes | |
| Fatigue | 0–100 | 10 | partly (mirror, blur) | Sleep −45 (−25 if the flat is cold). |
| Health | 0–100 | 80 | partly (cough) | |

**Scrutiny signals:** ≥25 Oske's tone cools (dialogue variants); ≥35 the man in the grey coat appears on the commute (and the morning after an unretyped line in the archive access log); ≥65 desk search event (lose a pocketed item or a tool for a day); ≥85 formal warning; **100 → reassignment (game over, retry from the morning checkpoint)**.

**Scrutiny sources:** restricted terminal query +3; Q-class query after Day 9 +4; using a clearance you don't hold +8 (−5 if the access log is falsified); disobeying a REFER rule +4; pinning a censored post +1; pocketing a desk document +2; bribe accepted +5; Act 5 preparation actions +3…+10.

**Standing:** correct verdict +2, cited finding +1 (max +2 per case), wrong verdict −3 (after 2 free warnings/day), quota missed −5, quota exceeded +1 per extra case.

**Fatigue:** each evening investigation action +15…+25. Fatigue ≥60 blurs documents (shader + slight drift) and the clock runs 10% faster; ≥90 collapse risk (lose health 15).

**Health:** cold flat (no coal) −10/day, poor rations −5/day, fatigue ≥80 −5/day, medicine +15. Health 0 → collapse (game over, retry).

## 3. Economy

Daily costs (charged at sleep): **rent 10**, **coal 5** (optional: skip = cold), **rations 7** (optional: skip = hungry), **medicine 8** (optional). Weekly: none extra. Income: **4 cr per correct case**, +3 bonus at Standing ≥ 70, docked 2 per wrong verdict beyond two warnings. Side spending: Teo's linctus (5), choir donation (3), Act 5 costs: Heron stamp from Fisk (40), cart bribe (20). Debt: money may go to −20; three consecutive days in debt → eviction (game over, retry).

## 4. Cases

A **Case** = a request + a set of documents + a petitioner (optional) + an expected verdict computed by the rules engine.

### Request forms
| Form | Name | Typical documents |
|---|---|---|
| L-12 | Correction of Record | ID booklet, birth certificate, Ledger extract (via terminal) |
| R-3 | Change of Residence | ID booklet, district permit, landlord letter |
| D-1 | Registration of Death | physician's certificate, deceased's ID, informant's ID |
| M-7 | Registration of Marriage | both IDs, banns certificate |
| P-4 | Provision Card Reinstatement | ID, Provision Card |
| Q-9 | Remembrance Inquiry (Closed Records) | inquirer ID, Remembrance file (Q-class) |
| H-2 | (Act 5) Heron reclassification | — |
| RR-1 | (Epilogue) Reunion match | Ostrel record + Heron Register entry |

### Documents and fields
A document has a type, a title, a form revision, paper/ink/typeface metadata, optional signature, optional seal, optional hidden layers (UV, erasure, carbon), and a list of **fields**. Each field has:
- `attr`: the semantic attribute (`name`, `ledgerNo`, `dob`, `district`, `address`, `dateOfDeath`, `expiry`, `revision`, `seal`, `signature`, `issuer`, `occupation`, `feverIndex`, `relation`…)
- `subject`: whose attribute it is (`subject`, `informant`, `physician`, `spouse`, `child`, `doc`)
- `value` (canonical) and `display` (as printed, possibly with an error)

### Discrepancies — and what the clerk can do about them
Generated and authored faults share one model (`Issue` in `src/sim/cases/types.ts`): `{kind, severity, refs, wrong, truth, truthAttr, sources}` — *which entry is wrong*, *what it should say* (`null` when no value fixes it, e.g. a stranger's photograph), and *every place that proves it*. Since Playtest Round 2 the clerk has **two powers and a tray** (docs/DESK_REDESIGN.md):

| Kind | Example | Action |
|---|---|---|
| `transposition`, `misspelling` | ID 4471-0923 vs 4471-0932 · Haloran vs Halloran | **CONTESTED** + correction slip |
| `wrong-revision`, `expired`, `identity`, `missing-seal`, `forged-seal`, `photo`, `backdated` | Rev. 4 after Rev. 5 · expired booklet · someone else's face · one-ring seal | **CONTESTED** + slip (the slip names the entry and the proof; for a fault with no right value, *"—"*) |
| `ledger-dead`, `q-class`, anything the rules reserve | the subject is recorded dead · touches a Remembrance file | **Oske's tray** |
| none | the paper agrees with itself | **SO RECORDED** |

Internally the old rulings survive as the case's `expected` list (APPROVE/AMEND/REJECT/REFER/SEAL), mapped by `src/sim/cases/verdict.ts` (`acceptedActions`, `legacyRuling`), so authored story consequences (`onStamp`) still key off them. When rules contradict, `expected` lists every acceptable ruling; obeying either memo is correct and sets a different flag.

**Red herrings** (`Case.herrings`): a married woman's maiden name on her birth certificate, a Fennick year-only birth, Sallow Street / the Towpath counted to Hallow Junction before 380, an old P-4 revision, a ration-era quarter-day on a Remembrance file, a Saltmere booklet inside the flood grace. Each is explained in the rulebook from the day it can appear; the thread reports them as plain mismatches. Contesting one is a false contest.

### The thread (inspection) and the pen (correction)
**THREAD (Tab):** drag from one entry to another — fields on any paper, a Ledger extract, the calendar, a rulebook clause, the face at the window, a known hand in the notebook — and it reports `match`, `mismatch` or `can't compare` (`src/sim/cases/thread.ts`, wrapping `crossReference`). No highlighting, no verdict: the clerk decides what a mismatch means. Threads stay until cleared, one per pair, a game-minute each; a mismatch can be put to the petitioner (**QUESTION**, Q). *Gentle* deduction (Settings) faintly marks pairs worth comparing.
**PEN (P):** circle the wrong entry; a pink correction slip opens with ENTRY / TRUE VALUE / PROOF. TRUE VALUE offers values actually seen today (on the papers, extracts, calendar, rule revisions) — never computed answers; PROOF offers threads, papers, the calendar, the face, notebook notes and rules. Scoring (`scoreSlip`): **full** (right entry, right value, a source that proves it), **partial** (right entry, weak or missing proof — Oske's note says what was missing), **wrong reason**, or none.

### Petitioners
Procedural petitioners roll a **personality** (`content/dialogue/personalities.yaml`: nervous, chatty, curt, elderly, weary, indignant, hopeful). It colours the greeting, the answer to QUESTION (by discrepancy kind; a red herring gets an honest, slightly puzzled answer), the reaction to the verdict, and the odds of a **tip** (1–3 cr) or a **bribe** (5–14 cr in an envelope on the counter, only on bad papers; taking it: money + Scrutiny +5; the verdict is graded as usual). A clean run of five correct verdicts pays +2 cr. Recurring petitioners (Marrow, Rook, Coyle, Merrin, the Harrowgates) come back with arcs.

### Stamps and papers
Two stamps on the rack — **SO RECORDED** (black, 1) and **CONTESTED** (red, 2) — and, in Act V only, the **Heron Seal** (verdigris, 3). Press and hold to raise the stamp (its shadow grows), release to slam: the imprint lands exactly at the cursor and is drawn into the paper's own texture, so it rotates and folds with the paper and is clipped to it; 70 ms hit-stop, the paper dips, nearby papers and the bell jostle, the camera dips 2 px, the ink spreads for 200 ms; every impression varies in rotation, ink and pressure. Gamepad rumble; all motion respects *reduced motion*. A CONTESTED stamp without a slip bounces back (Standing −1, tiered hints). **Oske's tray** takes anything the clerk won't rule on: always safe, costs six minutes, and an unneeded referral costs a little Standing.
Papers are grabbed exactly where they are drawn (rotated or folded; tested for every type), the topmost wins, they move from the grab point and rise on pickup. They fold only by the **dog-ear corner** (hover lifts it; click, C on a focused paper, or gamepad Y); folded slips keep a corner to unfold. TIDY (G) folds everything but the request.

### Verdict grading
An action is correct if it is in `acceptedActions(case)`; a correct CONTEST is scored by its slip. Pay: 4 cr per correct case (+1 for a full correction, 2 for a contest with the wrong reason, 0 for an unneeded tray). The first wrong verdict of the day is a free warning; later ones cost Standing −4 and dock pay. A false contest on a sensitive (Q) file adds Scrutiny +3.

### Petitioners
Procedural petitioners roll a **personality** (`content/dialogue/personalities.yaml`: nervous, chatty, curt, elderly, weary, indignant, hopeful). It colours the greeting, the answer to QUESTION (by discrepancy kind — clerical answers sound like "can you fix it", identity answers sound shifty), the reaction to the verdict, and the odds of a **tip** (1–3 cr after a correct APPROVE/AMEND) or a **bribe** (5–14 cr in an envelope on the counter, only on bad papers; taking it: money + Scrutiny +5; the verdict is graded as usual). A clean run of five correct verdicts pays +2 cr.

### Stamps and papers
Stamps lift from the rack, follow the hand with a little lag, and come down with a squash, a thump, ink spatter and a paper jolt; every impression has its own ink load and gaps. Papers fold to a small slip (dog-ear, right-click or F) and TIDY (G) folds everything except the request and stacks it. Each paper carries random cosmetic wear.

### Verdict grading
A stamp is correct if it is in `expected`. A correct non-APPROVE stamp with a supporting Finding cited earns the citation bonus. Each wrong stamp after the first two of the day docks pay; Oske notices patterns.

### Procedural generation
`CaseGenerator` picks a request form by day weights, picks a subject from the population (consistent with the Ledger), builds documents from the subject's true record, then **injects 0–2 discrepancies** chosen by a weighted table that grows with the act (digit swaps early; backdating, wrong revisions, ledger-dead later). The expected verdict is computed by the same rules engine the player is graded with, so procedural cases are always solvable.

## 5. Rules and memos

`content/rules/rules.yaml` defines clauses with `activeFrom`, `activeUntil`, `text`, `constraint` (machine-readable), and `effect` (verdict override, required documents, referral categories). Memos are dated amendments that add/replace clauses. The binder shows every clause active today, newest first, with amendment stamps. Some memos are authored to steer attention away (e.g. *"Clerks will not query Q-class records for any reason"*). Choosing which to obey is tracked as `obedience` flags.

## 6. Ledger terminal

Queries by name / ledger number / district / date range. Results are printed as **Ledger Extract slips** that drop onto the desk (and become cross-ref documents). Fields above the player's clearance print as ███. Every query is appended to the **query log** with flags (`restricted`, `qclass`); Oske reads the log (Scrutiny). Power cuts disable the terminal.

## 7. The Murmur

- **Posts:** `{id, handle, district, day, time, text, tags, authored?, clue?, deleteRule?}`.
- **Procedural chatter** from population handles via template grammars per district (rations, weather, football, Remembrance, complaints) — about 25 posts/day.
- **Authored posts** appear on set days (clues, rumors, Pim's post, anniversary posts).
- **Search:** handle, tag, district, date, keyword. **Profiles:** a handle's post history.
- **Censorship:** posts with `deleteRule` vanish on a condition (`afterDays`, `afterPlayerViewsAuthor`, `afterPinned`, `onEvent`). Deleted posts leave **tombstones** (*"Removed for public calm — S.Q."*). A tombstone can be **recovered** by finding a carbon / quote / the author's other copy (archive or petitioner) → strong evidence.
- **Reactions:** feed templates react to world flags (power cuts, strikes, Remembrance, the player's corrections becoming public).

## 8. Archives & clearances

Sections: **Grey** (open), **Amber** (1411), **Crimson** (0732), **Heron** (4910). Codes are deduced from in-world clues (see STORY_BIBLE). The archive is visited in the evening (costs Fatigue +20). Card catalogue → drawer → card → fiche. **Microfiche reader:** zoom/pan over a rendered fiche; fiche can be noted into the notebook. **Access log:** every drawer opened with a code you don't officially hold adds a log line and Scrutiny; from Act 4 the player can falsify the log (Brannock's "log hand").
**Pneumatic tube (desk):** request catalogue numbers; arrival 2–6 hours later in the same shift or the next morning.

## 9. Deduction: the Private Ledger

- **Knowledge graph:** entities (people, names, districts, places, offices, dates, causes, criteria, events) become *known* when the player reads them on a document, post, fiche, letter, song or memory. Only known entities appear as options in assertion blanks.
- **Notebook:** documents/posts/fiche/findings noted during the day (the lamp and threads note things automatically); pinned on the board in the evening.
- **The same thread:** THREAD (Tab) — drag from card to card; the board says what the two share (`MATCH — both speak of …`) or that it can't compare them. Threads are saved.
- **Assertions:** fill-in-the-blank sentences grouped into **chapters**; each slot has a type (`person`, `name`, `district`, `place`, `cause`, `office`, `date`, `criterion`, `event`). Fill a blank by **threading a note to it** (the note is the source, as on a correction slip; if it names several things of that type, pick one), or from the dropdown. When three filled, unconfirmed assertions are correct, they confirm **in batches of three** (Obra Dinn rule). Incorrect fills are never identified.
- Confirmations set flags that unlock story beats, archive leads, allies and ending strength.
- **The map cabinet** (desk drawer) uses the thread too: two editions side by side, thread a place on one to the same place on the other (it replaced the old overlay).

## 10. Events and the living world

**World events** (`content/story/world_events.yaml`, `arcs`) run for days at a time: the bread ration cut (3–8), the Kessmoor coal strike (10–15, coal 8 cr), Remembrance approaching (14–21), a fever scare in Varrow (16–19), the census drive (21–27), the Saltmere port flood (24–28; rule `flood.grace` lets Saltmere booklets run 30 days past expiry until day 30 — a new red herring), the district council election (29–35). Each can add cases of its own (`extraCases`), set and later unset flags (`flags`/`endFlags`), and runs through the newspaper (as a second story under the day's headline), the morning wireless, the poster wall and the street. The street (`streetLines`) also carries children's rhymes, overheard talk in district voices, the heron chalked on the arch from day 16, and the lives of the neighbours on Cinder Lane; colleagues' news is pencilled at the window at the start of a shift. The seven o'clock broadcast (`broadcasts`) is on the wireless in the evening.


Random daily events (42% of weekdays outside Act I's quiet days) are drawn from `content/events/*.yaml` with weights and conditions. Shift modifiers: terminal down, Standing/Scrutiny multipliers, extra deaths, fewer petitioners, late start, `quotaDelta`, `extraForm` × `extraCount`. Examples: power cut (terminal down), inspection day (Standing ×2, Scrutiny ×2), fever scare (mask poster, extra D-1 cases), strike (fewer petitioners), ration change (prices), weather (rain/fog/snow visuals), district news (newspaper + feed). Authored events (Remembrance Day, the Assembly Address) are scheduled.

## 11. Population

`generatePopulation(seed)` → ~3,200 citizens in ~1,100 households across the seven listed districts plus Upper Ostrel. Each citizen: ledger number (`OS 4471-0923`), names, sex, DOB, address with postal code, occupation, household, spouse/parents/children links, fever index, **Ledger status** (alive/dead + date/cause) and **true status** (alive, dead, or *selected* = alive in Upper Ostrel). Ostrel households with F0 children under twelve in 372 have their children and mother (or one guardian) **selected**; the Ostrel Ledger records them dead in one of the staged events; the Heron Register records the rest of the family dead. Authored characters and the player-named family are injected with fixed ids. Murmur handles derive from names (`@coyle.fen`, `@lanternrow_mum`).

## 12. Saves

`SaveFile = {version, slot, savedAt, label, state}`. Version migrations live in `src/sim/save/migrations.ts`. Slots: 3 manual + autosave. Autosave at every day boundary (the "morning checkpoint" used for game-over retry). Storage adapter: `localStorage` in the browser, in-memory in tests.

## 13. Endings

Resolved by `resolveEnding(state)` from: routes succeeded, `exposure`, `oskeFate`, `allies`, `familiesReunited`, `certainty`. See STORY_BIBLE "Ending variables".

## 14. Small randomness

- **Per-save world details** (`src/sim/world/worldvars.ts`): the Amber mnemonic on Pim's blotter (four variants pointing at three dates), the panel and row where Oske grieves (the Crimson code), the panel carrying the family's names. Content reads them as `{@vars}`; `Archive.tryCode` resolves `{@amberCode}` / `{@crimsonCode}`.
- **Front pages and post**: fallback front pages with stories, filler paragraphs, and ordinary post (`pool: true` letters) on 35% of days without scripted mail.
- **Surprises** (`src/sim/world/surprises.ts`, `content/world/surprises.yaml`): at most one per place (morning, commute, evening) per day — 25% / 30% / 35% — some with choices. Idempotent per day.

## 15. Tutorials

Coach marks (`src/ui/Coach.ts`) run lessons from `content/tutorials/tutorials.yaml` the first time a topic comes up: a spotlight on a named anchor, and either "Next" or a wait for the player to do the thing (UI events such as `bell`, `inspect-on`, `inspect-done`, `stamped`). Lessons are remembered in settings (per machine); Settings → Tutorial hints turns them off or replays them. Every lesson is also a page in the Clerk's Handbook (pause menu).

## 16. Inner life

`src/sim/story/innerLife.ts` + `src/ui/innerLife.ts`; content in `content/story/`.
- **Thoughts in the margin** (`thoughts.yaml`): set off by something on the papers — a subject the age a child would be now, a birthday the same as a child's, a date from that winter, her maiden name, Cinder Lane, Lantern Row, a widow's hand, a Q-file child, the heron, oranges — or written for a story case. At most one generic thought a day, each once. Shown pencilled on a scrap in the corner of the window; hover or click to linger and the rest of the thought comes.
- **The journal** (`journal.yaml`): one first-person entry a night, the tone moving with the act (numb, doubt, hope, dread, resolve), plus a recap line the first night something is known (`journalNotes`). On the table in the evening; earlier pages can be turned back.
- **Memories** (`memories.yaml`): an object sets one off (rain on the window, the heron, oranges at the market, the lullaby, the lamp, the quince seeds); the room goes warm for a short vignette that teaches a motif.
- **Dreams** (`dreams.yaml`): after the night's accounts, on set nights, growing stranger (the orchard behind a wall, the headstone with his own name).
- **Unsent letters** (`letters.yaml`): any evening, composed from what he can honestly say so far; into the biscuit tin. In Act V one can go up the hill with Fisk (or Pim), and the reunion quotes its first line (`{@letterLine}`).
