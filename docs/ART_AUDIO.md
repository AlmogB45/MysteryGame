# ART & AUDIO — style guide, manifest, swap workflow

## 1. Style guide

- **Internal resolution 640×360**, integer-scaled, letterboxed (black bars). All art is authored at 1× for this resolution; never draw at fractional sizes.
- **Pixel art** with nearest-neighbour filtering. Text is rendered crisp at native resolution (see DECISIONS D-002).
- **Ostrel palette** (sepia, soot, faded ink, tired green): see `src/ui/palette.ts` (single source of truth; the placeholder generator imports the same file).
  - paper `#d8ccb0`, paper-shadow `#b8a888`, ink `#2a2e3a`, ink-blue `#3b4a6b`, soot `#3a3836`, soot-dark `#1e1d1c`, brick `#6b4a3a`, tired-green `#5e6b52`, lamp `#d9b46a`, stamp-red `#9a3b32`, stamp-blue `#3b5a8a`.
- **Upper Ostrel palette** (only on documents/photographs until late game): grass `#5fa043`, gold `#e6b83a`, quince `#d9d26a`, sky `#8cc6e8`, verdigris ink `#2f6b5a`.
- **Cemetery**: cold greys `#5a6068`, `#868c94`, rain `#a8b0b8`. The family-portrait sepia collapses to these on the cut.
- **Juice**: stamp thunk (2px shake, ink spread), paper rustle on drag, terminal clicks, tube whoosh, clock tick, shift bell. Subtle. *Reduced motion* disables shake.

## 2. Asset manifest

`assets/manifest.json` is the **single registry of every art and audio asset**. Entry:

```json
{
  "key": "desk.surface",
  "kind": "image",            // image | spritesheet | audio
  "file": "img/desk_surface.png",
  "width": 640, "height": 216,  // images/spritesheets: exact pixel size required
  "frameWidth": 0, "frameHeight": 0, // spritesheets only
  "audio": { "loop": false, "category": "sfx" }, // audio only; files are .wav/.ogg/.mp3
  "status": "placeholder",     // placeholder | final
  "notes": "Desk surface below the booth; documents are dropped on it."
}
```

- Runtime (`src/scenes/Boot.ts` + `src/assets/manifest.ts`) loads `assets/final/<file>` if `status === "final"`, else `assets/placeholder/<file>`.
- The placeholder generator (`tools/gen-assets.ts`) writes every entry's placeholder at exactly the declared size. **It never touches `assets/final/`.**
- Code refers to assets **only by key**. Never by path.

## 3. Swap workflow (for a future Claude session or a human artist)

To replace a placeholder with final art/audio:

1. `npm run assets:status` — lists every key, its size/format, and whether it's placeholder or final.
2. Put the new file anywhere in the repo (e.g. `incoming/desk_surface.png`).
3. `npm run assets:swap -- desk.surface incoming/desk_surface.png`
   - Validates: file type matches `kind`; PNG dimensions equal `width×height` (spritesheets: equal *and* divisible into the frame grid); audio is WAV/OGG/MP3 (WAV header sample rate/channels checked).
   - On success copies it to `assets/final/<file>` (same relative path, extension may change for audio) and sets `"status": "final"` in the manifest.
   - On failure prints exactly what differs and changes nothing.
4. `npm run dev` and look; `npm run test:e2e` re-captures screenshots into `screenshots/`.
5. Commit `assets/final/...` and `assets/manifest.json` together.
6. To undo: `npm run assets:revert -- desk.surface` (status back to placeholder; the final file is kept on disk unless `--delete`).

**Bulk swap:** `npm run assets:swap -- --dir incoming/` matches files to keys by the manifest's file name (e.g. `incoming/img/desk_surface.png` → `desk.surface`).

**Changing an asset's intended size** is a design change: edit the entry's `width/height` in the manifest, re-run `npm run assets:gen`, and check every scene that uses the key (search for the key string).

## 4. Asset list

The authoritative list is `assets/manifest.json` (generated sizes, notes). `npm run assets:status` prints it as a table. Main groups:
- `bg.*` — full-screen backgrounds (640×360): title, portrait, cemetery, home morning/night, street (commute), wall, archive, upper ostrel views, reunion.
- `desk.*` — booth (640×144), desk surface (640×216), trays, tool icons, stamps, stamp marks.
- `doc.*` — paper textures per document family (sizes per form).
- `portrait.*` — petitioner face parts spritesheets (composited at runtime).
- `ui.*` — buttons, panels, cards, pins, string, icons.
- `fx.*` — rain, ink spread, lantern.
- `audio.music.*` — garden motif (music box), low strings ambience, radio.
- `audio.sfx.*` — stamp, paper, typewriter, terminal, tube, phone, bell, clock, rain, footsteps, door, kiosk.

## 5. Audio

Categories: `music`, `ambience`, `sfx`, `ui`, `radio`. Each has a volume in Settings plus master. The **Garden motif** (a music-box melody) is the musical identity: it plays on the Family Portrait screen, winds down on the cemetery cut, returns broken on the radio in Act 3, and whole at the reunion. Placeholder audio is synthesized offline by `tools/gen-assets.ts` (sine/noise synthesis → 22.05 kHz mono WAV).
