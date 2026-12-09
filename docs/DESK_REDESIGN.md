# DESK REDESIGN — two stamps, one pen, one thread (Playtest Round 2)

> Written before implementation. Where this conflicts with earlier docs (SYSTEMS §4, DECISIONS D-021),
> this document wins. Code: `src/sim/cases/verdict.ts`, `src/sim/cases/slip.ts`, `src/sim/cases/thread.ts`,
> `src/scenes/Desk.ts`, `src/ui/DocumentView.ts`.

## 1. Why

Playtesters found the desk easy to *operate* but hard to *understand*: five stamps whose differences were
taught by memo (AMEND vs REJECT vs REFER vs SEAL), an inspect mode separate from signature comparison and
map overlays, and a game that highlighted discrepancies for them. The thinking was shallow (find the red
string, pick the stamp the string implies) and the controls were wide.

The redesign narrows the controls and deepens the thinking:

- **The hand does fewer things**: two stamps, a pen, a thread, a lamp.
- **The head does more**: the player must say *what* is wrong, *what is true*, and *how they know*.

## 2. The lore (said in-game, Day 1, by Oske)

> "We don't decide what's true. We decide whether the paper agrees with itself."

A clerk of the Office of Closed Records has exactly two powers over a record: to **affirm** it or to
**contest** it. Everything else is the Ledger's business. Restricted matters go to the Deputy Registrar's
tray. This is the whole interaction model — and it turns ironic once the player learns the Ledger is the liar:
contesting the Ledger with a lower-authority source is the act of the late game.

## 3. Actions

| Action | How | Meaning | Notes |
|---|---|---|---|
| **SO RECORDED** (black) | stamp anywhere on the request form | the record stands as written | |
| **CONTESTED** (red) | stamp + an attached **correction slip** | the record is disputed: here is what's wrong, what's true, and the proof | no slip → the papers bounce back (Standing −1) and the case stays open |
| **Oske's tray** | drag the request form into the wire tray by the door | "not mine to decide" | always safe (never a citation); costs 6 game-minutes, and Standing −1 unless the matter really was restricted |
| **The Heron Seal** (Act V) | stamp | the one stamp he was never meant to hold — stolen from Upper Ostrel | verdigris ink, a heavier, wetter sound; used on the forgery and on one Act V case |

APPROVE / AMEND / REJECT / REFER / SEAL are gone from the player's hands.

### 3.1 Rulings (internal)

The analyzer still works out *what is wrong* with a case as before and gives it a **ruling** (the old verdict
names survive internally so 150-odd story effects and petitioner reactions keep working). Rulings map to the
action the player must take:

| Ruling | Required action | Petitioner reaction / story effects keyed by |
|---|---|---|
| APPROVE | SO RECORDED | APPROVE |
| AMEND (clerical slip) | CONTESTED, slip: the slipped field → the true value | AMEND |
| REJECT (substantive) | CONTESTED, slip: the faulty field → what it should be | REJECT |
| REFER (restricted) | Oske's tray | REFER |
| SEAL (Act IV memo) | SO RECORDED — "record Q files as they stand; they will not be opened again" | SEAL |

The player's action is mapped back to a ruling for effects (`legacyRuling()` in `verdict.ts`): RECORD → APPROVE
(or SEAL where that was the ruling); TRAY → REFER; CONTEST → AMEND if the case is a slip or offers an AMEND
branch (Mrs Marrow's Pela/Pella), else REJECT.

Contradicting memos keep working: where two rulings were acceptable, both actions are.

## 4. The correction slip (where the deduction lives)

1. Pick up the **pen** and circle the wrong field (any field on any paper of the case).
2. A slip clips to the request form with three blanks:
   - **Field** — the circled field.
   - **True value** — chosen from values the player has *actually seen*: every value of a comparable kind on
     the papers currently on the desk (including Ledger extracts they printed and tube deliveries), the wall
     calendar, and the values quoted in rulebook clauses. If the truth is only in the Ledger, they must print
     it first. Wrong values are in the list too; it is a choice, not a reveal. Faults that have no value
     (a missing seal, a stranger's photograph, a missing paper) show "—".
   - **Source** — what proves it: a thread the player drew, or a paper/record on the desk.
3. Stamp CONTESTED.

**Scoring** (`src/sim/cases/slip.ts`):

| Result | When | Standing | Pay |
|---|---|---|---|
| **Full** | contest was right; field, value and source all right | +3 | 4 + 1 |
| **Partial** | contest was right and the field is right; value or source wrong — Oske leaves a note | +1 | 4 |
| **Wrong reason** | contest was right but the circled field isn't at fault | 0 | 2 |
| **False contest** | the record was fine (or a red herring) | −3 (after warnings) ; Scrutiny +3 if the file is Q-class | 0 |

A source is accepted if it is one of the issue's sources (any paper or record that shows the true value)
or a thread whose far end is one.

## 5. The thread (one gesture for all comparison)

Press on a field and drag to another field; let go. The thread reports **match**, **mismatch** or
**can't compare** — nothing more. It does not say whether a mismatch matters (a married name, a redrawn
district boundary, an old form revision may all be legitimate). Threads stay on the desk until cleared (or
the papers leave), are listed on the pad, and can be cited as the source on a slip. The same thread joins
cards on the evening Private Ledger and carries a card to an assertion blank. One grammar for the game.

Replaced by the thread: the inspect mode, the handwriting overlay (thread two signatures), the map overlay
(thread two map editions' features in the cabinet).

## 6. The desk, simplified

On the desk: papers, two stamps, the pen, the thread spool, the Ledger terminal, the rulebook, the lamp, Oske's
tray, the telephone (it rings; it isn't a tool).

- **The lamp** merges the magnifier and the UV lamp: in plain light, held over a paper, it rakes across the
  surface and shows figures written over; later a UV bulb shows watermarks and erased marks.
- **Off the desk, behind the drawer**: the map cabinet and the tube request form (the tube itself stays — it
  is a delivery, not a tool). The Murmur is the kiosk on the street; the archive is the basement.
- **Cut**: the carbon scrub (blotters now show their impression under the lamp's raking light); the note tool
  (anything you thread, circle or light up is copied into your notebook automatically).

## 7. Harder, fairer deduction

- **No automatic highlighting.** Nothing on a paper tells you it's wrong; the thread reports only what you
  chose to compare.
- **Red herrings with reasons**, each explained in the rulebook or a world document, so an innocent mismatch
  can be told from a meaningful one:
  - *Married names*: the Ledger keeps a woman under her married name; a certificate of birth shows her maiden
    name. Explained: "A certificate of birth is never amended for marriage."
  - *The 380 boundary*: Sallow Street and the Towpath moved from Ostrel to Hallow Junction in the redraw of 380;
    older papers say Ostrel. Explained by the rulebook and the map.
  - *Ration-era dates*: registrations made 373–376 were dated to the quarter-day; a birth certificate's
    registration date may differ from the Ledger's entry by up to 90 days.
  - *Old revisions*: the P-4 is accepted in any revision; R-3 Rev. 4 remains valid if dated before the memo.
  - *Fennick ages*: Fennick registers births by year only ("c. 351"); the Ledger supplies 1.I. A Fennick
    booklet showing 1.I.351 against a certificate showing c. 351 is not a discrepancy.
- **Chains**: later cases require following an identifier across papers (pension slip → address → ration
  card → issuing office that is on no map).
- **Source reliability**: papers have authority — Ledger 5, sealed certificate 4, booklet 3, letters/forms 2,
  testimony/feed 1. Early on the higher authority is the truth. From Act III, some cases are right only if the
  player contests the Ledger with a lower source (a nurse's statement, a feed post, a ferry log). The rulebook
  never says so.
- **Fewer, deeper cases**: quotas fall to 3–5; the clock runs 25% slower; a wrong action costs more than a slow
  one.
- **Gentle mode** (Settings → Deduction: Gentle): when you start a thread, papers worth comparing glow faintly.

## 8. Stamping: heavy, anywhere

The imprint lands exactly at the cursor, anywhere on the paper, clipped to the paper's edge. Press and hold
to raise the stamp (a short wind-up; the shadow grows), release to slam: 70 ms hit-stop, the paper dips and
compresses, nearby papers and small objects jostle, a short camera dip, ink spreads outward over 0.2 s, each
imprint varying in angle, density and pressure. Layered sound (thunk + wood + paper), pitch-varied; CONTESTED
harsher; the Heron Seal its own. Gamepad rumble when available. Reduced motion tones it down.

## 9. Paper handling

Grab areas match the visible paper exactly (rotated and folded); the topmost paper under the cursor is grabbed;
papers move from the grab point and rise on pickup; a subtle lift shows what will be grabbed. Folding is only
by the dog-eared corner (its own small hit area; keyboard/gamepad can focus a paper and activate its corner);
folded slips keep a corner to unfold.

## 10. Risks and mitigations

- *Story effects keyed by old stamps* → kept as rulings with `legacyRuling()`.
- *Saves with old stamp names* → migration v3 maps day records (`APPROVE→RECORD`, `AMEND/REJECT→CONTEST`,
  `REFER/SEAL→TRAY`).
- *Unsolvable corrections* → `docs/PROGRESSION.md` audit + a test that every generated and authored correction
  has at least two independent sources the player can reach.

## 11. Round 5 — simpler hands, the same head (9.XII.2026)

Playtesters found the Round 2 desk clunky to *operate*: two tool modes (THREAD with TAB, PEN with P), a
circle drawn with the pen, a slip with two long pickers (true value; proof — up to forty options, the whole
rulebook among them), then the stamp. Eight actions for one contest, most of them clerical. The thinking
was never in the pickers; it was in deciding which paper is wrong.

**The thread is always in hand.** No mode: click an entry, then another (or the calendar, the face, a
clause in the rulebook, a hand in the notebook). Dragging a paper still moves it — a click is a click, a
drag is a drag. A loose end follows the pointer; every entry that can take it shows faintly; click the
bare desk, right-click, ESC or the same entry again to let it go. From the face or the calendar a drag
works too. The map cabinet works the same way (click a place, then the same place on the other edition).
On the cork board, a card's pin is the thread's handle: drag from it to another card.

**A contest is one choice.** Picking up CONTESTED with no slip on the form opens Oske's card: *which entry
is wrong?* It lists both ends of every thread of the clerk's own that disagrees (newest first, numbered,
keys 1–9). The chosen end is the wrong entry; the other end is the true value; the thread is the proof —
the slip fills itself (`Shift.contestOptions()`, `refValue()` in crossref.ts) and the red stamp comes to
hand. Choosing the wrong end of a mismatch scores a *wrong reason*; a thread to a paper that is itself
wrong scores *half-right*. The scoring (`slip.ts`) is unchanged.

**The pen stays for what no thread can show** — a figure written over, a place that doesn't exist, a note
from the archive as proof: "Circle it myself" on the card (or P) takes the pen out for one click, and the
slip's TRUE and PROOF pickers work as before (a thread from that entry pre-fills them). Measured over
generated days (`tools/thread-coverage.ts`, `tests/unit/round5.test.ts`), 97% of the contests a day asks
for can be made from one thread; the rest are story cases written for the pen.

**Comparisons added so that a thread can carry the fault:** a clause that lists the papers a form needs,
tied to the request, names what is missing (`missing-doc`); a removal clause and the new district agree
from either end (it used to depend on which end was clicked first); a seal against a clause about seals.

**Solving is felt.** A mismatch flashes both entries red (a match green). A correction that goes through is
struck out in the clerk's red pencil on the paper itself, the true value written above it, and the slip
takes an EXACT (or HALF-RIGHT) stamp; the papers stay a moment to be seen. The day sheet lists every case
with its mark. On the cork board, CERTAIN comes down like a stamp on each assertion a batch confirms.
