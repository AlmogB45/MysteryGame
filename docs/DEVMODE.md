# Developer mode (Round 11)

A way to reach any part of the game in seconds and test it, on a desktop or on the phone (the published build
included). Decision: D-068.

## Turning it on
- **Settings → Developer mode → On**, or
- **Tap the version number** in the bottom-right corner of the title screen **five times** (a phone has no
  F-keys). The title then reads `v0.1 · dev`.

A small red **DEV** badge sits in the top-left corner of every scene. Tap it (or press **F9**) for the panel.
Turn it off from the panel, Settings, or five more taps.

## JUMP
- **Prologue:** the family portrait, the cemetery, the memory, the title.
- **Day 1–37:** every day, coloured by act, Sundays marked `·S`. The line under the grid says what the day is
  for (the new case, tool or mechanic).
- **Go to:** Morning (the flat), Street (Coalgate and the kiosk), Desk, Evening, Board, Archive, After hours,
  The Wall (day 20), Forgery (32–35), Four bells (36), Epilogue (37), Credits. Buttons that don't exist on the
  chosen day are greyed out.
- **How:**
  - *Played through* (default): every day before the chosen one is played by a careful clerk
    (`src/sim/dev/autoplay.ts`, the same clerk the tests use). Every case is right, every call is answered,
    the archive is read and the board is filled in, so the tools, notes, knowledge and story are where a
    player would have them. The whole game plays through in about a tenth of a second.
    *Board filled in* can be turned off, to test the board with the notes still to piece together.
  - *Fresh jump:* only the day's tools are unlocked (the old F2 jumper's behaviour).
  - *Same seed / New seed:* keep the current game's seed, or roll a new one. The family is kept from the
    current game.

A jump replaces the current game. Save first if it matters.

## NOW (the game in progress)
- **Desk:** *Do this case right* (the correct stamp, slip and all, comes down as usual); *Show the answers*
  (the right action, the slip and every fault, over the desk); *Clock +1 hour*; *End the shift*.
- **Day:** *Next morning* (the rest of today is played out, then the night); *This evening*.
- **Meters:** Scrutiny 0 or 85, Money +50, Fatigue 0, Health 100, Standing +20.
- **Story:** *Fill the board now* (every sentence whose answers he knows); *Open known archive codes*;
  *Every tool*.
- **Hints:** tutorial hints on or off; show every lesson again.
- A status line: day, act, phase, seed, frame rate, scenes, meters, notes and flags.

## Notes
- Developer mode only adds the badge and its panel; with it off, nothing in the game changes.
- In dev builds (`npm run dev`) the older keys still work: F1 the debug line, F2 the old jumper, F3 the
  answers, F4 meter presets.
- Tests: `tests/unit/devmode.test.ts` (the fast-forward reaches mornings, evenings and the epilogue),
  `tests/e2e/round11.spec.ts` (the badge, a jump to day 20's evening played through).
