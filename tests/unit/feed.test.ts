import { describe, expect, it } from 'vitest';
import { buildContent } from '../../src/content/loader';
import { contentFiles } from '../../src/content/sources';
import { Game } from '../../src/sim/game';
import { defaultFamily } from '../../src/sim/state';
import { TOMBSTONE } from '../../src/sim/feed/feed';

const content = buildContent(contentFiles());
const game = (seed = 'FEED') => Game.newGame(content, seed, defaultFamily());

describe('the Murmur', () => {
  it('generates a deterministic, varied day of chatter', () => {
    const a = game().murmur.postsForDay(3);
    const b = game().murmur.postsForDay(3);
    expect(a.map((p) => p.text)).toEqual(b.map((p) => p.text));
    expect(a.length).toBeGreaterThan(12);
    expect(new Set(a.map((p) => p.district)).size).toBeGreaterThan(3);
    for (const p of a) expect(p.text).not.toMatch(/\[\w+\]|\{@/);
  });

  it('shows recent posts newest first, honouring the time of day', () => {
    const g = game();
    const morning = g.murmur.feed(5, 450);
    const evening = g.murmur.feed(5, 1380);
    expect(evening.length).toBeGreaterThan(morning.length);
    for (let i = 1; i < morning.length; i++) {
      const p = morning[i - 1]!.post,
        q = morning[i]!.post;
      expect(p.day * 1440 + p.time).toBeGreaterThanOrEqual(q.day * 1440 + q.time);
    }
  });

  it('searches by handle, tag, district, day and words', () => {
    const g = game();
    const all = g.murmur.feed(7, 1439);
    const one = all[0]!.post;
    expect(g.murmur.search(`@${one.handle}`, 7, 1439).every((e) => e.post.handle.includes(one.handle))).toBe(true);
    expect(g.murmur.search('#rise', 7, 1439).some((e) => e.post.id === 'm.dawn-cart')).toBe(true);
    expect(g.murmur.search('in:fennick', 7, 1439).every((e) => e.post.district === 'fennick')).toBe(true);
    expect(g.murmur.search('day:6 cart', 7, 1439).map((e) => e.post.id)).toContain('m.dawn-cart');
  });

  it('deletes posts on schedule and leaves tombstones', () => {
    const g = game();
    expect(g.murmur.feed(5, 1439).find((e) => e.post.id === 'm.rise-lights')?.deleted).toBe(false);
    const later = g.murmur.feed(9, 1439).find((e) => e.post.id === 'm.rise-lights');
    expect(later?.deleted).toBe(true);
    expect(TOMBSTONE).toMatch(/S\.Q\./);
  });

  it('looking into an author can get their post removed', () => {
    const g = game();
    const before = g.murmur.feed(13, 1439).find((e) => e.post.id === 'm.pim-gone');
    expect(before?.deleted).toBe(false);
    g.murmur.profile('lantern_landlady', 13, 1439);
    expect(g.murmur.feed(13, 1439).find((e) => e.post.id === 'm.pim-gone')?.deleted).toBe(true);
  });

  it('pinning copies a post into the notebook and teaches its clues; deleted posts cannot be pinned', () => {
    const g = game();
    g.state.day = 11;
    const item = g.pinPost('m.pim-registers');
    expect(item?.id).toBe('post:m.pim-registers');
    expect(g.state.notebook.some((n) => n.id === 'post:m.pim-registers')).toBe(true);
    expect(g.state.knowledge).toContain('clue.school-registers');
    g.state.day = 13;
    g.murmur.refreshDeletions(13);
    expect(g.murmur.isDeleted('m.rise-lights', 13)).toBe(true);
    expect(g.pinPost('m.rise-lights')).toBeNull();
    expect(g.murmur.recover('m.rise-lights')).toBe(true);
    expect(g.pinPost('m.rise-lights')).not.toBeNull();
  });

  it('conditional posts react to the player’s actions', () => {
    const g = game();
    expect(g.murmur.feed(6, 1439).some((e) => e.post.id === 'm.coyle')).toBe(false);
    g.state.flags.coyleReferred = true;
    expect(g.murmur.feed(6, 1439).some((e) => e.post.id === 'm.coyle')).toBe(true);
  });
});
