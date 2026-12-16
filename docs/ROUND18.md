# Round 18 — the string that follows the hand; photographs; notices that change the day

The maintainer, after Round 17: *"Redo the string mechanic, make it follow the mouse better and feel more polished.
Also add more variety to the things you can contest like an unmatching photo. Also make the instructions that you pin
to the notice board clearer and more gameplay changing. Maybe contest records from certain districts, or certain
districts require more paperwork that you need to press ASK to receive and so on. Make each notice and rule change
felt profoundly in the gameplay."*

## 1. The string (D-091)

What was wrong: the loose end jumped to the entry's margin under the pointer (the *magnet*) and left a dashed line
back to the hand, so the string was not where the hand was; during a drag-to-tie no entry lit at all (the hover
check skipped a pressed pointer); every thread was a fixed quadratic curve with a scripted wobble, so nothing
swung when the hand moved.

- **A rope, not a curve** (`Rope` in `src/ui/string.ts`): verlet points with gravity and a little damping, the
  ends fixed each frame, a fixed 120 Hz step. The loose end is the pointer itself, exactly; the string trails,
  swings and settles behind it. A tied thread is the same rope with both ends pinned: drag a paper and its
  threads swing; tie one and the slack is taken up (the twang is the rope's own).
- **The end in the hand is the pointer.** The pin is held at the pointer's point; over an entry it can be tied
  to, that entry lights and a ghost pin pulses at its margin — the string stays in the hand until it is tied.
- **Drag-to-tie lights entries** while the button is down.
- **The loose rope becomes the tied thread** (no redraw from the first pin): tying is continuous.
- Reduced motion keeps the still curve.

## 2. Photographs and more to contest (D-092)

Three new faults on the booklet's photograph (all `photo`-kind issues; CONTEST the photograph):

| fault | from | what shows it |
|---|---|---|
| `photo-missing` | day 2 | the photograph torn out: a pale square, glue, a torn corner. Law 1 (Photographs) + the bearer asked |
| `photo-lookalike` | day 7 | someone of the same colouring, but another face: hair, a beard, spectacles. The face at the window |
| `photo-resealed` | day 10 | the right face, but put in again: the Hall's dry-stamp ring that runs from the photograph onto the page doesn't meet. Law 1's page + the bearer asked (the loupe reads it out) |

`photo-other` is drawn more often (weight 3). The booklet now prints the dry-stamp ring on every photograph.

## 3. Notices that change the day (D-093)

Each notice is now **one instruction** with a verb, drawn on the slip and on the wall as a rubber stamp:
**WHO** (one line) · **DO** (one line) · the stamp **ASK / CONTEST / TRAY / LOOK UP / ALLOWED**.
Schema: `who`, `do`, `verb` on a rule, and three new mechanics:

- **`demand: { paper, district?, forms? }` — more paperwork, held back until ASK.** The bearer has a
  certificate in their pocket (`Doc.held`); it is not on the desk. The first ASK asks for it: they hand it over
  (it is laid on the desk), or they haven't got one. Faults: `demand-missing` (none: CONTEST the permit, tied to
  the notice), `demand-expired` (out of date: the calendar), `demand-other` (someone else's: the booklet). Recording
  without having asked is a mistake (`Shift.act`), whatever the paper would have shown. Papers: Health
  Certificate, Letter of Engagement, Lodging Certificate.
- **`tray: { district, forms? }` — not ours to decide.** Those permits go to Oske's tray (REFER).
- **`lookup: { district, forms? }` — look every bearer up.** Recording one without a query this case is a mistake;
  some carry a borrowed Ledger number (`borrowed-number`: booklet and permit agree, the Ledger gives the name
  another number; CONTEST the number).

**Felt**: while a notice is in force, the hall fills with the people it is about — ~40% of generated permit cases
come from its district (or are of its forms), and the faults it makes (quarantine, barred, demand-*, borrowed
number, tray) are drawn four times as often; grace notices bring booklets a few days out of date that are fine;
a longer visit brings visits that use it. A notice every two or three working days, new mechanics on days 3–4
(Saltmere health), 5 (Corrow to the tray), 9–10 (Varrow look-ups), 16–17 (Letters of Engagement), 22–23 (Hallow to
the tray), 24–25 (Kessmoor look-ups), 26–27 (Lodging Certificates), 33–34 (Ostrel look-ups).

## 4. Help about now (D-094)

The maintainer, after the first part of this round: *"make the Help button more relevant"*. Help at the desk didn't
exist; elsewhere it pointed at the next board assertion after two days without progress. Now:

- **At the desk**, a "?" on the counter, any time: today's notices as *who — what to do*; **And this one?** says
  whether a notice is about the person at the window (by their booklet's district and their permit). Never the
  verdict.
- **After Hours**, Help is tonight's first open lead, offered at once, with a reminder that every lock opens from
  something in the building.

## 5. The gallery

`npx playwright test --grep @gallery` (opt-in, ~6 min) writes `screenshots/gallery/`: the four photograph faults
(threaded to the face), crude and careful forgeries, typos, the Dog Licence, the deed; a notice on the desk and on the
wall; ASK handing over a paper, none to show, someone else's; the tray; a borrowed number and the desk's Help; the
Letter of Engagement and the Lodging Certificate; every incident with its prompt and its ending.

## Measured (tools/notice-frequency.ts, four seeds, the day's queue and six extra cases)

| day | notice | carry its paper | caught by it |
|---|---|---|---|
| 3 | Saltmere health | 11 of 36 | 5 (missing, other) |
| 5 | Corrow to the tray | — | 11 of 40 |
| 16 | Letters of Engagement | 21 of 44 | 4+ |
| 24–25 | Kessmoor look-up | — | 3 borrowed numbers |
| 26 | Lodging | 20 of 48 | a few |
| 33 | Ostrel look-up | — | 3 borrowed numbers (21 of 42 to look up) |

## 6. Flow

- The first day a notice asks for a paper, the tray or a look-up, Oske's coach lesson `desk.notices` says how
  notices work (the wall, ASK first, the ? on the counter).
- A RECORD that skipped what a notice asked shows at once (*Saltmere: the dock certificates: recorded without asking for
  the Health Certificate.*) and again in the evening's notes.
- A paper handed over at ASK is laid in the free top-left of the desk, clear of the permit, the booklet and the
  stamp rack.
- Notice pins are short enough for a folded slip's tab (SALTMERE HEALTH, CORROW: TRAY, VARROW: LOOK UP…).
- The gun's first prompt lasts 4.2 s (6.5 s relaxed): three seconds was too short to read and reach on a phone.
- From the second person of the day on, the day's memos (read by now) fold themselves back onto the mat when the
  next person comes: the window's papers land on a clear desk (unfold one by its corner to read it again).
- The sit-down sinks below the counter edge (only the top of the head shows), not a head resting on the counter.
- Every notice fault has the bearer's own words (`motive`, `afterFault`) and reactions (`byFault`).
- After Hours: the strongroom's seal presses are draped (folds, a lever under the sheet, a pooled hem, a shadow), the
  cellar's stairs have treads, risers, stringers and a rail (`tools/art/night.ts`); the night's Help sits under the
  room's name, clear of the PLAN button.
