import { describe, it, expect } from 'vitest';
import { buildContent } from '../../src/content/loader';
import { nodeContentFiles } from '../../tools/node-content';
import { Game } from '../../src/sim/game';
import { defaultFamily } from '../../src/sim/state';
import { fastForward } from '../../src/sim/dev/autoplay';

/** Developer mode (docs/DEVMODE.md): a careful clerk plays the game forward to any day. */
const content = buildContent(nodeContentFiles());

describe('developer mode: fast-forward', () => {
  it('stops at a morning with everything a careful player would have', () => {
    const g = Game.newGame(content, 'DEVFF1', defaultFamily());
    fastForward(g, 13, 'morning');
    expect(g.day).toBe(13);
    expect(g.state.phase).toBe('morning');
    // Pim is gone; the archive is open; the board has notes.
    expect(g.hasTool('archive')).toBe(true);
    expect(g.state.notebook.length).toBeGreaterThan(5);
    expect(g.gameOver()).toBeNull();
  });

  it('stops at an evening with that day’s shift played', () => {
    const g = Game.newGame(content, 'DEVFF2', defaultFamily());
    fastForward(g, 20, 'evening');
    expect(g.day).toBe(20);
    expect(g.state.phase).toBe('evening');
    expect(g.state.history.some((h) => h.day === 20)).toBe(true);
  });

  it('reaches four bells, and the epilogue', () => {
    const g = Game.newGame(content, 'DEVFF3', defaultFamily());
    const t0 = performance.now();
    fastForward(g, 37);
    expect(g.state.flags.epilogue).toBeTruthy();
    expect(g.day).toBe(37);
    // Quick enough to wait for on a phone (a desktop CPU here; the phone is a few times slower).
    expect(performance.now() - t0).toBeLessThan(8000);
  });
});
