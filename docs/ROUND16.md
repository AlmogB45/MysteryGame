# Round 16 — the story streamlined: the Jubilee excursion, the Hall of Records, nine years

Request (14.XII.2026): make the key events consistent. The F0 children were tested secretly before the
fever, as routine checks; a mundane pretext gathered them; the families were told of a deadly accident, the few
survivors in hospital with no visitors until a staged fire; hasty burials, some only ash, his family's coffin too
light; the bridge closed right behind them; the train that "crashed" never ran; those taken were told their
families died of the fever and famine; nine years, not fifteen; the children older. The office is the **Hall of
Records** (it records everything; nothing takes effect until recorded) and there is no black market in dead
people's booklets. The clerk checks requests against his booklet (a Map and a Lawbook of eight laws); property
deeds; forgeries under UV; a vaguer, better reason for Oske's tray; the key anomalies randomized but always coming
and harder to ignore; the truth through dialogue, document secrets, rule-breaking, After Hours and the Board.

## Phase 1 — canon (done)
- **docs/STORY_BIBLE.md rewritten** to the new plot.
- **Timeline:** the Quieting is 379; the game is 388, nine years on (all content: 371–373 → 379–380; "fifteen
  years" → "nine years"; the Garden year G.1 began 21.III.380, so March 388 is G.8).
- **The excursion:** summer health checks (a pinprick: F0); complimentary tickets to the **Founders' Jubilee** at
  the Heights Pleasure Gardens, Friday 14.XI.379; the 8.20 special up over Wren Bridge; her note (*"Keep the lamp
  lit for us, Moth. We'll be on the 6.10"*); the derailment "in the Wren cutting" that never happened; survivors to
  **St. Ide's Ward C**, no visitors; the fire on 3.XII; the list; the Board's burials in rows, coffins of boiler ash,
  his family's weighing nothing like it should. Then the fever and famine, for real; the Rise closed.
- **The witnesses re-told:** Hester Vane (nobody was ever brought to Ward C); Mabry Toll (paid to close the bridge
  behind the special); Lorne Babb (ash, not sand); Abel Garrity (no 6:10 in the yard book; the special went up the
  Spur and stayed). The Selection Order, the staging plan, the school order, the board's Chapter 4 sentences, the
  entities and the Help hints follow.
- **The population:** the selected are recorded dead either in the cutting (14.XI.379) or the fire (3.XII.379); the
  fever deaths come after (Dec 379–Mar 380); those above were told their families died of the fever (Dec 379).
- **The family:** the children are 6–14 in 379 (eldest born 365–367), grown at the reunion. The youngest is no
  longer "the baby".
- **The office** is the Hall of Records everywhere in the text.

## Phase 1b — the maintainer's answers (done)
- **The Belvedere Gardens** (was "Pleasure Gardens"): a real summer attraction on Ostrel Heights (bandstand,
  boating lake, tea rooms); closed after the Jubilee "for quarantine", repurposed, and dropped from the maps in
  stages with dull reasons: Rev. 9 (380) *Reservoir Lands (closed: quarantine)*, Rev. 11 (383) subsidence, Rev. 12
  (386) nothing at all.
- **The Jubilee Draw:** tickets "by lot", all over Ostrel and as far as Hallow; every name drawn was chosen; the
  rest were told it was the luck of the hat, or the rules (children of good health, one guardian each).
- **Misrouted paperwork, not letters:** a depot slip, a linen order, seed potatoes signed for at the Spur sidings,
  in the hand of someone recorded dead.
- Still to write: **Varrow, now** (the fever real but less deadly than said; the Board takes the dead; the immune
  are pronounced dead and taken up); **the street doomsayers** whose ravings turn out true; more **day notices**;
  **deeds** with owners who may not exist; **Oske's tray** vague, its first letter opened only by breaking a rule.

## Phase 2 — the desk (done)
- **2a: the Recording Act** replaces the Closing Act: nothing in Anselbury takes effect until the Hall of Records has
  written it down. No market in dead people's booklets: closed numbers, the day-5 memo, the power-cut Closed List
  and their tests are gone. Days 5 and 11 teach the tray with Q booklets. **Oske's tray**, vaguely: *"Some matters
  are above the counter… It is not that there is anything to hide. It is that there is more to it than one counter
  can carry."* Nothing names 379.
- **2b: the clerk's booklet** (`src/sim/rules/chapters.ts`): **Map · Laws · Notices · Forms · Office**. Eight law
  headings (`content/rules/laws.yaml`, `law.1`…`law.8`), every standing clause numbered to its law (`law: n`);
  temporary rules, memos, sanctions and exceptions under Notices; form pages under Forms; the office's own pages
  under Office. The cross-referencing is unchanged.
- **2c: day notices** (`content/rules/notices.yaml`): rules for a day or two, each pinned on the office board as a
  red card (`pin`), two at a time. They close a district (Fennick 8–9, Varrow 18–23, Hallow 31–32), grant a grace
  (Kessmoor 12–13, Saltmere 24–30), bar someone (the Coal Order 6–8, the Elders' Dole 11–13, the Mill Order 29–30),
  or change a permit's printed condition (`workMin`, `visitMax`: work from 15 on 15–16; visits of 21 days on
  19–20, of 7 on 32–33 — the card says otherwise; the notice is the law). The census drive and the power cut are pinned
  too. The bot plays them all.
- **2d: property and deeds (Law 7)**: a new everyday form from day 10, **Property Registration** (brown card) with
  the **Deed of Sale** (cream card). Look the seller up at the terminal: a seller the Ledger does not know, or has
  living at another address, cannot sell (`deed-unknown`, `deed-not-owner`); an unwitnessed deed, or one dated
  after today, is not a deed. The deed's page answers only once the seller has been looked up (`Doc.checked`).

## Phase 3 — how he finds out (done)
- **Anomalies that always come** (`anomaly: 1–4` on a vignette): eight people, two per act, each on a day the draw
  picks inside its window and on its last day at the latest — a woman dead in Varrow on paper for a month; the Jubilee
  Draw that only drew Lantern Row; a school report "withdrawn" the week *before*; a parcel slip signed by a cousin
  dead in the cutting; a carter hired for Depot 9; a brother who recovered from the fever and was then recorded dead
  of it; flowers left at the Rise Road chain from the far side; a seed order signed with **her** initial and maiden
  name, *"for {protagonist}, Wednesdays, daffodils if there are any."*
- **Taking liberties** (`content/story/liberties.yaml`): five sealed letters in Oske's tray, each for a few days.
  Leave it (the rule) or open it (Scrutiny +3, a note on the board). They grow plainer: consignments to Depot 9 with
  "no entry for persons in transit"; Varrow's recovered cases "entered DECEASED, transferred with the coal"; the
  children above asking about their fathers ("AS AGREED. THE FEVER. — H.O."); the account for the winter of 379; an
  unsent note in Oske's hand.
- **The man with the sandwich board** on the corner by the kiosk (ten days): mad, everyone says. He painted Ward C
  all winter with the blinds down. Everything he shouts is true.
- **Varrow, now:** the quarantine notice says the Board registers the deaths and the remains are not released; the
  people who recover are recorded dead and taken up.

## Phase 4 — the request said, the letter among the papers (done)
- **No tag on the counter.** The person says who they are and why, and a moment later, in a bubble of its own,
  the request in plain words (`requestSpeech()` in `src/sim/cases/permits.ts`: *"So: I'm moving from Varrow to 74
  Corbel Street, Corrow."*). **ASK** has them say it again; pressed a second time it gets their reason for the
  papers (the old ASK), then the request again. Anything said meanwhile overtakes the waiting line.
- **Oske's letter is one of the day's papers**, not a fixture in the tray: a small envelope, a shade greener than the
  Hall's paper, on the mat right of the permit (`tray_letter`, stock `doc.envelope`, added by the director on its
  days until dealt with). Drag it into the tray: delivered, unread. Click it to look: the flap is only tucked, and a
  moment later **Open it (a liberty)** appears beside *Put it down*.

Tests: `tests/unit/round16.test.ts` (14).

## Problems found in the story, and suggestions
1. **Why test for fever resistance before the fever?** Suggested (now canon): the fever came ashore at Saltmere
   that spring from a quarantined ship and was hushed up; the Board's physicians knew it would reach Ostrel by winter.
2. **Upper Ostrel existed before** (Ostrel Heights: a reservoir, a sanatorium, villas, Wendel's Rise). People in
   Ostrel would remember it. Suggested: it was closed "for quarantine" that winter and its people moved down
   (on paper), and the Pleasure Gardens were a real summer attraction; the maps dropped it in stages (Rev. 7 → 9 → 11).
3. **"Letters from the dead":** some lines have the closed writing down to Ostrel. That contradicts "they were told
   their families died". Suggested: keep it to *misroutings* (the seed requisition, capsules on the wrong line),
   never letters addressed to the living.
4. **The tray and Class Q** came from the Closing Act. Suggested (to do in phase 2): Q stays as the Hall's mark
   for sealed files of 379; the tray is for "matters above the counter".
5. **The Varrow quarantine of 388** ("there is no fever") now echoes the lie of 379 nicely; worth a line from Oske.
6. **Nell Fisk "in Ward B"** and other wards: everyone "survived" into Ward C now.
7. **Hallow Junction families**: the old story had a Hallow train of their own. Now the special carried
   Ostrel's chosen; Hallow's F0 children could be on it too (they changed at the Junction). Not yet written.
8. **His job in 379:** a junior Ledger clerk at Hallow four nights a week. That's why he wasn't on the excursion
   and why he could not face the Ledger Office afterwards. Kept.
