/**
 * The Murmur: public kiosk feed. Procedural chatter from the population (deterministic per day),
 * authored story posts, search, profiles, censorship (deletions leave tombstones), pinning to the notebook.
 */
import { Rng } from '../rng/rng';
import type { Content } from '../../content/loader';
import type { AuthoredPost } from '../../content/schemas';
import { render, type TemplateContext } from '../../content/template';
import { dayToDate, formatOfficial, parseOfficial, WEEKDAYS, weekdayIndex } from '../calendar/calendar';
import type { Citizen, Population } from '../population/types';
import type { GameState, NotebookItem } from '../state';
import type { LedgerView } from '../ledger/ledger';
import type { StoryDirector } from '../story/director';
import { evalCondition, type ConditionEnv } from '../conditions';
import { districtName } from '../cases/analyze';

export interface Post {
  id: string;
  day: number;
  time: number;
  handle: string;
  district: string;
  authorId: string | null;
  text: string;
  tags: string[];
  clue: string[];
  authored: boolean;
  delete?: AuthoredPost['delete'];
  recover?: AuthoredPost['recover'];
  cond?: string;
  weight: number;
}

export interface FeedEntry {
  post: Post;
  deleted: boolean;
  deletedOn: number | null;
}

export const TOMBSTONE = 'Removed for public calm — S.Q.';
const WINDOW_DAYS = 6;

export class Murmur {
  private cache = new Map<number, Post[]>();

  constructor(
    private content: Content,
    private pop: Population,
    private seed: string,
    private state: () => GameState,
    private ledger: () => LedgerView,
    private director: () => StoryDirector,
    private tctx: () => TemplateContext,
    private env: () => ConditionEnv,
  ) {}

  // ------------------------------------------------------------------ generation

  postsForDay(day: number): Post[] {
    const cached = this.cache.get(day);
    if (cached) return cached;
    const rng = new Rng(this.seed).fork(`feed${day}`);
    const g = this.content.feedGrammar;
    const out: Post[] = [];
    const date = dayToDate(day);
    const weekday = WEEKDAYS[weekdayIndex(date)] as string;
    const authorPool = this.pop.citizens.filter((c) => !c.story && c.truth === 'alive' && date.y - c.birth.y >= 16);
    const pickAuthor = (district?: string): Citizen => {
      for (let i = 0; i < 50; i++) {
        const c = rng.pick(authorPool);
        if (!district || c.district === district) return c;
      }
      return rng.pick(authorPool);
    };
    const fill = (tpl: string) => tpl.replace(/\[(\w+)\]/g, (_, k: string) => rng.pick(g.fills[k] ?? ['…']));
    const make = (c: Citizen, _topicId: string, tags: string[], tpl: string, n: number): Post => {
      const text = render(fill(tpl), { ...this.tctx(), vars: { district: districtName(c.district), street: c.street, given: c.given, weather: rng.pick(['Grey', 'Rain', 'Fog', 'Drizzle']), weekday, paper: 'the Lamp' } });
      return { id: `p${day}.${n}`, day, time: rng.int(300, 1380), handle: c.handle, district: c.district, authorId: c.id, text, tags: [...tags, c.district], clue: [], authored: false, weight: 0, cond: undefined };
    };
    const count = 15 + rng.int(0, 6);
    for (let n = 0; n < count; n++) {
      const district = rng.chance(0.4) ? 'ostrel' : rng.pick(['corrow', 'saltmere', 'kessmoor', 'fennick', 'hallow', 'varrow']);
      const c = pickAuthor(district);
      const weights = g.districtWeights[c.district] ?? {};
      const topics = g.topics.filter((t) => (weights[t.id] ?? t.weight) > 0 && (!t.districts || t.districts.includes(c.district)));
      if (!topics.length) continue;
      const topic = rng.weighted(topics, (t) => weights[t.id] ?? t.weight);
      out.push(make(c, topic.id, topic.tags, rng.pick(topic.templates), n));
    }
    // Reactions to the day's event.
    const script = this.content.days.get(day) ?? null;
    const ev = this.director().pickEvent(day, this.seed, script, null);
    if (ev?.feedTags.length) {
      const topics = g.topics.filter((t) => t.tags.some((x) => ev.feedTags.includes(x)) && t.weight === 0);
      for (let k = 0; k < 3 && topics.length; k++) {
        const t = rng.pick(topics);
        out.push(make(pickAuthor(), t.id, t.tags, rng.pick(t.templates), 100 + k));
      }
    }
    // Anniversaries of the lost (the Ledger's dead, remembered by the living).
    let ann = 0;
    for (const c of this.pop.citizens) {
      if (ann >= 2) break;
      if (c.story || c.birth.m !== date.m || c.birth.d !== date.d) continue;
      const rec = this.ledger().civic(c.id);
      if (!rec?.qclass) continue;
      const rel = [...c.parentIds, c.spouseId ?? ''].map((id) => this.pop.byId.get(id)).find((r) => r && r.truth === 'alive' && !r.story);
      if (!rel) continue;
      const age = date.y - c.birth.y;
      out.push({
        id: `p${day}.a${ann}`,
        day,
        time: rng.int(400, 900),
        handle: rel.handle,
        district: rel.district,
        authorId: rel.id,
        text: rng.pick([`${c.given} would have been ${age} today. Lanterned.`, `${age} today, our ${c.given}. Gone up, fifteen years. Cake on the table anyway.`, `Happy birthday ${c.given}. ${age}. Your father still sets your place.`]),
        tags: ['remembrance', 'anniversary', rel.district],
        clue: [],
        authored: false,
        weight: 0,
      });
      ann++;
    }
    // Authored posts for this day.
    for (const a of this.content.posts) {
      if (a.day !== day) continue;
      out.push({
        id: a.id,
        day,
        time: a.time,
        handle: a.handle,
        district: a.district,
        authorId: a.author ?? null,
        text: render(a.text, this.tctx()),
        tags: [...a.tags, a.district],
        clue: a.clue,
        authored: true,
        delete: a.delete,
        recover: a.recover,
        cond: a.if,
        weight: a.weight,
      });
    }
    out.sort((x, y) => x.time - y.time);
    this.cache.set(day, out);
    return out;
  }

  private postById(id: string): Post | undefined {
    const m = /^p(\d+)\./.exec(id);
    if (m) return this.postsForDay(Number(m[1])).find((p) => p.id === id);
    const a = this.content.posts.find((p) => p.id === id);
    return a ? this.postsForDay(a.day).find((p) => p.id === id) : undefined;
  }

  // ------------------------------------------------------------------ state

  private deletedOn(id: string): number | null {
    const st = this.state().feed;
    if (!st.deleted.includes(id)) return null;
    return st.deletedOn?.[id] ?? null;
  }

  private markDeleted(id: string, day: number): void {
    const st = this.state().feed;
    if (st.deleted.includes(id)) return;
    st.deleted.push(id);
    st.deletedOn = { ...(st.deletedOn ?? {}), [id]: day };
  }

  /** Apply time- and flag-based deletions up to `today`. */
  refreshDeletions(today: number): string[] {
    const fresh: string[] = [];
    for (let d = Math.max(1, today - WINDOW_DAYS - 3); d <= today; d++) {
      for (const p of this.postsForDay(d)) {
        if (!p.delete || this.deletedOn(p.id) !== null) continue;
        const after = p.delete.afterDays;
        if (after !== undefined && today >= p.day + after) {
          this.markDeleted(p.id, p.day + after);
          fresh.push(p.id);
        } else if (p.delete.onFlag && this.state().flags[p.delete.onFlag]) {
          this.markDeleted(p.id, today);
          fresh.push(p.id);
        }
      }
    }
    return fresh;
  }

  private visiblePost(p: Post, today: number, nowMinute: number): boolean {
    if (p.day > today || (p.day === today && p.time > nowMinute)) return false;
    if (p.cond && !evalCondition(p.cond, this.env())) return false;
    return true;
  }

  // ------------------------------------------------------------------ reading

  /** The kiosk's front page: recent posts, newest first, deleted ones as tombstones. */
  feed(today: number, nowMinute: number): FeedEntry[] {
    this.refreshDeletions(today);
    const out: FeedEntry[] = [];
    for (let d = today; d >= Math.max(1, today - WINDOW_DAYS); d--) {
      const posts = this.postsForDay(d).filter((p) => this.visiblePost(p, today, nowMinute));
      for (const p of [...posts].reverse()) {
        const on = this.deletedOn(p.id);
        out.push({ post: p, deleted: on !== null && on <= today, deletedOn: on });
      }
    }
    return out;
  }

  /** Search: @handle #tag in:district day:N or 2.III.388, plus free words. */
  search(query: string, today: number, nowMinute: number): FeedEntry[] {
    const all = this.feed(today, nowMinute);
    const toks = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return all.filter(({ post, deleted }) => {
      for (const t of toks) {
        if (t.startsWith('@')) {
          if (!post.handle.toLowerCase().includes(t.slice(1))) return false;
        } else if (t.startsWith('#')) {
          if (!post.tags.some((x) => x.toLowerCase() === t.slice(1))) return false;
        } else if (t.startsWith('in:')) {
          const want = t.slice(3);
          if (!(post.district === want || districtName(post.district).toLowerCase().startsWith(want))) return false;
        } else if (t.startsWith('day:')) {
          if (post.day !== Number(t.slice(4))) return false;
        } else if (parseOfficial(t.toUpperCase())) {
          if (formatOfficial(dayToDate(post.day)).toLowerCase() !== t) return false;
        } else {
          if (deleted) return false; // deleted text is not searchable
          if (!post.text.toLowerCase().includes(t) && !post.handle.toLowerCase().includes(t)) return false;
        }
      }
      return true;
    });
  }

  profile(handle: string, today: number, nowMinute: number): { handle: string; citizen: Citizen | null; district: string; entries: FeedEntry[] } {
    // Looking into an author can be enough to get their posts removed.
    const st = this.state().feed;
    if (!st.viewedAuthors.includes(handle)) st.viewedAuthors.push(handle);
    const flagged: string[] = [];
    for (let d = Math.max(1, today - WINDOW_DAYS); d <= today; d++) {
      for (const p of this.postsForDay(d)) {
        if (p.handle === handle && p.delete?.onViewAuthor && this.deletedOn(p.id) === null && this.visiblePost(p, today, nowMinute)) flagged.push(p.id);
      }
    }
    for (const id of flagged) this.markDeleted(id, today);
    const entries = this.feed(today, nowMinute).filter((e) => e.post.handle === handle);
    const citizen = this.pop.citizens.find((c) => c.handle === handle) ?? null;
    return { handle, citizen, district: citizen?.district ?? entries[0]?.post.district ?? 'ostrel', entries };
  }

  /** Reading a post teaches its clues. Returns newly learned entities. */
  read(id: string): string[] {
    const p = this.postById(id);
    if (!p) return [];
    const st = this.state();
    if (!st.feed.viewedPosts.includes(id)) st.feed.viewedPosts.push(id);
    return p.clue.filter((c) => !st.knowledge.includes(c));
  }

  /** Copy a post into the notebook (the Private Ledger). Deleted posts can't be pinned unless recovered. */
  pin(id: string, today: number): NotebookItem | null {
    const p = this.postById(id);
    if (!p) return null;
    const st = this.state();
    const on = this.deletedOn(id);
    if (on !== null && on <= today && !st.feed.recovered.includes(id)) return null;
    if (!st.feed.pinned.includes(id)) st.feed.pinned.push(id);
    if (p.delete?.onPin) this.markDeleted(id, today);
    return {
      id: `post:${id}`,
      kind: 'post',
      title: `@${p.handle} · ${formatOfficial(dayToDate(p.day))}`,
      summary: p.text,
      day: today,
      entities: p.clue,
    };
  }

  recover(id: string): boolean {
    const st = this.state();
    if (!st.feed.deleted.includes(id) || st.feed.recovered.includes(id)) return false;
    st.feed.recovered.push(id);
    return true;
  }

  isDeleted(id: string, today: number): boolean {
    const on = this.deletedOn(id);
    return on !== null && on <= today;
  }

  get(id: string): Post | undefined {
    return this.postById(id);
  }
}
