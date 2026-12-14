/**
 * The protagonist's inner life and the living world around the desk (docs/STORY_BIBLE.md "Inner life",
 * docs/WORLD.md "A living world"): margin thoughts set off by papers, the evening journal, memories set
 * off by objects, dreams between days, unsent letters, the nightly broadcast, the street, and the
 * ongoing world events (arcs) that change what comes to the window.
 */
import { Rng } from '../rng/rng';
import type { Content } from '../../content/loader';
import type { Arc, Dream, Memory, StreetLine } from '../../content/schemas';
import type { Game } from '../game';
import type { Case } from '../cases/types';
import { familyDates } from '../family/family';
import { parseOfficial } from '../calendar/calendar';

export interface MarginThought {
  id: string;
  text: string;
  linger: string | null;
}

/** World events running on a day. */
export function activeArcs(content: Content, day: number): Arc[] {
  return content.arcs.filter((a) => day >= a.from && day <= a.to);
}

/**
 * The item of an arc's sequence (headlines, wireless lines) for a day: the sequence is spread over the
 * arc's days in order and never wraps, so the last item ("STRIKE ENDS") falls on the arc's last day and
 * the first ("DOWN TOOLS") is never read again after it.
 */
export function arcBeat<T>(list: T[], arc: { from: number; to: number }, day: number): T | undefined {
  if (!list.length) return undefined;
  const span = Math.max(1, arc.to - arc.from + 1);
  const i = Math.floor(((day - arc.from) * list.length) / span);
  return list[Math.max(0, Math.min(list.length - 1, i))];
}

function allValues(c: Case): string[] {
  return c.docs.flatMap((d) => [...Object.values(d.values), d.body ?? '', d.title ?? '']);
}

/**
 * A thought in the margin for this case, or null. Sparing: at most one a day (authored ones aside),
 * each only once, and generic ones only some of the time.
 */
export function thoughtFor(g: Game, c: Case): MarginThought | null {
  const s = g.state;
  const day = s.day;
  const fam = s.family;
  const dates = familyDates(s.seed, fam);
  const ctx = g.templateContext();
  const values = allValues(c);
  const subject = g.population.byId.get(c.subjectId);
  const rng = new Rng(`${s.seed}:thought:${c.id}`);
  const vars: Record<string, string | number> = {};
  const matches = (when: string, caseId?: string): boolean => {
    switch (when) {
      case 'case':
        return c.id === caseId || c.authored === caseId;
      case 'day':
        return true;
      case 'childAge': {
        if (!subject) return false;
        const age = g.today.y - subject.birth.y;
        const i = ctx.children.findIndex((k) => k.age === age);
        if (i < 0) return false;
        vars.kidName = ctx.children[i]!.given;
        vars.kidAge = age;
        return true;
      }
      case 'birthday': {
        for (const d of c.docs) {
          const b = parseOfficial(d.values.birth ?? '');
          if (!b) continue;
          const i = dates.childBirths.findIndex((k) => k.m === b.m && k.d === b.d);
          if (i >= 0) {
            vars.kidName = fam.children[i]!.given;
            return true;
          }
          if (dates.spouseBirth.m === b.m && dates.spouseBirth.d === b.d) {
            vars.kidName = fam.spouse;
            return true;
          }
        }
        return false;
      }
      case 'quietingDate':
        return values.some((v) => /\.(XI|XII)\.379|\.(I|II|III)\.380/.test(v));
      case 'maiden':
        return values.some((v) => new RegExp(`\\b${fam.maiden}\\b`).test(v));
      case 'cinderLane':
        return values.some((v) => v.includes('Cinder Lane'));
      case 'lanternRow':
        return values.some((v) => v.includes('Lantern Row'));
      case 'widow': {
        const p = c.petitioner ? g.population.byId.get(c.petitioner.citizenId) : undefined;
        const sp = p?.spouseId ? g.population.byId.get(p.spouseId) : undefined;
        return !!p && p.sex === 'f' && !!sp && sp.truth !== 'alive';
      }
      case 'qChild': {
        const lost = c.people.lost ? g.population.byId.get(c.people.lost) : undefined;
        return c.form === 'Q-9' && !!lost && lost.birth.y >= 360;
      }
      case 'heron':
        return c.docs.some((d) => d.watermark === 'heron' || d.ink === 'verdigris');
      case 'oranges':
        return [c.petitioner?.purpose ?? '', c.petitioner?.greet ?? '', ...values].some((v) => /orange/i.test(v));
      default:
        return false;
    }
  };
  // Thoughts written for this case (or day) come before the ones any paper might set off.
  const authoredFirst = [...g.content.thoughts].sort((a, b) => Number(b.when === 'case' || b.when === 'day') - Number(a.when === 'case' || a.when === 'day'));
  for (const t of authoredFirst) {
    if (s.flags[`thought:${t.id}`] || day < t.minDay || day > t.maxDay) continue;
    if (t.if && !g.test(t.if)) continue;
    const authored = t.when === 'case' || t.when === 'day';
    // In the epilogue they are home: the thoughts that ache for them ("born the same day as Iris",
    // with Iris at the window) no longer belong.
    if (!authored && s.flags.epilogue) continue;
    if (!authored && (s.flags[`thoughtDay:${day}`] || !rng.chance(0.6))) continue;
    for (const k of Object.keys(vars)) delete vars[k];
    if (!matches(t.when, t.case)) continue;
    s.flags[`thought:${t.id}`] = true;
    s.flags[`thoughtDay:${day}`] = true;
    return { id: t.id, text: g.text(t.text, vars), linger: t.linger ? g.text(t.linger, vars) : null };
  }
  return null;
}

/**
 * Tonight's journal entry: the day's lines, then anything he has come to know that he hasn't yet
 * written down. Written once per day and kept (state.journal).
 */
export function writeJournal(g: Game): string {
  const s = g.state;
  const have = s.journal.find((j) => j.day === s.day);
  if (have) return have.text;
  const parts: string[] = [];
  const base = g.content.journal.get(s.day);
  if (base) parts.push(g.text(base.variants?.find((v) => g.test(v.if))?.text ?? base.text));
  for (const n of g.content.journalNotes) {
    if (s.flags[`journal:${n.id}`] || !g.test(n.if)) continue;
    s.flags[`journal:${n.id}`] = true;
    parts.push(g.text(n.text));
    if (parts.length >= 4) break;
  }
  const text = parts.join('\n\n');
  s.journal.push({ day: s.day, text });
  return text;
}

/** A memory waiting to surface here (morning or evening), marked seen. */
export function pendingMemory(g: Game, where: 'morning' | 'evening'): Memory | null {
  for (const m of g.content.memories) {
    if (m.where !== where || g.state.flags[`memory:${m.id}`]) continue;
    if (!g.test(m.if)) continue;
    g.state.flags[`memory:${m.id}`] = true;
    return m;
  }
  return null;
}

/** Tonight's dream, if there is one. Marked seen. */
export function dreamTonight(g: Game): Dream | null {
  const d = g.content.dreams.find((x) => x.night === g.state.day && !g.state.flags[`dream:${x.id}`] && (!x.if || g.test(x.if)));
  if (!d) return null;
  g.state.flags[`dream:${d.id}`] = true;
  return d;
}

/** Letter parts he can write tonight (conditions honoured). */
export function letterChoices(g: Game): { openings: string[]; middles: string[]; closings: string[] } {
  const pick = (xs: { if?: string; text: string }[]) => xs.filter((x) => !x.if || g.test(x.if)).map((x) => g.text(x.text));
  const L = g.content.letterParts;
  return { openings: pick(L.openings), middles: pick(L.middles), closings: pick(L.closings) };
}

/** Write a letter he can't send. */
export function writeLetter(g: Game, parts: string[]): void {
  g.state.unsent.push({ day: g.state.day, text: parts.join('\n\n'), delivered: false });
  g.state.flags[`letterWritten:${g.state.day}`] = true;
}

/** Act V: send one letter up the hill (with Fisk's cart, or through Pim). */
export function deliverLetter(g: Game, via: 'fisk' | 'pim'): boolean {
  const l = [...g.state.unsent].reverse().find((x) => !x.delivered);
  if (!l) return false;
  l.delivered = true;
  g.state.flags.letterDelivered = via;
  // The reunion quotes the first line of what she received.
  g.state.flags['var:letterLine'] = l.text.split('\n')[0] ?? '';
  return true;
}

/** Tonight's seven o'clock broadcast: the day's lines, then the world's. */
export function broadcastTonight(g: Game): string[] {
  const out: string[] = [];
  for (const b of g.content.broadcasts) {
    if (b.day !== undefined && b.day !== g.state.day) continue;
    if (b.if && !g.test(b.if)) continue;
    out.push(...b.lines.map((l) => g.text(l)));
  }
  for (const a of activeArcs(g.content, g.state.day)) {
    const line = arcBeat(a.radio, a, g.state.day);
    if (line) out.push(g.text(line));
  }
  return out;
}

/** What the street has for him this morning: a rhyme, some talk, chalk on the wall. */
export function streetToday(g: Game): { lines: string[]; graffiti: boolean } {
  const day = g.state.day;
  const rng = new Rng(`${g.state.seed}:street:${day}`);
  const fits = (l: StreetLine) => day >= l.minDay && day <= l.maxDay && (!l.if || g.test(l.if));
  // The overheard lines are dealt in one order per save and walked a day at a time, so the same two men
  // don't argue about the same lodger every other morning.
  const order = new Rng(`${g.state.seed}:street-order`).shuffle([...g.content.streetLines]);
  const overheardOn = (d: number) => order.filter((l) => d >= l.minDay && d <= l.maxDay && (!l.if || g.test(l.if)) && (l.kind === 'rhyme' || l.kind === 'overheard'));
  let pick: StreetLine | null = null;
  for (let d = 1; d <= day; d++) {
    const p = overheardOn(d);
    const next = p.length ? (p.slice(d % p.length).concat(p.slice(0, d % p.length)).find((l) => l !== pick) ?? null) : null;
    pick = next;
  }
  const lines: string[] = g.content.streetLines.filter((l) => l.kind === 'neighbour' && fits(l)).map((l) => g.text(l.text));
  for (const a of activeArcs(g.content, day)) {
    // Each of an arc's street scenes is seen once, on its own morning; then the street moves on.
    const l = a.street[day - a.from];
    if (l) lines.push(g.text(l));
  }
  if (pick && rng.chance(0.7)) lines.push(g.text(pick.text));
  const graffiti = g.content.streetLines.some((l) => l.kind === 'graffiti' && fits(l));
  return { lines, graffiti };
}

/** What's happening among the staff today (shown at the start of a shift). */
export function officeToday(g: Game): string[] {
  const day = g.state.day;
  return g.content.streetLines.filter((l) => l.kind === 'colleague' && day >= l.minDay && day <= l.maxDay && (!l.if || g.test(l.if))).map((l) => g.text(l.text));
}
