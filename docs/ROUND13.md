# Round 13 — what people say to the verdict, more kinds of people, a visit to the closed

Request (14.XII.2026): "match the comments made by the people to your decision whether to reject them or not,
make it a mix of hilarious, angry, sad, and neutral reactions. Also add more variety to the people and the way
that their requests can be rejected."

## 1. Reactions matched to the decision (D-072)
Before, a petitioner's parting line was drawn when the case was made, from the ruling alone: the same "Bless
you" whether the clerk had recorded a good permit or waved a forged one through, and the same indignation
whether the contest was right or not.

Now the line is chosen when the clerk acts (`reactionFor`, `src/sim/story/reactions.ts`, called from
`Shift.act`), from **what the decision amounts to on their side of the glass**:

| Outcome | When | The feel of it |
|---|---|---|
| `recorded` | a good permit recorded | thanks, relief, a joke |
| `waved-through` | a bad permit recorded anyway | relief that gives them away ("No questions? Lovely. I'll just — go. Now.") |
| `caught` | a fault contested | grumbling, resignation; often about *that* fault (`byFault`) |
| `contested-clean` | a good permit contested | indignation, disbelief ("I had that checked by three clerks and a priest.") |
| `trayed` | rightly sent to Oske's tray | fear of upstairs |
| `trayed-needless` | sent upstairs for nothing | bewilderment |

…in one of **four tones**: funny, angry, sad, neutral. Each personality leans (`tones:` weights in
`content/dialogue/personalities.yaml`: the indignant mostly angry, the chatty mostly funny, the grieving
mostly sad), and the outcome pulls too (a clean permit contested makes anyone angrier). The draw is
deterministic per save and case. The lines are in `content/dialogue/reactions.yaml`: every outcome × tone has
two or more lines (the loader checks), and eighteen faults have lines of their own. A personality's own
parting words still come now and then; story people and vignettes keep the lines written for them, and so
does a fault's own aftermath (`afterFault`, now stored as `petitioner.own`).

At the desk the tone shows in the ink: angry words darker and red with a small shake, sad ones greyer
(`Desk.say(text, aside, tone)`; `testSpeech()` for tests).

## 2. More kinds of people
Eight new personalities (15 in all), each with greetings, answers when questioned, parting words and a tone
leaning: **the comedian** (`joker`), **the self-important** (`pompous`: "Assistant Under-Inspector of Drains
for Hallow Junction"), **in mourning** (`grieving`), **suspicious of the Ledger** (`suspicious`), **pedantic**
(`pedant`: "Could you cite the clause?"), **rough and cheerful** (`docker`), **devout** (`devout`) and the
**earnest student** (`student`, 16–24).

## 3. A new way to go to the tray: a visit to the closed (`host-dead`, D-073)
From day 16 (`core.host`, a memo from Oske): a Visitation Permit names the host. Look the host up at the
terminal by name; if the Ledger has them **DECEASED, CLASS Q** (closed in the Quieting), the permit goes in the
Deputy Registrar's tray. That look-up is the Closing Act's own and costs no Scrutiny even under the day-9 memo
(`Shift.closingCheck`). The bearer, asked, says why ("He's my brother. The Ledger says he died in 372. He sends
me a card every winter, so."); it plants, from the window, the letters that the dead keep writing.

- Generator: a VP sent to the tray may be this fault (`PERMIT_ERROR_FROM_DAY['host-dead'] = 16`); the host is a
  closed person no one else in the Ledger shares a name with, and not a story character. A living host is never,
  by chance, given a closed name.
- Analyzer: `closedByName`, issue `host-dead` (category `hostDead`, REFER; never turned into SEAL by the Act IV
  memo, like closed numbers).
- Fairness bot (`tools/permit-player.ts`): looks the host up by name and trays it: 824/824 right and exact over six saves
  (after B-149: the bot had excused any district mismatch on the redrawn streets, not only Ostrel/Hallow Junction).

## 4. Text found by the sweep at A++, and the bot (B-144…B-150)
The round 12 sweep's remaining flags: the squash check now measures text against its size at the normal
setting (fitted text at A++ may shrink back toward, not under, 75% of that); the speech's first letter was cut
by a pixel; Hester Vane's statement was on a small slip at 55%; "Wren Bridge quarantine ward" squeezed into a
half-width field on the Remembrance File.

Tests: `tests/unit/round13.test.ts` (9).
