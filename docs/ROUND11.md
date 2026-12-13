# Round 11 — readable lessons, his thoughts, the flat and the street, the cemetery, developer mode

Requests (13.XII.2026): make the tutorial bubbles more readable; improve the wording throughout; more depth
and mystery, with the clerk's own thoughts hinting where things go ("Hmm, this seems amiss"), not only the
player's deductions; make the story clearer; show his loss and the lack of closure, and the somber mood
around him; make the flat, the street and the kiosk useful in play and in building the world; polish the
graveyard; and a developer mode for jumping anywhere and testing the whole game (docs/DEVMODE.md).

## 1. Readable lessons (B-132)
- **Coach cards** (`src/ui/Coach.ts`): 262 px wide (was 214), type 8.5 px with open leading (was 7 px), dark
  ink on warm paper, a rule under the title, "1 of 3" on the right. Oske's quoted words are set in italic.
- **A lesson written as one page is shown a paragraph at a time** (the "Two powers" lesson was a single wall
  of text).
- **Oske's note on the desk** (the day's case hints): printed type at 7.5 px under an "OSKE'S NOTE" heading,
  instead of the handwriting face at 6.5 px.

## 2. His thoughts, as they happen
- **Asides** (`content/story/asides.yaml`, `asideFor` in `src/sim/world/errands.ts`): a thought on coming into
  the flat in the morning, onto the street, home in the evening, or into the Customs House at night. At most
  one a place a day, each once, some only after a discovery (`if: knows:…`). Shown across the top in warm
  italic (`showThought`, `src/ui/errands.ts`); a tap sends it away. About 55 of them. With the desk thoughts
  below, every working day but one now has a thought somewhere.
- They notice what is amiss and point the next way without giving the answer: *"Pim's cup was still warm on
  the radiator when the notice said he'd gone."* *"Every edition of the map agrees about everything except
  the one place no one may go. Maps don't forget a hill."* *"Up the Hill … It is a lullaby. It is also, he
  thinks, a set of directions."*
- **Desk thoughts for the days** (`content/story/thoughts.yaml`, `when: day`): days 2, 5, 9, 13, 15, 17, 22,
  27 and 33. Examples: the routing slip, the dead sold at the market, a memo that forbids a question, two memos at odds,
  Oske's little book, a map afraid of a hill, the census one short, Mr Fell's stopwatch, the clerk up the hill.

## 3. The story made clearer
- **The notebook on the table** (the flat): *What he knows*, in his own words — the journal's notes that hold,
  in story order, a page at a time. Twelve new notes fill the steps between the reveals (Pim's blotter and
  the Amber code, Saltmere without an Aldercott, the cellars, the Fever Index, the missing year of children,
  the deletions, the bridge, four bells, Oske's signature), so the notebook always says what is known and
  where it points.
- **Vida at the kiosk** (below): her line each morning is often the next thing worth asking about.

## 4. Loss, and no closure
- **The cemetery** has a second line: *Nobody ever brought him a body … He comes anyway. There is nowhere
  else to come.*
- **The flat** (each object's words change as he learns more, `homeObjects` in asides.yaml):
  - the paler square where the family photograph hung;
  - her coat on the hook, the Pryce's receipt still in its pocket;
  - the children's heights in pencil on the door frame, stopping in the autumn of 372;
  - the made, empty side of the bed;
  - the lamp, which he has never let go out;
  - one plate at the stove.
- **The mood:** a vignette darkens the corners of the flat and the street. The morning and evening thoughts
  are written in the somber register of the journal.

## 5. The flat and the street, useful
- **The stove:** bread and dripping (1 crown: fatigue −6, health +1) or tea (free: fatigue −2), once a
  morning. Fatigue blurs papers and speeds the clock at the desk (`TUNING.round11`).
- **The rent tin** on the mantel: the money, tonight's rent and rations, days owed.
- **The corner kiosk** (Vida Prest's): read the Murmur, tea from the urn (1 crown: fatigue −4; free on day 28,
  when she gives it him), and *ask what's being said*.
  - She has a line for every day from 1 to 35: the street's talk, and often a pointer (Ruth Coyle, the
    Saltmere ferrymen, the date Wren Bridge closed, where the Lantern Row registers went, the Fever Index,
    Sefa Quill, Mabry Toll, the 6:10, the Assembly Address, Fisk's cart, the heron seal and its rhyme).
  - Twenty of her lines are tips worth keeping: they go on the board as a note, and a few teach a clue (a
    second route to it).
- New lessons: *Mornings* (the post, the stove, the notebook, the door) and *The corner kiosk*.

## 6. The cemetery, repainted (`tools/art/cemetery.ts`)
- **Sky and distance:** a low, layered overcast, and the Rise in three layers of fog, with the ghost of roofs
  on its crest.
- **The cemetery:** a dressed-stone wall with its coping and an iron gate; yews; the bare tree.
  - Five rows of weathered stones of different shapes (rounded, square, crosses, obelisks, a few leaning),
    with rain streaks, lichen and grass at their feet.
  - A gravel path from the gate to the family's grave; puddles holding the sky; a mist band over the near
    rows.
- **The headstone:** a two-step plinth; granite grain (finer where the names are cut, so they read); a double
  carved border.
  - Lichen and moss, rain run-off, and a chip off one shoulder.
  - A jam jar of last year's flowers.
  - A small carved heron in the arch, beak up the hill, which nobody who ordered the stone chose.
- **The mourner:** a long coat with the collar up, head bowed, rain on the hat brim, and daffodils held low:
  the only warm colour in the scene.

## 7. Wording
- **Tutorials:** every page and step read and tightened. Shorter sentences, paragraphs that page well; no
  "hover" (meaningless on a touch screen); no page opening on a bare key name.
- **Case hints** use key marks (Round 10).
- **The interface strings** were reviewed and left as they were. New text follows the story bible's tone
  rule: restrained, no speeches.

## 8. Tests
- `tests/unit/round11.test.ts` (11):
  - the first morning's thought, and one a place a day;
  - a thought that waits on a discovery;
  - 33+ days with a thought, none repeated;
  - breakfast, money and the once-a-morning rule;
  - the flat's words changing;
  - the notebook in story order;
  - a kiosk line every day, a tip pinned once with its clue;
  - tea.
- `tests/unit/devmode.test.ts` (3); `tests/e2e/round11.spec.ts` (3).
- The UI audit adds the stove, the long notebook (day 30) and the kiosk card.
- The content loader now checks that every `knows:` in the new content names a real entity.
