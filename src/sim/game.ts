/**
 * The `Game` facade: the only entry point scenes and tests use to drive the simulation.
 * Pure TypeScript (no Phaser). Holds the serializable state plus derived, regenerated data.
 */
import type { Content } from '../content/loader';
import { render, type TemplateContext } from '../content/template';
import { EventBus } from './bus';
import { buildTemplateContext } from './family/family';
import { createInitialState, type FamilyConfig, type GameState } from './state';
import { dayToDate, formatOfficial } from './calendar/calendar';

export const ACT_DAYS: { act: number; first: number; last: number }[] = [
  { act: 1, first: 1, last: 7 },
  { act: 2, first: 8, last: 15 },
  { act: 3, first: 16, last: 23 },
  { act: 4, first: 24, last: 31 },
  { act: 5, first: 32, last: 36 },
];
export const LAST_DAY = 36;
export const EPILOGUE_DAY = 37;

export function actForDay(day: number): number {
  if (day >= EPILOGUE_DAY) return 6;
  return ACT_DAYS.find((a) => day >= a.first && day <= a.last)?.act ?? 1;
}

export class Game {
  readonly bus = new EventBus();
  state: GameState;
  private ctxCache: { key: string; ctx: TemplateContext } | null = null;

  constructor(
    readonly content: Content,
    state: GameState,
  ) {
    this.state = state;
  }

  static newGame(content: Content, seed: string, family: FamilyConfig): Game {
    return new Game(content, createInitialState(seed, family));
  }

  get day(): number {
    return this.state.day;
  }

  get act(): number {
    return actForDay(this.state.day);
  }

  describeAct(s: GameState = this.state): string {
    const a = actForDay(s.day);
    const date = formatOfficial(dayToDate(Math.min(s.day, LAST_DAY)));
    return a >= 6 ? 'Epilogue' : `Act ${['I', 'II', 'III', 'IV', 'V'][a - 1]} · Day ${s.day} · ${date}`;
  }

  /** Template context for the player's family (cached; flags are live). */
  templateContext(vars?: Record<string, string | number>): TemplateContext {
    const key = JSON.stringify(this.state.family) + this.state.seed;
    if (!this.ctxCache || this.ctxCache.key !== key) {
      this.ctxCache = { key, ctx: buildTemplateContext(this.state.seed, this.state.family) };
    }
    return { ...this.ctxCache.ctx, flags: this.state.flags, vars };
  }

  /** Dev tools: move to a day and the phase matching a scene. Later milestones replay unlocks. */
  debugJumpToDay(day: number, scene: string): void {
    this.state.day = Math.max(1, Math.min(EPILOGUE_DAY, day));
    const phaseByScene: Record<string, GameState['phase']> = {
      Cemetery: 'prologue',
      Home: 'morning',
      Commute: 'morning',
      Desk: 'shift',
      Evening: 'evening',
      Pinboard: 'evening',
      Archive: 'evening',
      Infiltration: 'resolution',
      Reunion: 'reunion',
      Epilogue: 'epilogue',
      Credits: 'credits',
    };
    this.state.phase = phaseByScene[scene] ?? this.state.phase;
  }

  /** Render authored text with the family's names. */
  text(src: string, vars?: Record<string, string | number>): string {
    return render(src, this.templateContext(vars));
  }
}
