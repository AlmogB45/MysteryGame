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

**Scrutiny signals:** ≥25 Oske's tone cools (dialogue variants); ≥45 the man in the grey coat appears on the commute; ≥65 desk search event (lose a pocketed item or a tool for a day); ≥85 formal warning; **100 → reassignment (game over, retry from the morning checkpoint)**.

**Scrutiny sources:** restricted terminal query +3; Q-class query after Day 9 +4; using a clearance you don't hold +8 (−5 if the access log is falsified); disobeying a REFER rule +4; pinning a censored post +1; pocketing a desk document +2; bribe accepted +5; Act 5 preparation actions +3…+10.

**Standing:** correct verdict +2, cited finding +1 (max +2 per case), wrong verdict −3 (after 2 free warnings/day), quota missed −5, quota exceeded +1 per extra case.

**Fatigue:** each evening investigation action +15…+25. Fatigue ≥60 blurs documents (shader + slight drift) and the clock runs 10% faster; ≥90 collapse risk (lose health 15).

**Health:** cold flat (no coal) −10/day, poor rations −5/day, fatigue ≥80 −5/day, medicine +15. Health 0 → collapse (game over, retry).

## 3. Economy

Daily costs (charged at sleep): **rent 10**, **coal 5** (optional: skip = cold), **rations 5** (optional: skip = hungry), **medicine 8** (optional). Weekly: none extra. Income: **4 cr per correct case**, +3 bonus at Standing ≥ 70, docked 2 per wrong verdict beyond two warnings. Side spending: Teo's linctus (5), choir donation (3), Act 5 costs: Heron stamp from Fisk (40), cart bribe (20). Debt: money may go to −20; three consecutive days in debt → eviction (game over, retry).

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

### Discrepancies
Generated errors and authored errors share one model: `{kind, docId, fieldKey, truth, shown, severity}`.

| Kind | Example | Severity → verdict |
|---|---|---|
| `transposition` | ID 4471-0923 vs 4471-0932 | clerical → **AMEND** |
| `misspelling` | Haloran vs Halloran | clerical → **AMEND** |
| `wrong-revision` | Form R-3 Rev. 4 after Rev. 5 required | substantive → **REJECT** |
| `expired` | permit expired before today | substantive → **REJECT** |
| `identity` | DOB differs by years / description mismatch | substantive → **REJECT** |
| `missing-seal` | no issuing seal | substantive → **REJECT** |
| `forged-seal` | one ring, lettered SEAI (from day 9) | substantive → **REJECT** |
| `photo` | the booklet photograph is of somebody else: click the face, then the photo (from day 3) | substantive → **REJECT** |
| `backdated` | overwritten digit (magnifier) | substantive → **REJECT** (or REFER, by rule) |
| `ledger-dead` | the subject is recorded dead | restricted → **REFER** |
| `q-class` | touches a Remembrance file | restricted → **REFER** (Act 1–2 rules) |

**Verdict priority:** REFER > REJECT > AMEND > APPROVE, then day rules can override (e.g. "Remembrance certificates are issued without referral this week"). When rules contradict, the case's `expected` lists **every acceptable verdict** with a narrative tag for each, so obeying either memo is "correct" for Standing but sets different flags.

### Inspect mode (discrepancies) — Papers, Please style
Press **Tab** / click INSPECT. Click one thing, then another — a field on a paper, a rulebook clause, the wall calendar, or **the face at the window** — and the pair is checked at once (`src/sim/cases/crossref.ts`):
- same `attr` + same person + values differ → **DISCREPANCY**: a red string joins the two, it goes on the pad, and it can be put to the petitioner (**QUESTION**, Q).
- values agree → **MATCH** (green flash).
- not about the same thing → **NO CONNECTION** (no penalty).
- single clicks: an empty or counterfeit seal; a rulebook clause listing required papers.
- every check costs one game-minute (`TUNING.shift.consistentCheckMinutes` etc.); there is no Standing penalty for a wrong pairing.
Discrepancies found before the verdict are cited automatically (+1 Standing each, max 2, on a correct non-APPROVE verdict).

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

- **Knowledge graph:** entities (people, names, districts, places, offices, dates, causes, criteria, events) become *known* when the player reads them on a document, post, fiche, letter or song. Only known entities appear as options in assertion blanks.
- **Notebook:** documents/posts/fiche/findings noted during the day; pinned on the board in the evening, linkable with string (purely for the player's thinking; links are saved).
- **Assertions:** fill-in-the-blank sentences grouped into **chapters**. Each slot has a type (`person`, `name`, `district`, `place`, `cause`, `office`, `date`, `criterion`, `event`). When **three or more** filled, unconfirmed assertions are correct, the board confirms them **in batches of three** (Obra Dinn rule). Incorrect fills are never identified.
- Confirmations set flags that unlock story beats, archive leads, allies and ending strength.

## 10. Events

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
