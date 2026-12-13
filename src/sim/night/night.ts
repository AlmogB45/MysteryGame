/**
 * The Customs House after hours (Round 9, docs/ROUND9.md §3): rooms on three floors, the porter's round,
 * the lamp and the hiding places, and escape-room puzzles whose clues lie in different rooms.
 *
 * Time passes by what the clerk does, never by the real clock: a minute to cross a room, two for the
 * stairs, one to read a thing or try a lock. The porter walks his round a minute at a time while it does.
 * One room before he arrives the clerk hears him; in the same room, unhidden, he is caught. Light under a
 * door, and noise, bring the porter to see.
 *
 * Pure TypeScript (no Phaser): the scene asks, this answers with events to show.
 */
import type { Game } from '../game';
import type { NightContent, NightHotspot, NightRoom } from '../../content/schemas';
import { Rng } from '../rng/rng';
import { TUNING } from '../tuning';
import { takeHeronStampQuietly } from '../act5/act5';

export type Walker = 'arno' | 'ashe';

export interface NightEvent {
  /** `warn`: he is coming in here; `near`: he is in the next room. */
  kind: 'say' | 'warn' | 'near' | 'pass' | 'caught' | 'found' | 'locked' | 'dark' | 'end' | 'divert' | 'move';
  text: string;
}

/** The porter: his place on the round, how long he has left there, and any detour he is walking. */
interface Porter {
  who: Walker;
  stop: number;
  left: number;
  room: string;
  /** Rooms still to walk on a detour (to see about a light or a noise), and minutes to look when there. */
  path: string[];
  look: number;
  /** Rooms to walk back to his round after a detour. */
  back: string[];
}

export function nightAvailable(g: Game): boolean {
  const n = g.content.night;
  return !!n && g.day >= n.from && g.day <= 35 && !g.state.flags[`night:${g.day}`];
}

export const hasItem = (g: Game, id: string): boolean => !!g.state.flags[`item:${id}`];

export class NightRun {
  readonly def: NightContent;
  minute: number;
  room: string;
  lamp = false;
  hidden = false;
  over = false;
  caught: Walker | null = null;
  readonly porter: Porter;
  /** What he found tonight (titles), for the walk home. */
  readonly found: string[] = [];
  private readonly rooms: Map<string, NightRoom>;
  /** Minutes spent with Brannock in the archive (she covers for him there). */
  private sheltered = false;
  /** The room he has just walked out of (meeting the porter in the doorway is being caught). */
  private leaving: string | null = null;

  constructor(
    private g: Game,
    def?: NightContent,
  ) {
    const n = def ?? g.content.night;
    if (!n) throw new Error('No night content');
    this.def = n;
    this.rooms = new Map(n.rooms.map((r) => [r.id, r]));
    this.minute = n.start;
    this.room = n.arrive;
    const rng = new Rng(`${g.state.seed}:night:${g.day}`);
    // Later in the story the grey coat sometimes walks the round himself (D-039): sharper, and worse to meet.
    const ashe = (g.day >= 24 && g.state.meters.scrutiny >= TUNING.night.asheScrutiny && rng.chance(0.4)) || (g.day >= 32 && rng.chance(0.5));
    const who: Walker = ashe ? 'ashe' : 'arno';
    // He is somewhere on his round when the clerk slips in: never in the room he arrives in.
    let stop = rng.int(0, n.round.length - 1);
    while (n.round[stop]!.room === n.arrive) stop = (stop + 1) % n.round.length;
    this.porter = { who, stop, left: this.stopMinutes(stop, who), room: n.round[stop]!.room, path: [], look: 0, back: [] };
    g.setFlag(`night:${g.day}`, true);
    g.adjust('fatigue', TUNING.night.fatigue, 'a night at the Customs House');
  }

  private stopMinutes(i: number, who: Walker): number {
    const m = this.def.round[i]!.minutes;
    return who === 'ashe' ? Math.max(1, Math.ceil(m * 0.6)) : m;
  }

  // ------------------------------------------------------------------ the building

  roomDef(id: string): NightRoom | undefined {
    return this.rooms.get(id);
  }

  /** Rooms there are tonight (a room may be there only later in the story). */
  allRooms(): NightRoom[] {
    return this.def.rooms.filter((r) => this.g.test(r.if));
  }

  here(): NightRoom {
    return this.rooms.get(this.room) as NightRoom;
  }

  neighbours(id: string): string[] {
    return Object.keys(this.rooms.get(id)?.doors ?? {}).filter((r) => this.g.test(this.rooms.get(r)?.if));
  }

  /** Rooms apart, by doors. */
  distance(a: string, b: string): number {
    if (a === b) return 0;
    const seen = new Set([a]);
    let frontier = [a],
      d = 0;
    while (frontier.length) {
      d++;
      const next: string[] = [];
      for (const r of frontier)
        for (const n of Object.keys(this.rooms.get(r)?.doors ?? {})) {
          if (n === b) return d;
          if (!seen.has(n)) {
            seen.add(n);
            next.push(n);
          }
        }
      frontier = next;
    }
    return 99;
  }

  /** The rooms to walk through from a to b (not including a), by doors that are open to him. */
  pathTo(a: string, b: string, forPorter = false): string[] | null {
    const prev = new Map<string, string>([[a, '']]);
    const q = [a];
    while (q.length) {
      const r = q.shift() as string;
      if (r === b) break;
      for (const n of forPorter ? Object.keys(this.rooms.get(r)?.doors ?? {}) : this.neighbours(r)) {
        if (prev.has(n)) continue;
        if (!forPorter && n !== b && this.lockedText(n)) continue;
        prev.set(n, r);
        q.push(n);
      }
    }
    if (!prev.has(b)) return null;
    const path: string[] = [];
    for (let r = b; r !== a; r = prev.get(r) as string) path.unshift(r);
    return path;
  }

  /** Why he can't go in (null: he can). */
  lockedText(id: string): string | null {
    const r = this.rooms.get(id);
    if (!r?.locked) return null;
    const ok = (r.locked.item && hasItem(this.g, r.locked.item)) || (r.locked.flag && this.g.state.flags[r.locked.flag]);
    return ok ? null : this.g.text(r.locked.text);
  }

  /** Where he will be next minute (his round or his detour), for the warning. */
  porterNext(): string {
    const p = this.porter;
    if (p.path.length) return p.path[0] as string;
    if (p.look > 0) return p.room;
    if (p.back.length) return p.back[0] as string;
    if (p.left > 1) return p.room;
    return this.def.round[(p.stop + 1) % this.def.round.length]!.room;
  }

  // ------------------------------------------------------------------ what he does

  /** Walk to a room (through the rooms between), stopping if he hears the porter coming his way. */
  walkTo(to: string): NightEvent[] {
    if (this.over || to === this.room) return [];
    const locked = this.lockedText(to);
    if (locked) return [{ kind: 'locked', text: locked }];
    const path = this.pathTo(this.room, to);
    if (!path) return [{ kind: 'locked', text: this.g.text(this.line('noWay')) }];
    const out: NightEvent[] = [];
    this.hidden = false;
    for (const step of path) {
      this.leaving = this.room;
      this.room = step;
      out.push({ kind: 'move', text: step });
      out.push(...this.tick(this.rooms.get(step)?.walk ?? 1));
      this.leaving = null;
      if (this.over) break;
      // Heard him close: stop where he stands, so the player can choose.
      if (step !== to && out.some((e) => e.kind === 'warn')) break;
    }
    if (!this.over && this.room === to && this.here().enter) out.unshift({ kind: 'say', text: this.g.text(this.here().enter) });
    return out;
  }

  toggleLamp(): NightEvent[] {
    if (this.over) return [];
    this.lamp = !this.lamp;
    // Lit with the porter next door: light under the door.
    return this.lamp ? this.lightCheck() : [];
  }

  hide(): NightEvent[] {
    if (this.over) return [];
    const h = this.here().hide;
    if (!h) return [{ kind: 'say', text: this.g.text(this.line('nowhere')) }];
    this.hidden = true;
    return [{ kind: 'say', text: this.g.text(h.label) }, ...this.tick(1)];
  }

  unhide(): void {
    this.hidden = false;
  }

  /** Wait (hidden or not) until the porter has gone by, or ten minutes. */
  wait(): NightEvent[] {
    if (this.over) return [];
    const out: NightEvent[] = [];
    for (let i = 0; i < 10 && !this.over; i++) {
      out.push(...this.tick(1));
      if (i >= 1 && this.distance(this.porter.room, this.room) >= 2 && this.porterNext() !== this.room) break;
    }
    return out;
  }

  /** The hotspots in a room tonight. */
  hotspots(room = this.room): NightHotspot[] {
    return this.def.hotspots.filter((h) => h.room === room && this.g.test(h.if));
  }

  /** What he has come for tonight, as far as he knows (Round 14): in story order, not yet done. */
  leads(): { id: string; room: string; text: string }[] {
    return this.def.leads.filter((l) => this.g.test(l.if) && !this.g.test(l.done)).map((l) => ({ id: l.id, room: l.room, text: this.g.text(l.text) }));
  }

  /** Looked at already, tonight or another night (Round 14: the glint goes). */
  seen(h: NightHotspot): boolean {
    return !!this.g.state.flags[`night:seen:${h.id}`] || this.isDone(h);
  }

  isDone(h: NightHotspot): boolean {
    return !!this.g.state.flags[`night:done:${h.id}`];
  }

  isOpen(h: NightHotspot): boolean {
    return !h.lock || !!this.g.state.flags[`night:open:${h.id}`];
  }

  /** Does using it want a lock set first (the scene opens the lock)? */
  wantsLock(h: NightHotspot): boolean {
    return !!h.lock && !this.isOpen(h) && !this.tooDark(h) && this.has(h.needs);
  }

  private has(items: string[]): boolean {
    return items.every((i) => hasItem(this.g, i));
  }

  private tooDark(h: NightHotspot): boolean {
    return h.dark && this.here().dark && !this.lamp;
  }

  /** Look at it, or use it (a lock already open, an item in hand). */
  use(id: string): NightEvent[] {
    const h = this.def.hotspots.find((x) => x.id === id);
    if (!h || this.over || h.room !== this.room) return [];
    this.hidden = false;
    if (this.tooDark(h)) return [{ kind: 'dark', text: this.g.text(this.line('tooDark')) }];
    if (h.once && this.isDone(h)) return [{ kind: 'say', text: this.g.text(h.after ?? h.text) }, ...this.tick(Math.min(1, h.minutes))];
    if (!this.has(h.needs)) return [{ kind: 'locked', text: this.g.text(h.without ?? this.line('cannot')) }, ...this.tick(Math.min(1, h.minutes))];
    if (h.lock && !this.isOpen(h)) return [{ kind: 'locked', text: this.g.text(h.lock.label) }];
    return this.succeed(h);
  }

  /** Try a lock's setting: one value per wheel. */
  tryLock(id: string, setting: string[]): NightEvent[] {
    const h = this.def.hotspots.find((x) => x.id === id);
    if (!h?.lock || this.over || h.room !== this.room) return [];
    if (this.tooDark(h)) return [{ kind: 'dark', text: this.g.text(this.line('tooDark')) }];
    if (!this.has(h.needs)) return [{ kind: 'locked', text: this.g.text(h.without ?? this.line('cannot')) }];
    this.hidden = false;
    const norm = (s: string) => s.replace(/[\s·/]+/g, '').toUpperCase();
    const ok = norm(setting.join('')) === norm(this.g.text(h.lock.answer));
    const out = this.tick(1, h.noise);
    if (this.over) return out;
    if (!ok) return [{ kind: 'locked', text: this.g.text(h.lock.wrong) }, ...out];
    this.g.setFlag(`night:open:${h.id}`, true);
    return [...out, ...this.succeed(h, false)];
  }

  private succeed(h: NightHotspot, spend = true): NightEvent[] {
    const out: NightEvent[] = [{ kind: 'say', text: this.g.text(h.text) }];
    if (spend) out.push(...this.tick(h.minutes, h.noise));
    if (this.over) return out;
    if (!(h.once && this.isDone(h))) {
      if (h.take && !hasItem(this.g, h.take)) {
        this.g.setFlag(`item:${h.take}`, true);
        const item = this.def.items.find((i) => i.id === h.take);
        out.push({ kind: 'found', text: this.g.text(`Taken: ${item?.name ?? h.take}.`) });
      }
      this.g.applyEffects(h.effects);
      if (h.note && this.g.addNote({ id: `night:${h.id}`, kind: 'note', title: this.g.text(h.note.title), summary: this.g.text(h.note.text), day: this.g.day, entities: [...(h.effects?.learn ?? [])] })) {
        this.found.push(this.g.text(h.note.title));
        out.push({ kind: 'found', text: this.g.text(`Into the notebook: ${h.note.title}.`) });
      }
      if (h.tube && !this.g.state.archive.tube.some((t) => t.itemId === h.tube)) this.g.state.archive.tube.push({ itemId: h.tube, requestedDay: this.g.day, requestedMinute: this.minute, arrivesAt: (this.g.day + 1) * 1440 + 8 * 60 + 20, delivered: false });
      if (h.act === 'heron-stamp' && takeHeronStampQuietly(this.g)) out.push({ kind: 'found', text: this.g.text(this.line('stamp')) });
      if (h.once) this.g.setFlag(`night:done:${h.id}`, true);
    }
    return out;
  }

  /** Go in to the archive: Brannock's, where she covers for him (the archive scene runs meanwhile). */
  shelter(minutes: number): NightEvent[] {
    this.sheltered = true;
    const out = this.tick(minutes);
    this.sheltered = false;
    return out;
  }

  /** Leave by the quay door (from wherever he is: he walks to it first). */
  /** A way out from where he stands (the coal chute, Round 15), without crossing to the quay door. */
  canLeaveHere(): boolean {
    const r = this.roomDef(this.room);
    return !!r?.exit && this.g.test(r.exit);
  }

  leave(): NightEvent[] {
    if (this.over) return [];
    if (this.canLeaveHere()) {
      this.over = true;
      return [{ kind: 'end', text: this.g.text(this.line('chute') || this.line('leave')) }];
    }
    const out = this.room === this.def.arrive ? [] : this.walkTo(this.def.arrive);
    if (this.over || this.room !== this.def.arrive) return out;
    this.over = true;
    return [...out, { kind: 'end', text: this.g.text(this.line('leave')) }];
  }

  // ------------------------------------------------------------------ the porter

  private line(key: string): string {
    const pool = this.def.lines[key] ?? [];
    if (!pool.length) return '';
    return pool[(this.minute + this.room.length) % pool.length] as string;
  }

  private walkerName(): string {
    return this.porter.who === 'ashe' ? 'the man in the grey coat' : 'Arno';
  }

  /** Send the porter to see about a light or a noise in the clerk's room. */
  private divert(why: 'light' | 'noise'): NightEvent[] {
    const p = this.porter;
    if (p.path.length || p.look > 0 || p.room === this.room) return [];
    const path = this.pathTo(p.room, this.room, true);
    if (!path) return [];
    p.back = [...path.slice(0, -1).reverse(), p.room];
    p.path = path;
    p.look = 2;
    return [{ kind: 'divert', text: this.g.text(this.line(why === 'light' ? `light.${p.who}` : `noise.${p.who}`)) }];
  }

  private lightCheck(): NightEvent[] {
    if (!this.lamp || !this.here().dark || this.sheltered) return [];
    return this.distance(this.porter.room, this.room) === 1 ? this.divert('light') : [];
  }

  /** Where the porter will be, minute by minute, for the next `minutes` (no detours he hasn't begun). */
  project(minutes: number): string[] {
    const p: Porter = { ...this.porter, path: [...this.porter.path], back: [...this.porter.back] };
    const out: string[] = [];
    for (let i = 0; i < minutes; i++) {
      this.stepPorter(p);
      out.push(p.room);
    }
    return out;
  }

  /** Let a few minutes pass where he stands (hidden or not). */
  waitMinutes(n: number): NightEvent[] {
    return this.over ? [] : this.tick(n);
  }

  /** One minute of the porter's walk. */
  private stepPorter(p: Porter = this.porter): void {
    if (p.path.length) {
      p.room = p.path.shift() as string;
      return;
    }
    if (p.look > 0) {
      p.look--;
      return;
    }
    if (p.back.length) {
      p.room = p.back.shift() as string;
      return;
    }
    p.left--;
    if (p.left <= 0) {
      p.stop = (p.stop + 1) % this.def.round.length;
      p.left = this.stopMinutes(p.stop, p.who);
      p.room = this.def.round[p.stop]!.room;
    }
  }

  /** Let minutes pass: the porter walks, and finds him or doesn't. */
  private tick(minutes: number, noise = 0): NightEvent[] {
    const out: NightEvent[] = [];
    if (noise > 0 && !this.sheltered && this.distance(this.porter.room, this.room) <= noise) out.push(...this.divert('noise'));
    for (let i = 0; i < minutes && !this.over; i++) {
      this.minute++;
      const was = this.porter.room;
      this.stepPorter();
      // Through the same door the other way: they meet in the doorway.
      const crossed = i === 0 && this.leaving !== null && was === this.room && this.porter.room === this.leaving;
      if (crossed && !this.sheltered) return [...out, ...this.catch()];
      if (this.porter.room === this.room && !this.sheltered) {
        if (this.hidden && !this.lamp) {
          // He comes in, looks round with his lantern, and goes on.
          if (was !== this.room) out.push({ kind: 'pass', text: this.g.text(this.line(`pass.${this.porter.who}`)) });
        } else return [...out, ...this.catch()];
      }
      out.push(...this.lightCheck());
      if (this.minute >= this.def.end) {
        this.over = true;
        out.push({ kind: 'end', text: this.g.text(this.line('lastTram')) });
        return out;
      }
    }
    // One room away, or about to come in: he hears it.
    if (!this.over && !this.sheltered) {
      const next = this.porterNext();
      if (next === this.room && this.porter.room !== this.room) out.push({ kind: 'warn', text: this.g.text(this.line(`coming.${this.porter.who}`)) });
      else if (this.distance(this.porter.room, this.room) === 1) out.push({ kind: 'near', text: this.g.text(this.line(`near.${this.porter.who}`), { room: this.rooms.get(this.porter.room)?.name ?? 'the next room' }) });
    }
    return out;
  }

  private catch(): NightEvent[] {
    this.over = true;
    this.caught = this.porter.who;
    const g = this.g;
    const before = Number(g.state.flags.nightCaught ?? 0);
    g.setFlag('nightCaught', before + 1);
    const n = this.porter.who === 'ashe' ? TUNING.night.caughtAshe : before ? TUNING.night.caughtAgain : TUNING.night.caught;
    g.adjust('scrutiny', n, this.porter.who === 'ashe' ? 'found in the Customs House by night (the grey coat)' : 'found in the Customs House by night');
    return [{ kind: 'caught', text: g.text(this.line(`caught.${this.porter.who}${this.porter.who === 'arno' && before ? '.again' : ''}`)) }];
  }

  /** For the scene and tests: the porter's name as the clerk thinks of him. */
  porterName(): string {
    return this.walkerName();
  }
}
