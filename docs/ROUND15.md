# Round 15 — the Customs House as escape rooms, the Archive's secret, a text pass

Requests (14.XII.2026): make After Hours look far more finished, easier to see, more challenging and more
rewarding, with more of an escape-room feel, in new places as well as old; every clue findable on the spot,
with what was learned beforehand only lowering the risk; make the Archive clearer and more profound (nothing
special at first, slowly the most important place in the game); fix sentences that make no sense; a
screenshot of every part of the game.

## 1. Escape rooms (D-077)
**Principle:** every lock in the Customs House can be opened with what is in the building. Knowing the answer
beforehand (from the window, the kiosk, the story) only saves minutes, and minutes are what the porter's round
punishes. Every night lock and where its answer is:

| Lock | Answer | Found in the building | Can be known beforehand |
|---|---|---|---|
| Pim's drawer (Clerks' Room) | per save | Mrs Wendle's tube book (Tube Room); **Pim's notebook behind the clock** | — |
| The key board (Lodge) | per save | the plate on Oske's door (landing) | — |
| Oske's drawer | LIESL | the photograph on his desk | Panel 7 at the Wall |
| The diverter (Tube Room) | D IX | the routing chart: D/I … D/VIII, a ninth line scraped off | the seed requisition |
| The strongroom bells (cellar) | 4 9 1 0 | **the chime card in the clock room** | the skipping rhyme; Brannock on day 31 |
| **The clock** (new) | II 00 | the winder's book (stopped 3.XII.372) + a cutting (the fire at two) | the prologue |
| **The boiler valves** (new) | 3 6 9 | the chalk chart (what each wheel wants) + the maker's plate (three floors) + the sweep's card (the 6th) + the porter's note (9 sharp) | — |
| **Drawer 0** (Archive, new) | KEPT | the four cabinet tabs + Brannock's card | Brannock's own words |

**Two new rooms** (`content/night/night.yaml`, art in `tools/art/night2.ts`):
- **The clock room**, up a narrow stair from the Map Room: the back of the great dial over the quay, stopped since
  the night of the fire. Set the hands to the hour it stopped; behind the face is Pim's notebook (his last notes,
  and the number for his drawer: one room's reward is another's key) and it teaches two of the board's answers.
  The chime card spells out the strongroom's bells.
- **The boiler room**, off the cellar passage (on the porter's round): bank her right (MAIN, DRUM, DAMPER) and the
  coal chute opens, a second way out onto the quay that doesn't go through the Hall (`exit:` on a room,
  `NightRun.canLeaveHere()`). A wrong setting knocks through every pipe in the building (noise 2: the porter
  comes to see). The stoker's book shows forty hundredweight of coal a week going to Depot 9 by the Rise Spur.

**More finished, easier to see:** every night room re-dressed (pendant lamps, radiators, framed notices and
portraits, file shelves, Arno's stove, the caged bulbs and pipes of the basement, light from windows and fires),
the night tint lifted, the darkness overlay lighter and the lamp's pool wider; the plan shows the new rooms, the
dial on the gable, a fire in the boiler room and a lamp in every room.

## 2. The Archive (D-078)
- **Nothing special at first:** four cabinets, a bulb, a woman who files. Each cabinet has had a brass index tab
  with a letter on it from the first visit, and Brannock's card has been pinned by the stair all along.
- **A little more each act:** the room's caption changes with what he knows (*"More of Ostrel is down here than up
  there"*, *"Every name the town lost is in this room. Some of them are not lost."*, *"The most important room in
  Anselbury, and it smells of damp."*), and Brannock says one more thing each act: that the dead of every office
  come to her; that the winter of 372 was retyped clean the next spring; that she was told to pulp the old pages.
- **Drawer 0** (from day 24): low in the plinth under the Heron cabinet, no number, a ring of four letters. The tabs
  read K E P T in the order the colours were set; her card says how to read them. Wrong tries put a line in the log
  (Scrutiny). Inside: **the Ledger's first fair copy of 372** — his family *removed, with others of Ward C, to the
  Heights, by order of the Board*, with DECEASED added later in another hand, and *"Kept. Not lost. — M.B."*. Brannock:
  *"It's the only place in this town where nobody is dead who isn't."*

## 3. Text that didn't make sense (B-159…B-161)
The bell "at five" (now half past four) in Oske's first speech, the tutorial and the epilogue; a margin thought that
had Ruth Coyle "given someone else's name"; "Two Ls, like a bell"; Saturday as the lock day (it was Sunday); a cork
board that "is very short"; "the five of them" in the photograph for any family; the census over-counting a house
(the story is houses counted short); "on the block" for a bench. A scan for doubled words, unbalanced quotes and
stray spaces found nothing more.

## 4. Screenshots
`tools/segment-tour.ts` now also shows the clock room, the boiler room, Oske's office by lamplight, the Archive in
Act IV, Drawer 0's lock and the first copy (33 shots in `screenshots/segments/`).

Tests: `tests/unit/round15.test.ts` (6); the careful night bot moved to `tests/unit/nightbot.ts`.
