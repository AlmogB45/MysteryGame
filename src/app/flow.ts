/**
 * Session lifecycle helpers shared by scenes: new game, resume from save, which scene a phase uses.
 */
import { services } from './services';
import { Game } from '../sim/game';
import type { FamilyConfig, GameState } from '../sim/state';
import type { SaveFile } from '../sim/save/save';
import { newSeed } from '../sim/rng/rng';
import { setTemplateContextProvider } from '../i18n/i18n';

export function startSession(game: Game): Game {
  services.session = game;
  setTemplateContextProvider(() => services.session?.templateContext() ?? null);
  return game;
}

export function newSession(family: FamilyConfig, seed: string = newSeed()): Game {
  return startSession(Game.newGame(services.content, seed, family));
}

export function sessionFromState(state: GameState): Game {
  return startSession(new Game(services.content, state));
}

export function resumeFromFile(file: SaveFile): Game {
  return sessionFromState(file.state);
}

/** The scene that hosts a given phase. */
export function sceneForPhase(state: GameState): string {
  switch (state.phase) {
    case 'prologue':
      return 'Cemetery';
    case 'morning':
      return 'Home';
    case 'shift':
      return 'Desk';
    case 'evening':
      return 'Evening';
    case 'resolution':
      return 'Infiltration';
    case 'reunion':
      return 'Reunion';
    case 'epilogue':
      return 'Epilogue';
    case 'credits':
      return 'Credits';
  }
}
