# Round 14 — more to catch, the lamp, days with meaning, the night made clearer, a Help button

Requests (14.XII.2026):
1. More reasons to contest, realistic for Closed Records: expiry dates, locations, VOID conditions, a photo
   that doesn't match the face.
2. The Archive and After Hours: polished, easier to understand; at night, clearer where to go and what for.
3. The needle (the thread's pins) clipping what is compared.
4. The lamp: use it or drop it.
5. The pen (circling the wrong entry, P): better controls.
6. Test thoroughly; a screenshot of each part of the game.
7. Shorter office days; every day means something and moves the story on, openly and quietly.
8. Explain the Archive and how he comes to be there, and why he is in the Customs House after hours.
9. Challenging, thought-provoking, not punishing: a small Help button with a vague hint when the story
   has not moved for a while.
10. (Mid-round) Prologue dialogue that makes no sense: make it read well.

## 1. Four new ways a permit is void (D-074)
Each is a Handbook page to tie an entry to (`check:` on the rule; `handbookCheck` in `src/sim/cases/crossref.ts`),
an analyzer issue (`permitChecks`, `src/sim/cases/analyze.ts`), a generator fault (`PERMIT_COMMON` /
`PERMIT_OWN`, `PERMIT_ERROR_FROM_DAY`), a line for why (`petitionerLines.motive`) and reactions (`byFault`).

| Fault | From | Page | What shows it | Second proof |
|---|---|---|---|---|
| `altered` | day 4 | `core.altered` (Void if altered) | VALID UNTIL inked heavier; the lamp's raking light shows the old figure | the permit itself |
| `outlasts` | day 8 | `core.outlast` | the permit runs past the booklet's VALID UNTIL | the booklet |
| `void` | day 17 | `core.void` (VOID in violet ink) | a large VOID across it under the UV bulb, nothing by daylight | the permit itself |
| `quarantine` | days 18–23 | `notice.varrow` (Board of Health: Varrow closed) | TO / VISITING is Varrow | the red notice pinned on the office board |

- **The lamp is now needed.** Tying a paper to *Void if altered* answers only once the paper has been held
  under the lamp; *VOID in violet ink* only once under the UV bulb (`Shift.light`, `Doc.lit`; the desk calls it
  as the light passes over a paper and says once what it shows). The raking light also still raises Act I's
  backdated certificate and the carbons.
- **No accidents:** a clean permit never outlasts its booklet (the generator extends the booklet) and never
  goes into a closed district while the notice stands. The quarantine falls on days 18–23 because the Cinder
  Lane neighbour moves to Varrow on days 24–31.
- **More to catch:** permits are refused a little more often (clean 32%, was 36%; refused 38%, was 34%).
  Expiry, places, photographs and seals were already there; with these four a permit can be void eleven ways.
- **Fairness:** the permit bot (`tools/permit-player.ts`) holds every permit under both lights and ties it to
  every page: 824/824 right and EXACT over six saves. The progression audit (two proofs) holds.

## 2. The needle, the pen
- **Pins at the margin.** A thread's pins go into an entry at its left margin, level with its label
  (`DocumentView.fieldPinLocal`, `Desk.pinOf`), so the pin heads no longer sit on the names and numbers being
  compared; threads that agreed fade to half strength once settled.
- **The pen.** While the pen is out, the entry under it shows a pencilled ellipse where the circle will go.
  Circling an entry no thread has proved walks through the slip: *1 of 2 · how you know* (the proof), then
  *2 of 2 · what is true*, and the red stamp comes to hand. Proofs list the papers, the calendar and the face
  first, then the Handbook pages that check something, then the pages that only explain.

## 3. Shorter days with a meaning
- **The bell at half past four** (was five), and four at most to see (was five).
- **A circular a day** (`content/story/circulars.yaml`, D-075): every working day without a memo of its own has
  a slip from the Registry, the Board, the Census Office, the Moderation Desk or Oske, folded on the mat. They
  say the story's business openly (*"Remembrance files of every district are kept by this Office alone"*,
  *"There is no Heron Register. This circular is to be returned."*); the quiet signs stay where they were (the
  window, the kiosk, the papers themselves).

## 4. The Archive and the night, explained
- Day 12's evening: Pim's words on the stairs send him to the basement after six.
- Mother Brannock now says what the basement is (the Ledger Office's files from before the Closing Act and
  Closed Records' since), that a clerk may read there after six by old custom, what each cabinet holds, and that
  she leaves the quay door on the latch.
- The cabinets say what they hold on their bars (GREY · general files, AMBER · board of health, CRIMSON ·
  closed records, HERON · no label); drawers with cards have a brass rim and a lit label.
- **The first night** opens with why he is there (the offices shut to him by day) and how to read the plan.
- **TONIGHT** (`leads:` in `content/night/night.yaml`, `NightRun.leads()`): what he has come for as far as he
  knows, at the foot of the screen; a ◆ by every room with one on the plan; a glint on anything in a room not
  yet looked at (brighter for what he came for; in a dark room only within the lamp's pool).
- The night rooms are painted a little lighter, with wallpaper, cornice and picture rail (`tools/art/night.ts`).

## 5. The Help button (D-076)
`src/sim/story/help.ts`, `src/ui/help.ts`, `content/story/help.yaml`. When nothing new has been learned and no
assertion made on the board for two days, or after four minutes in a room or at the board with nothing new, a
small **? Help** appears (rooms: top right; the board: by PIECE IT TOGETHER). It gives a vague hint for the first
open assertion not yet made, in story order, and *A little more* if asked. Every board assertion has a hint (the
loader and a test check). Never shown in the prologue, the cemetery or the ending.

## 6. The prologue
The youngest is the baby and now gets a baby's line (`prologue.traits.baby`), not "wanted to be a lock-keeper".
He is a clerk of the Ledger Office *sent four nights a week to its branch at Hallow Junction* (he was "a clerk in
the Ostrel Ledger Office" who also worked away); the official is told "away at Hallow Junction, home on Fridays"
(was "Thursdays"); the fever comes down the river into the Varrow mills (Varrow is a district, not a river); the
districts are named; at the locks he lets the barges through and watches the herons (was "closing them for
herons"); smaller fixes to rhythm.

## 7. Screenshots
`npx tsx tools/segment-tour.ts` (with `npm run dev`) writes one of every part of the game to
`screenshots/segments/` (27: title to credits, with the lamp, the violet bulb, the pen, the circular, Help and
the night).

Tests: `tests/unit/round14.test.ts` (11). Bugs B-151…B-157.
