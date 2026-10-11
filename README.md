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
npm run build        # production build in dist/
```

`tests/unit/act5.test.ts` plays the whole game headlessly — Acts I–V and the epilogue — on every Act V route, their combination, and the fallback.

## Controls

Mouse, or keyboard: **SPACE** next petitioner · **TAB** inspect (click two entries — or the face and the photo — to check them) · **Q** question the petitioner about a discrepancy · **1–5** pick up a stamp, then click the request form or press **ENTER** · **F** fold the paper under the cursor (or click its dog-eared corner, or right-click) · **G** tidy the desk · **B** rulebook · **T** terminal · **M** magnifier · **U** UV lamp · **N** note a paper · **ESC** pause (the Clerk's Handbook is in the pause menu). Keys can be remapped in Settings, which also has tutorial hints (on/off/replay), text size, a high-legibility font, high contrast, pattern highlights, reduced motion and a relaxed or disabled shift timer.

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
