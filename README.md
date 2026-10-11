# The Ledger of Ostrel

A 2D narrative deduction game: *Papers, Please*-style document inspection with the quiet dread of *Return of the Obra Dinn*. A widowed records clerk in the grey canal town of Ostrel is accidentally hired by the office that keeps the files of the Quieting, the fever years when his wife and children died. The paper says they died.

## Run

Requires Node 20+.

```bash
npm install
npm run assets:gen   # generate placeholder art & audio (first time)
npm run dev          # http://localhost:5173
```

## Build & test

```bash
npm run check        # content validation, typecheck, lint, unit/simulation tests
npm run test:e2e     # Playwright smoke tests + screenshots (npx playwright install chromium first)
npm run build        # production build in dist/
```

## Art & audio

All art and audio are generated placeholders, registered in `assets/manifest.json`. Swap in final assets without touching code:

```bash
npm run assets:status
npm run assets:swap -- desk.surface path/to/final.png
```

See `docs/ART_AUDIO.md`.

## Docs

`docs/GDD.md` (design) · `docs/STORY_BIBLE.md` · `docs/WORLD.md` · `docs/CHARACTERS.md` · `docs/SYSTEMS.md` · `docs/CONTENT_PIPELINE.md` · `docs/ART_AUDIO.md` · `docs/ROADMAP.md` · `docs/DECISIONS.md` · `docs/PROGRESS.md`
