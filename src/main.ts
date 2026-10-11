/**
 * Entry point: services, Phaser game with integer-zoom viewport, scene registry, dev hooks.
 */
import Phaser from 'phaser';
import { services } from './app/services';
import { VIEW_W, VIEW_H, getZoom, setZoom, windowZoom } from './app/viewport';
import { BootScene } from './scenes/Boot';
import { TitleScene } from './scenes/Title';
import { ResumeScene, DevJumpScene } from './scenes/Router';
import { makeStub } from './scenes/Stub';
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
import { WallScene } from './scenes/Wall';
import { CollectionScene } from './scenes/Collection';
import { PauseScene, SaveLoadScene, SettingsScene, GameOverScene } from './scenes/Overlays';
import { newSession, sessionFromState } from './app/flow';
import { defaultFamily } from './sim/state';
import type { Manifest } from './assets/manifest';

const manifest = (await fetch('manifest.json').then((r) => r.json())) as Manifest;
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
  WallScene,
  CollectionScene,
  makeStub('Infiltration', 'bg.cart_yard', 'Reunion'),
  makeStub('Reunion', 'bg.seed_room', 'Epilogue'),
  makeStub('Epilogue', 'bg.epilogue_wall', 'Credits'),
  makeStub('Credits', 'bg.title', 'Title'),
  PauseScene,
  SaveLoadScene,
  SettingsScene,
  GameOverScene,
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
    },
  },
});

function onResize(): void {
  const z = windowZoom();
  if (z === getZoom() && game.scale.width === VIEW_W * z) return;
  game.scale.resize(VIEW_W * z, VIEW_H * z);
  setZoom(z);
}
window.addEventListener('resize', onResize);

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
    };
  }
}
if (__DEV_TOOLS__) {
  window.__ledger = {
    game,
    services,
    goto(scene, data) {
      for (const s of game.scene.getScenes(true)) if (s.scene.key !== 'Debug') game.scene.stop(s.scene.key);
      game.scene.start(scene, data);
    },
    newDebugSession(seed = 'DEVSEED1') {
      newSession(defaultFamily(), seed);
    },
    sessionFromState,
    activeScenes: () => game.scene.getScenes(true).map((s) => s.scene.key),
  };
}
