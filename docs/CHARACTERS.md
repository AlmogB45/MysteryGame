# CHARACTERS

> Content ids in brackets (`[oske]`) are the keys used in `content/characters/`.
> The protagonist and his family are **player-named**; refer to them only through tokens (`{protagonist}`, `{spouse}`, `{child1}` …). See `CONTENT_PIPELINE.md`.

## The family (player-named)

### The protagonist `[protagonist]` — token `{protagonist}`
Mid-forties records clerk. Officially a widower since the Quieting. Lives alone at 14 Cinder Lane, flat 3. Reads his wife's old letters at night by the lamp; she used to call him **"Moth"** for it ("my moth, always at the lamp"). Methodical, quiet, not brave, but stubborn about facts. Before the Quieting he was a junior clerk in the Ostrel Ledger Office; afterwards he could not bear the building and took casual work at the canal locks. At the start of the game he has applied for "a dull post, Grade IV clerk, Provision Records". A misfiled form routes him to the Office of Closed Records.
He is himself recorded **dead** in the Heron Register (died "of the fever, 30.XI.372, Ostrel"). His name is engraved on the **Memorial Plaque in Orchard Square**, Upper Ostrel.

### The wife `[spouse]` — token `{spouse}`
Alive in Upper Ostrel, works in the Garden's seed-room and teaches the little ones letters. In the Heron Register she is recorded under her own name (the Heron Office kept given names to keep the children calm) but under her **maiden surname**, with her husband "deceased". Her habits, from the letters, are the reference samples the player will use:
- She **crosses her sevens** (7) and loops the tail of her g.
- She **writes dates out in words** ("the second of March") instead of figures.
- She signs with her initial and a small drawn **moth** instead of a full stop.
- She calls him **Moth**.
Recognizing her hand on an Upper Ostrel seed requisition (Act 3) is the love-story moment.

### The children `[child1..3]` — tokens `{child1}`, `{child2}`, `{child3}`
One to three, chosen by the player. All classified **F0** (fever-resistant) in 372 and selected. Young then (the eldest about eight, the youngest a baby), teenagers or young adults now. They barely remember their father. The **eldest** (`{child1}`) is the emotional centre of the late game: works as a runner for the Heron Office, has questioned the curfew, and has been leaving flowers at the memorial plaque bearing their father's name every Remembrance Day.

## The office

### Deputy Registrar Halvard Oske `[oske]`
Sixty, kind, tired, almost fatherly. Smokes Old Ferrier, keeps a tin of boiled sweets for petitioners' children (there are few). Signed the false casualty lists in 372 believing it saved the country's future, and he still half believes it. Has protected the secret for fifteen years.
- **Day 1:** realizes the protagonist was never vetted. Cannot dismiss him without creating a record of *why*. Keeps him close with narrow instructions.
- **Act 2:** his warmth cools when a correction touches a Remembrance file. New memos appear in his hand.
- **Late reveal:** his own wife **Marit** and daughter **Liesl Oske** (F0) were selected. He chose to stay below and sign. Liesl's name is on the Memorial Wall (Panel 7, Row 32), and he walks past it every morning. The Crimson clearance code is that panel and row: **0732**.
- **Act 4:** the protagonist's own death record (Heron Register) is signed in Oske's hand.
- **Fate (ending variable):** exposed / redeemed / chooses to help.
Speech: soft, formal, uses "lad" once in Act 1 and never again.

### Pim Aldercott `[pim]` — the colleague who asks questions
Twenty-six, clever, chatty, keen, left-handed (smudged ink). Rare: one of the few young adults in Ostrel, because he was in Corrow during the Quieting. Asks the questions the protagonist is afraid to. In Act 2 he is **transferred** ("tubed") with a day's notice to "Saltmere Port Registry". His desk blotter, left behind, carries the impression of his notes, including how he remembers the Amber code.
Optional side mystery: he was actually sent **up the hill** to work in the Heron Office (they needed clerks who already knew too much). In Act 4–5 a form arrives with his left-handed smudge on it. If the player found him, he becomes an inside ally.

### Mother Ilse Brannock `[brannock]` — the old archivist
Eighty-one, nearly blind, has kept the basement archive of the Customs House since before the Ledger was typed. Speaks in catalogue numbers. Never hands over a code; drops filing conventions instead ("Crimson changes when the Deputy grieves, child. He grieves on the Wall."). Teaches the player to falsify the access log ("log hand") in Act 4. If gates fail, she is the "assist" who lays out what the player missed.

### Inspector Corwin Ashe `[ashe]` — the man in the grey coat
Bureau of Public Order. Appears on the commute when Scrutiny is high. Polite. Never threatens; asks after your health. Conducts desk searches. Can be the agent of game-over (reassignment, arrest).

## The town

### Dorran Fisk `[fisk]` — the cart driver
Sixty-eight. Has driven the dawn supply cart up the Rise Road every day for fifteen years: coal, bread, linen up; nothing down. Not allowed past the green gate; hands the cart to Heron wardens at Gate Nine. His daughter **Nell Fisk** (F0, age 9 in 372) is recorded dead in the St. Ide's fire. He has seen her across the yard at Gate Nine, grown up, and said nothing for fifteen years. Becomes the Cart Route ally if the player finds Nell's Heron record and brings him proof.

### Wynn Harrowgate `[wynn]` and Teo Harrowgate `[teo]` — the neighbors
Wynn, a widow across the landing, lost her husband to the fever and her daughter **Bel** to the Selection (recorded dead). Her surviving son **Teo** (17, F3, a grey cough) was not selected. Optional found-family thread: the player can share coal, buy Teo's linctus, help Teo get a Provision exemption. If Bel is found, Wynn becomes an ally (she sews; she can make a warden's coat for the Cart Route).

### Osmund Tale `[tale]` — the choir leader
Leads the Widowers' Choir of St. Ives-by-the-Canal. Collects Garden songs in a notebook of a hundred and forty verses, "before they're lost". Believes they are folk memory. Gives the player songs as collectibles and, crucially, older variants with details that match real places. Ally for the Exposure Route: the choir can sing a song in public on the night of the leak.

### Moderator Sefa Quill `[quill]` — the censor
Thirty-four, works the Murmur Moderation Desk in Corrow. Appears as the signature on deletion notices ("Removed for public calm — S.Q."). Diligent, unhappy, keeps a private file of everything she deletes because "someone should". If the player's leaks are careful and they don't get her disciplined, she becomes an Exposure ally on the night of the Assembly Address (5.IV.388), when she is alone at the desk.

### Petitioners (recurring)
| Id | Name | District | Thread |
|---|---|---|---|
| `[marrow]` | Edda Marrow | Ostrel | Asks to correct the spelling of her daughter Pella's death record. The correction that touches a Remembrance file (Act 2). |
| `[penhallow]` | Aurel Penhallow | Kessmoor/Ostrel | The man listed in two districts (Act 1). |
| `[coyle]` | Ruth Coyle | Fennick | Recorded dead in error after a sanatorium mix-up (Act 1). |
| `[rook]` | Bastian Rook | Saltmere | A drowned ferryman whose death was backdated (Act 1). |
| `[signalman]` | Abel Garrity | Hallow Junction | Signalman on duty the night of the 6:10. "It was never in the yard book." (Act 4) |
| `[nurse]` | Hester Vane | Varrow | Former St. Ide's nurse, now in a Varrow mill. Remembers children being carried out *before* the fire. (Act 4) |
| `[gravedigger]` | Lorne Babb | Ostrel | Dug the lottery graves. Some were filled with sand. (Act 4) |
| `[bridgekeeper]` | Mabry Toll | Ostrel | Kept Wren Bridge. Was paid to close it the day before the fever reached it. (Act 4) |
| `[fennick_farmer]` | Joss Harrow | Fennick | Sells March apples. Buys them from "a lorry with a heron on the tailgate". (Act 3) |

## Upper Ostrel (seen through paper)
- **Warden Ysolde Carrow** `[warden]` — head of the Heron Office. Her signature validates transfer orders. The forgery target in Act 5.
- **Marit Oske** and **Liesl Oske** — Oske's wife and daughter.
- **Nell Fisk** — the cart driver's daughter, now 24, runs the Gate Nine linen store.
- **Bel Harrowgate** — Wynn's daughter, 21, apprentice in the orchards.
- **Pella Marrow** — Edda's daughter, 23, sings in the Garden choir.
