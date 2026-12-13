/**
 * Entry point: services, Phaser game with integer-zoom viewport, scene registry, dev hooks.
 */
import Phaser from 'phaser';
import { services } from './app/services';
import { VIEW_W, VIEW_H, getZoom, setZoom, windowZoom, isTouchDevice } from './app/viewport';
import { TouchZoom } from './app/touchZoom';
import { BootScene } from './scenes/Boot';
import { TitleScene } from './scenes/Title';
import { ResumeScene, DevJumpScene } from './scenes/Router';
import { DebugOverlay } from './debug/DebugOverlay';
import { FamilyPortraitScene } from './scenes/FamilyPortrait';
import { CemeteryScene } from './scenes/Cemetery';
import { DeskScene } from './scenes/Desk';
import { HomeScene } from './scenes/Home';
import { CommuteScene } from './scenes/Commute';
import { EveningScene } from './scenes/Evening';
import { MurmurScene } from './scenes/Murmur';
import { PinboardScene } from './scenes/Pinboard';
import { ArchiveScene } from './scenes/Archive';
import { AfterHoursScene } from './scenes/AfterHours';
import { WallScene } from './scenes/Wall';
import { CollectionScene } from './scenes/Collection';
import { PlanScene, PlanDialogueScene } from './scenes/Plan';
import { ForgeryScene } from './scenes/Forgery';
import { InfiltrationScene, ReunionScene, EpilogueScene, CreditsScene } from './scenes/Ending';
import { PauseScene, SaveLoadScene, SettingsScene, GameOverScene } from './scenes/Overlays';
import { HandbookScene } from './scenes/Handbook';
import { PrologueScene } from './scenes/Prologue';
import { DevScene } from './scenes/Dev';
import { newSession, sessionFromState } from './app/flow';
import { defaultFamily } from './sim/state';
import type { Manifest } from './assets/manifest';
import { disableLigatures } from './ui/fonts';

disableLigatures(Phaser.GameObjects.TextStyle);

/** XHR rather than fetch: it also works from file:// (the desktop build). */
function loadJson<T>(url: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('GET', url);
    xhr.onload = () => (xhr.status === 0 || (xhr.status >= 200 && xhr.status < 300) ? resolve(JSON.parse(xhr.responseText) as T) : reject(new Error(`${url}: ${xhr.status}`)));
    xhr.onerror = () => reject(new Error(`${url}: network error`));
    xhr.send();
  });
}
const manifest = await loadJson<Manifest>('manifest.json');
services.init(manifest);

const z0 = windowZoom();
setZoom(z0);

const scenes: Phaser.Types.Scenes.SceneType[] = [
  BootScene,
  TitleScene,
  ResumeScene,
  DevJumpScene,
  FamilyPortraitScene,
  CemeteryScene,
  HomeScene,
  CommuteScene,
  DeskScene,
  EveningScene,
  MurmurScene,
  PinboardScene,
  ArchiveScene,
  AfterHoursScene,
  WallScene,
  CollectionScene,
  PlanScene,
  PlanDialogueScene,
  ForgeryScene,
  InfiltrationScene,
  ReunionScene,
  EpilogueScene,
  CreditsScene,
  PauseScene,
  SaveLoadScene,
  SettingsScene,
  HandbookScene,
  PrologueScene,
  GameOverScene,
  DevScene,
];
if (__DEV_TOOLS__) scenes.push(DebugOverlay);

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: VIEW_W * z0,
  height: VIEW_H * z0,
  backgroundColor: '#000000',
  pixelArt: true,
  roundPixels: true,
  scale: { mode: Phaser.Scale.NONE },
  audio: { disableWebAudio: false },
  input: { keyboard: { capture: [9, 32] } },
  scene: scenes,
  callbacks: {
    postBoot: (g) => {
      if (__DEV_TOOLS__) g.scene.start('Debug');
      // Developer mode (docs/DEVMODE.md): its badge over every scene, on and off with the setting.
      const devMode = (on: boolean) => {
        const running = g.scene.isActive('Dev');
        if (on && !running) g.scene.start('Dev');
        else if (!on && running) g.scene.stop('Dev');
      };
      devMode(services.settings.devMode);
      services.onSettings((s) => devMode(s.devMode));
    },
  },
});

/**
 * The canvas keeps its integer zoom (crisp pixels), and is then scaled by CSS to fit the window when it
 * doesn't fit — or, on a touch screen, to fill it. On a touch screen the zoom counts device pixels
 * (`windowZoom`), so an iPhone draws the desk at 1920×1080 and shows it at its own 3× density.
 * Phaser maps the pointer through the canvas's on-screen size, so taps land where they look.
 */
function fitCanvas(): void {
  const canvas = game.canvas;
  if (!canvas) return;
  const z = getZoom();
  const s = Math.min(window.innerWidth / (VIEW_W * z), window.innerHeight / (VIEW_H * z));
  const scale = s < 1 || isTouchDevice() ? s : 1;
  canvas.style.width = `${Math.floor(VIEW_W * z * scale)}px`;
  canvas.style.height = `${Math.floor(VIEW_H * z * scale)}px`;
  game.scale.refresh();
}

/** Two fingers look closer (src/app/touchZoom.ts); touch screens only. */
const touchZoom = isTouchDevice() ? new TouchZoom(game) : null;

let lastSize = `${window.innerWidth}x${window.innerHeight}`;
function onResize(): void {
  // iOS can leave the page scrolled after its keyboard closes: the game would sit off-centre.
  if (window.scrollX || window.scrollY) window.scrollTo(0, 0);
  // A pinch zoom is kept unless the screen really changed (the first tap's full-screen request calls here too).
  const size = `${window.innerWidth}x${window.innerHeight}`;
  if (size !== lastSize) touchZoom?.reset();
  lastSize = size;
  const z = windowZoom();
  if (z !== getZoom() || game.scale.width !== VIEW_W * z) {
    game.scale.resize(VIEW_W * z, VIEW_H * z);
    setZoom(z);
  }
  fitCanvas();
}
window.addEventListener('resize', onResize);
window.addEventListener('orientationchange', () => setTimeout(onResize, 300));
game.events.once('ready', fitCanvas);

// Phones: the first tap asks for the whole screen, sideways (Android honours both; iOS ignores them).
if (isTouchDevice()) {
  const goFull = () => {
    window.removeEventListener('pointerup', goFull);
    const el = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => void };
    try {
      const p = el.requestFullscreen?.() ?? el.webkitRequestFullscreen?.();
      void Promise.resolve(p)
        .then(() => (screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> }).lock?.('landscape'))
        .catch(() => undefined)
        .finally(() => setTimeout(onResize, 300));
    } catch {
      /* not allowed here */
    }
  };
  window.addEventListener('pointerup', goFull);
}

// Dev / test hooks (Playwright drives these).
declare global {
  interface Window {
    __ledger?: {
      game: Phaser.Game;
      services: typeof services;
      goto(scene: string, data?: object): void;
      newDebugSession(seed?: string): void;
      sessionFromState: typeof sessionFromState;
      activeScenes(): string[];
      touchZoom: TouchZoom | null;
    };
  }
}
if (__DEV_TOOLS__) {
  window.__ledger = {
    game,
    services,
    goto(scene, data) {
      for (const s of game.scene.getScenes(true)) if (s.scene.key !== 'Debug') game.scene.stop(s.scene.key);
      game.scene.start(scene, data ?? {});
    },
    newDebugSession(seed = 'DEVSEED1') {
      newSession(defaultFamily(), seed);
    },
    sessionFromState,
    activeScenes: () => game.scene.getScenes(true).map((s) => s.scene.key),
    touchZoom,
  };
}
