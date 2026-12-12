# ROUND 9 — the window in the office's own lore, a mechanic for every day, the Customs House after hours

> Written before (and kept up to date during) implementation. Where it conflicts with earlier docs
> (DESK_REDESIGN.md §13–14), this document wins. Decisions D-063… in DECISIONS.md.

## 0. The request

> Fix any clipping / texture bugs in the gameplay sections in the office. Fit the documents for the role
> you are playing lore-wise, and the checks you make… I want a more believable reason for people to
> provide faulty documents and why they need to be declined… a unique mechanic for each day, and some
> extremely unique mechanics when you begin to go "off-record"… puzzles that remind of an Escape Room,
> maybe an option to go to other rooms and browse there without getting detected… finished and polished.

A note on the lore: the protagonist does not work for a Ministry of Internal Affairs. He is a clerk of the
**Office of Closed Records**, a department of the Civic Ledger housed in the old Customs House on Tallow
Quay, Ostrel (WORLD.md §4). It is the one office that keeps the files of the Quieting, which is why the
secrets are here. Round 9 makes the everyday work at its window belong to that office.

## 1. Why the permits come to Closed Records: the Closing Act (374)

Before Round 9 the window processed four permits (residence, work, visitation, provision) with no reason
given for why a records office would see them. Now:

**The Closing Act, 374.** After the Quieting, the booklets of the 6,912 closed (the dead of 372–373, and
those the Ledger recorded dead) were never all handed in. They were sold at the Coalgate market, lent to
cousins, kept in drawers; a dead child's ration fed a family through the winter of 373; in a town with half
its school places empty a dead man's residence was worth a crown a week. So no permit to live, work, visit
or draw bread in Ostrel (or held on an Ostrel booklet) takes effect until it has been **entered** at the
Office of Closed Records: the only office that knows who is closed.

Permits are issued elsewhere (district offices, colliery boards, the Ministry of Provision). Closed
Records grants nothing; it enters what agrees and sends back what does not:

| Action | What it does in Anselbury |
|---|---|
| **SO RECORDED** | entered in the Ledger: law from that minute (the depot serves bread on it, the landlord may let the room). An entry is the truth until someone proves otherwise, and almost nobody does. |
| **CONTESTED** | back to the issuing office with the correction slip pinned to it: a slip of the pen is put right there in a day or two; anything worse is refused. The bearer goes home with nothing today. |
| **Oske's tray** | a Q, a closed number, the living recorded dead: Closed Records' own business. |

Said by Oske on day 1 (`oske.d1.intro`), and in the Handbook's Duties chapter as three pages to read
(`duty.closing`, `duty.stamps`, `duty.why`; `lore: true`, no CROSS-REFERENCE button).

**Why papers come wrong** (said by the bearer when QUESTIONed about the mismatch that shows the fault, or
when ASKed; `petitionerLines.motive` by generated fault, `afterFault` as they leave):

| Fault | Why, in Anselbury |
|---|---|
| a slip of the pen on the permit (name, number, a day, the letters) | the district offices lost a third of their clerks in the Quieting; a Fennick permit clerk writes forty a day |
| expired booklet / permit | renewals offices shut for the strike and the flood; a day off is a day's pay |
| someone else's permit | a cousin's came through first and the foreman doesn't read |
| someone else's photograph | a sister's booklet after a fire; a market booklet with your name written in |
| unsealed / false seal | the office "ran out of wax"; a seal costs a crown at the Coalgate market |
| a town on no map | the market's forger invents a town nobody can check |
| under sixteen for work | the family needs the wage; "the foreman said nobody checks" |
| a visit longer than fourteen days | fourteen days is not long enough to bury a mother |
| rations drawn in another district | Corrow's ration is said to be two ounces heavier; the home depot shuts at noon |
| FROM not the booklet's district | moved twice, the first never recorded |
| a booklet marked Q | "that Q's been on there since my wife went" — a relative in a closed file |
| **a closed number** (new) | a brother's booklet kept after 372, a market booklet "clean as a whistle", a number reissued by an office short of numbers |

**The closed number (new check, day 5).** Oske's memo (`oske.d5.intro`, rule `core.closed`): look up
every bearer's number at the terminal (one click: ON THE PAPERS). A number the Ledger has as someone
else's, DECEASED and CLASS Q, is a dead person's number in a living booklet: Oske's tray, not contested.
The terminal shows such a record as `CLOSED <date> · CLASS Q`. The look-up of a number on the papers is
the Act's own check, so it costs no Scrutiny even after the day-9 memo forbids Q queries (`Shift.closingCheck`);
looking a closed name up by itself still does. Generated as fault `closed-number` (Ostrel bearers only:
it was Ostrel that was closed), a REFER the Act IV seal memo does not touch. `tools/permit-player.ts`
makes the look-up: 553/553 permit cases right and EXACT.

## 2. A mechanic for every working day

★ = new in Round 9. Everything else already existed and is named here so the whole run reads as one list.

| Day | Date | Mechanic | What the player does |
|---|---|---|---|
| 1 | Mon 2.III | The two powers and the red thread | thread an entry to an entry; SO RECORDED / CONTESTED; Residence Permits |
| 2 | Tue | The Ledger search | Penhallow is in the Ledger twice: search by name; Work Permits (count the age) |
| 3 | Wed | The living recorded dead; the telephone | Mrs Coyle is "dead": the tray, not the stamp; Visitation Permits (count the days) |
| 4 | Thu | The lamp and the tube | a figure written over; order the ferry log by capsule; Provision Permits |
| 5 | Fri | ★ **The Closing Act** | look up every bearer's number; a closed number goes in the tray |
| 6 | Sat | The Coal Order | the first sanction: a page that bars by year of birth and district |
| 8 | Mon | The first Remembrance file | Mrs Marrow's Pela/Pella: a Q-9, a kindness against the rule; Oske rings within the minute |
| 9 | Tue | The memo; the false seal | Q queries forbidden and logged; seals against the Registry's two rings; the blotter under the lamp |
| 10 | Wed | Known hands | thread a signature to a specimen in the notebook; the Private Ledger begins |
| 11 | Thu | ★ **The power cut** | the strike reaches the Customs House: the desk is dark, read by the lamp's pool; the terminal is down until the generator, so the Closing Act check is made against the printed Closed List |
| 12 | Fri | Pim's empty chair | report him or protect him |
| 13 | Sat | Two memos | Remembrance season: memos that contradict; obey one |
| 15 | Mon | ★ **Under Oske's eye** | he stands at the door all morning: mistakes cost double, he says so, a Q query in his sight is noticed |
| 16 | Tue | The UV bulb | the heron in the paper |
| 17 | Wed | The map cabinet | the white space above the Rise |
| 18 | Thu | Songs as evidence | the collection book; the choir |
| 19 | Fri | Her hand | a misrouted seed requisition, matched to her letters |
| 20 | Sat | Remembrance Day | certificates for the bereaved at the counter, then the Wall |
| 22 | Mon | ★ **The census return** | the census drive: a Provision Permit's HOUSEHOLD must be the number the enumerator counted at the address |
| 23 | Tue | The chain | follow a pension slip to an office in a postal district that does not exist; the Murmur's deletion spree |
| 24 | Wed | Ward C | contest the Ledger with a nurse's statement (a lower source beats the Ledger) |
| 25 | Thu | The seal | Q files recorded at the counter, never to be opened |
| 26 | Fri | Sand | the Lottery list against the Selection roster |
| 27 | Sat | ★ **Mr Fell's stopwatch** | Mrs Wendle's replacement from Corrow times each case against a par; ticks and crosses go in his book |
| 29 | Mon | The family file | the Heron Register extract: alive |
| 30 | Tue | The mirror | the plaque photograph |
| 31 | Wed | The confrontation | ask / accuse / say nothing |
| 32 | Thu | The typewriter | the forgery begins |
| 33 | Fri | ★ **Two ledgers** | keep the desk while pocketing what the forgery needs (blank H-2s, Heronmark bond) when Mr Fell's back is turned |
| 34 | Sat | The Heron Seal at the counter | Bel Harrowgate asks for Teo |
| 36 | Mon | Four bells | the routes resolve |
| 37 | — | The Reunion Registry | match the dead below to the living above |

## 3. Off the record: the Customs House after hours

From the evening Pim is tubed (day 12), "Go back to the Customs House" opens **After Hours**
(`src/scenes/AfterHours.ts`, sim in `src/sim/night/`, content in `content/night/night.yaml`): the
Customs House in cutaway at night, three floors, and rooms to go into.

| Floor | Rooms |
|---|---|
| upper | Oske's office (locked; ROOM number on the door), the Map Room |
| ground | the Porter's Lodge (keys on a board, Arno Tibb's tea), the Public Hall, the Clerks' Room (his desk, Pim's empty desk), the Tube Room (Mrs Wendle's capsule book, the diverter) |
| basement | the Archive (the card catalogue: the existing scene), the Strongroom (Act V) |

**Unseen.** Time passes by what he does (walking, looking, opening, reading), not by the real clock: a
puzzle is thought about, not raced. The night porter, Arno Tibb, walks a fixed round with his lantern,
and later in the story Inspector Ashe sometimes walks it instead. One room before he arrives the clerk
hears him (footsteps, keys, light under the door). Rooms have somewhere to hide; the lamp reads what is
too dark to read, and light under a door brings the porter to it; some things are loud (a jammed drawer,
the tube's hiss, the strongroom's bolts). Caught by Arno: "Forgot your umbrella, sir?" — Scrutiny, and
the night is over. Caught by the grey coat: a great deal more Scrutiny.

**Escape-room puzzles** (each its own chain of clues across rooms; codes vary per save):

| From | Puzzle | Chain | What it gives |
|---|---|---|---|
| day 12 | **Pim's drawer** | a 3-wheel brass lock on Pim's desk; a note in his blotter ("my last capsule — they always come back"); Mrs Wendle's capsule book in the Tube Room (by lamp) gives the capsule number | Pim's carbon of the Lantern Row request, his list "61 under twelve — Ward C", a Saltmere transfer stub nobody signed |
| day 16 | **Oske's office** | the key board in the Porter's Lodge (only while Arno is on his round), the room number on Oske's door; inside, a 5-letter lock on his drawer; the photograph on his desk, turned over by lamp-light, names the girl | a Remembrance certificate for Liesl Oske, written and never sent, and a heavy key stamped S |
| day 17 | **The Map Room** | a plan-chest drawer that will not open (something behind it); the steel rule from his own desk reaches behind | Revision 7, before the Clean Edition: Ostrel Heights, the sanatorium, St. Wendel's |
| day 19 | **The diverter** | the Tube Room's three brass dials and the chart of depot codes (D/I … D/VIII; nine is missing, and the pattern gives it); send a capsule | next morning a capsule comes back to the desk on heron paper, with a quince blossom in it |
| day 32 | **The Strongroom** | the four bell-dials on the door (the rhyme: four bells, nine, one, none); the case inside opens to the S key (or the porter's spare, if Arno is out) | the Heron stamp, taken quietly (far less Scrutiny than lifting it from Oske's drawer by day) |

Night discoveries go up on the evening board like anything else he learns, and give extra routes to
facts the story already teaches (they never gate it: the soft gates of D-011 still hold).
