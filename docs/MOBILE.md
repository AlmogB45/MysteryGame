# Mobile — iPhone and iPad (Round 10)

The game plays on a phone or a tablet held sideways, in Safari or as a home-screen app. Targets the
maintainer tests on: **iPhone 14 Pro Max** (932×430 pt sideways, 3× Retina) and **iPad Air 11" (M2)**
(1180×820 pt, 2×). Decision: D-067.

## 1. What changes on a touch screen

| Area | Desktop | Touch screen |
|---|---|---|
| Canvas resolution | Integer zoom of the window in CSS pixels (D-002) | Integer zoom in **device** pixels, capped at 3: both targets draw at 1920×1080 and CSS-scale it to the screen (`windowZoom`, `src/app/viewport.ts`). Before, a 640×360 canvas was stretched 3.8× and every letter was soft |
| Looking closer | — | **Two fingers pinch** the canvas up to 3× and drag it about; one finger goes on playing on the enlarged canvas. A **1×** button (top left) or pinching back out shows the whole screen (`src/app/touchZoom.ts`) |
| Text size | A (1.0) by default | A phone (short side < 500 pt) starts at **A++ (1.3)**; an iPad at A. Either can be changed in Settings |
| Keys | Labels name their key: LAMP (L), COMPARE (TAB) | No key named anywhere: labels, the stamp plates, tutorials, case hints. Tutorials say *tap*, and "press L twice" reads "tap LAMP twice" (`keyed`, `keyHint`, `src/ui/keys.ts`) |
| ESC / right-click | Cancels a held stamp, thread or overlay | The ☰ button in the corner (desk, rooms) does the same |
| Typing | Into the canvas field | The soft keyboard types into a **bar across the top of the screen**, above the keyboard (which covers half a sideways phone); the game's field follows as you type (`#soft-input`, `src/ui/widgets.ts`) |
| Lock wheels (after hours) | ▲/▼, mouse wheel, typing | Also: drag a wheel's face up or down, or tap its upper or lower half |
| Lists (board, Handbook, Murmur) | Wheel | Drag a finger up or down (since Round 6) |

The first time papers come to the window on a touch screen, a note says how to pinch.

### How the pinch works
The zoom is a CSS transform on the canvas, so every scene and overlay gets it without knowing. Phaser maps
touches through the canvas's on-screen box (`getBoundingClientRect`, transform included), so after each change
`TouchZoom` updates the Scale Manager's bounds and taps land where they look. A second finger's touches are
prevented in the capture phase (Phaser skips prevented events); the first finger's touch, already begun, is
cancelled as if lifted far off the canvas, so a pinch never clicks a button, drops a paper or slams a held
stamp (the desk lowers it again: `Desk.lowerStamp`). The pointer's position is put back afterwards, so a
stamp or thread following the finger doesn't jump.

## 2. Playing it on the phone

**Home-screen app (best):** in Safari, Share → *Add to Home Screen*. The game then opens full screen with no
Safari bars (`app.webmanifest`, `apple-mobile-web-app-capable`), with its own icon (`assets/icons/`, drawn by
`npx tsx tools/make-icons.ts`). Saves live in that app's own storage, which iOS keeps (Safari's
website storage can be cleared after weeks without a visit).

**In Safari:** works the same with Safari's bars taking a little height.

**Full screen** (Round 12, `src/app/fullscreen.ts`, D-070): a *Full screen* button on the title screen (top
right), in the pause menu and in Settings. It puts the whole page full screen where the browser can: an iPad, a
desktop, Android, the desktop app. iPhone Safari cannot put a web page full screen at all (Apple allows it only
for video), so there the button shows a three-step card: Share → *Add to Home Screen* → open the game from its
icon. Opened from the home screen the game is already full screen: the title has no button and the pause
menu says *Full screen (app)*. (Rounds 10–11 asked for full screen on the first tap; that is gone.)

**Hold it sideways.** Upright, a card asks you to turn the phone.

### Serving it to the phone
| Command | What |
|---|---|
| `npm run mobile` | The dev server on every network interface (`vite --host`): open `http://<this PC's address>:5173` on a phone on the same Wi-Fi. Edits reload on the phone |
| `npm run mobile:preview` | Builds, then serves the production build the same way on port 4173 (no debug tools; closest to a release) |

From outside the home network, see §4.

## 3. Testing it

| Test | What it proves |
|---|---|
| `tests/e2e/mobile.spec.ts` (WebKit, Safari's engine, with touch) | iPhone 14 Pro Max sideways: canvas 1920×1080 at full height, text at A++, no key named on the desk, the bell / COMPARE / two entries by **taps** make a thread. iPad: the terminal's field opens the soft-keyboard bar at the top, typing reaches the game, Enter closes it |
| `tests/e2e/mobile-pinch.spec.ts` (Chromium as the same iPhone, real two-finger touches) | A pinch zooms past 2× about the fingers and rings nothing; a tap on the zoomed bell rings it; 1× and pinching out reset; a pinch begun on a paper neither drags it nor drops the thread end held |
| `tests/unit/mobile.test.ts` | Every tutorial page, step and case hint reads right on a touch screen (no key, no empty brackets, no dangling commas, "tap"); the zoom both devices get |
| `npx tsx tools/mobile-tour.ts [url]` | With `npm run dev` running: screenshots the whole screen as an iPhone and an iPad in WebKit, scene by scene, into `screenshots/mobile/` |

Emulation is not the device: the frame rate, Safari's bars, the real soft keyboard and the feel of the
fingers are checked on the phone itself.

## 4. Away from home: GitHub Pages

**https://almogb45.github.io/MysteryGame/** — the production build (no debug tools), served by GitHub Pages
from the `gh-pages` branch, which holds nothing but the latest build. `npm run deploy:pages`
(`tools/deploy-pages.mjs`) builds and replaces it; Pages has it live a minute or two later. The repository was
made public for this at the maintainer's request (13.XII.2026: Pages needs a public repository on a free
account). A GitHub Action was the first plan, but the gh login has no `workflow` scope; the branch needs none.
Pushing stays the maintainer's call: CLAUDE.md's rule (commit locally, never push) still holds unless they ask
for a push or a deploy. Open the address in Safari and *Add to Home Screen*; after a deploy, close and reopen
the app (or reload). Saves stay in that address's storage on the device, so they survive updates.
