# The Ledger of Ostrel

A 2D narrative deduction game: *Papers, Please*-style document inspection with the quiet dread of *Return of the Obra Dinn*. A widowed records clerk in the grey canal town of Ostrel is accidentally hired by the office that keeps the files of the Quieting, the fever years when his wife and children died. The paper says they died. Paper can be wrong.

Five acts across 36 in-game days, a playable epilogue, about 6–8 hours.

## Run

Requires Node 20+.

```bash
npm install
npm run assets:gen   # generate placeholder art & audio (first time only)
npm run dev          # http://localhost:5173
```

Dev builds include a debug overlay: **F1** info, **F2** jump to any scene/day, **F3** show the truth of the current case, **F4** cycle meters.

## Desktop

```bash
npm run desktop        # build, then open in an Electron window
npm run desktop:smoke  # build and check that the desktop build boots
```

## Build & test

```bash
npm run check        # content validation, typecheck, lint, unit + simulation tests
npm run test:e2e     # Playwright smoke tests + screenshots into screenshots/ (npx playwright install chromium first)
npm run test:sweep   # opt-in, ~18 min: every day, every scene, every case — no errors, every paper on screen
npm run build        # production build in dist/
```

`tests/unit/act5.test.ts` plays the whole game headlessly — Acts I–V and the epilogue — on every Act V route, their combination, and the fallback.

## Controls

Mouse, or keyboard: **SPACE** next petitioner · **TAB** the red thread (drag from one entry to another; on the cork board, from card to card or card to blank) · **P** the pen (circle the wrong entry; fill the pink slip) · **Q** question the petitioner about a mismatch · **1** SO RECORDED · **2** CONTESTED · **3** the Heron Seal (Act V) — hold to raise, release to slam, or **ENTER** · **O** Oske's tray · **L** the lamp (and, later, UV) · **N** notebook · **C** fold the focused paper by its corner (**[** / **]** move focus between papers) · **G** tidy · **B** rulebook · **T** terminal · **ESC** pause (the Clerk's Handbook is in the pause menu; at the desk ESC first puts down whatever is in hand, and saving waits until the shift is over). Gamepad: bumpers move between papers, Y folds. Keys can be remapped in Settings, which also has deduction (Standard / Gentle), tutorial hints (on/off/replay), text size, a high-legibility font, high contrast, pattern highlights, reduced motion and a relaxed or disabled shift timer.

## Art & audio

All art and audio are generated placeholders, registered in `assets/manifest.json`. Swap in final assets without touching code:

```bash
npm run assets:status
npm run assets:swap -- desk.surface path/to/final.png
npm run assets:swap -- --dir incoming/      # bulk, matched by file name
npm run assets:revert -- desk.surface
```

See `docs/ART_AUDIO.md`.

## Docs

`docs/GDD.md` (design) · `docs/STORY_BIBLE.md` · `docs/WORLD.md` · `docs/CHARACTERS.md` · `docs/SYSTEMS.md` · `docs/CONTENT_PIPELINE.md` · `docs/ART_AUDIO.md` · `docs/ROADMAP.md` · `docs/DECISIONS.md` · `docs/PROGRESS.md`
