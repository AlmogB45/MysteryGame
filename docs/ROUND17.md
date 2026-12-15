# Round 17 — the thread and the pen made good; cases with more in them; a one-page Lawbook; the wall; instruments; trouble at the window

Request (16.XII.2026, after playing three days): refine the thread ("needle and string") so it feels polished; the
pen (P) feels janky when circling a mismatch. Make the cases more diverse: small typos in every entry; forgeries,
some gentle and only noticeable on a careful look, some comically obvious; make the booklet more useful — booklets
from districts that are not on the Map, so the Map must be checked. Tidy the rules onto one page, plainer, more
relevant, easier to cross-reference. Make the day's notices easier to understand, and let the clerk pin notices
(and notes generally) on the office wall. As the days go on, more instruments than the lamp, for forgeries the
naked eye can't see (the early ones can be seen without any). More kinds of request; more extreme reactions, some
with consequences: a man with a gun, the shutter down, the alarm, the guards walking him out.

What was janky (seen frame by frame, day 3): the pen's circle opened a full-screen list of ~50 "proofs", most of
them irrelevant (*The clerk's two powers*, *What a stamp does*), then a second list, then put the red stamp in the
hand unasked; its circle was drawn in screen space, upright on a tilted paper and over any paper lying on top. The
thread was a one-pixel line with small pins; MATCH faded in half a second; a tied thread turned pale and the spool's
line still trailed the pointer; the reading tag kept saying "pin the thread here" after the pin was in.

## Phase 1 — the thread and the pen
**The thread** (D-084):
- **String, not a line:** two strokes (the thread and its darker underside), a soft shadow on the paper below,
  thicker when taut; brass pins with a shadow, pressed in with a small bounce.
- **A magnet:** with an end in hand, the entry under the pointer takes a ghost pin at its margin and the loose end
  bends to it (it snaps); a dashed preview of where the thread will run.
- **Press, drag, let go:** an entry can be pinned and dragged straight to the other (the click–click way still works).
- **The verdict hangs on the thread:** a small tag at its middle — ✓ MATCH, ✕ MISMATCH, ≈ EXPLAINED — that stays
  while the thread does (the big word still lands once). A mismatch keeps a slow red pulse.
- **Pull a pin out:** click a pin of a tied thread to take it out (the thread goes).
- The spool's line follows the hand only while no end is loose; the reading tag says what a click does now.
- Touch: a short buzz on MISMATCH (`navigator.vibrate`), where the device has one.

**The pen** (D-085):
- **A pen in the hand:** the cursor is the pen (nib at the pointer), not a crosshair; P or right-click puts it down.
- **The circle belongs to the paper:** drawn on the paper (rotates and moves with it, hidden under papers on top of
  it), traced by hand over ~0.3 s with a small overshoot, two passes of red pencil.
- **A short slip beside the entry, not a wall of options:** the correction slip opens as a card next to the
  circle: ENTRY (filled), PROOF and TRUE VALUE as short lists of what is relevant — the clerk's own threads from
  this entry first, then the papers and pages that bear on it (same attribute; the page that checks it) — with a
  "more…" row for the rest. Choosing both closes it; the CONTESTED stamp wakes (a glint), but is not put in the hand.
- Clicking another entry with the pen moves the circle (no stacking); the ✕ on the slip takes it off.

## Phase 2 — cases with more in them (D-086)
- **Typos in every entry that has a second paper to prove it:** name, number, date of birth (as before, with more
  kinds of slip: a dropped letter, a doubled letter, two letters swapped, a wrong vowel; digits swapped or one out; a
  day or a month numeral out), and now the permit's FROM / DISTRICT ("Corow" for the booklet's Corrow), TO /
  VISITING (a near miss of a real district: "Fenick" — the Map proves it), and a deed's seller and address against
  the registration. All CONTESTED with the true value from the other paper.
- **Forgeries** (`Doc.forgery`): the paper itself is false, proved against the permit's specimen in the Forms
  chapter (each permit's page now shows its specimen card: heading, band colour, emblem, seal).
  - *Crude* (from day 2, now and then, for a laugh): a permit drawn in crayon, a heading that says *VERY OFFICIAL
    RESIDENCE PERMIT*, a seal lettered *REAL*, a duck where the emblem should be, a beer-mat card from the Lamb and Flag.
  - *Careful* (from day 5): one letter wrong in the printed heading (*RESIDENSE*), the band a shade off its colour,
    the emblem of another permit, the seal lettered *SEAI* (the old forged seal, now one of these).
  - *Invisible to the eye* (phase 4): the loupe's microprint, the reagent's ink.
- **Booklets from nowhere:** a booklet whose District is not on the Map (plausible names: Westmoor, Corrowby,
  Saltmarsh, Upper Fennick, Kessford…), its number prefixed to match, from day 2; checked against the Map (Law 3).
  The Map page lists the seven districts plainly beside the drawing.

## Phase 3 — the booklet, the notices, the wall (D-087)
- **The Laws on one spread:** eight laws, four a page; each a red heading, one plain sentence, *not a fault* lines
  where an exception applies (married names, Fennick births by year, the boundary of 380), and small ⇄ chips for each
  clause in force that a thread can be tied to (the Map, the letters, the seal, written over, VOID, in date, not past
  its booklet, a lawful deed). No paging. The clauses the thread compares without a page (name against booklet) are
  the law's sentence, not cards of their own.
- **Notices in plain words:** what, where, until when, and what to do (*"Today and tomorrow: no one moves to or visits
  Fennick. A permit TO or VISITING Fennick: CONTEST it."*).
- **The office wall:** a notice board on the wall, bigger than the tally card. Each notice comes as a slip on the
  desk; drag it (or the circular, a memo, a note) up onto the board to pin it. Click the board to see what is pinned,
  large, and tie a thread from a notice there. Pinned things stay until their notice ends (a circular, its day).

## Phase 4 — instruments (D-088)
The early forgeries can be seen without help; later ones can't. A new instrument comes with a Stores circular and a
page under Law 5, and a fault the eye can't see, each answering only after the instrument has been used on the paper
(like the lamp and the violet bulb):
- **The loupe (day 9):** a lens that magnifies where it is held. A Hall permit's border is a line of microprint,
  *HALL OF RECORDS · ANSELBURY*; a forger's is a dotted line, or the words spelt wrong.
- **The reagent (day 20):** a dropper of Stores' reagent: a drop on an entry. Hall ink goes blue-black; a forger's
  ink (an entry washed out and written again) bleeds brown.

## Phase 5 — more requests, and trouble at the window (D-089)
- **More kinds of request:** the Dog Licence (from day 6): a breed not on the Board's list of dangerous dogs, and one
  dog a licence. (Comic, and checked against its page.)
- **Reactions more extreme**, and some people **do something**, picked by their temper and what was decided:
  - *The gun* (rare; once in Act II for certain): refused, a man takes out a revolver. **Pull the shutter** (fast),
    then **ring for the guard**; two Hall constables walk him out. Too slow, and he makes you stamp it (recorded,
    Scrutiny, shaken), or takes his papers and goes.
  - *Ink at the glass:* thrown at the window; the splash stays until wiped (it costs minutes).
  - *Snatched back:* the papers grabbed off the desk; ring and the porter brings them back, or let it go.
  - *A faint:* an old man goes down at the window; ring for the porter.
  - *A fist on the glass*, a torn permit, a man who will not leave until the guard is called.
  Consequences go through the sim (Standing, Scrutiny, fatigue, time) and are decided there (`Shift`), so tests and
  the headless clerk see them.
