/**
 * The basement archive and the pneumatic tube: sections behind clearance codes, drawers, catalogue
 * cards and fiche; the access log (and, later, falsifying it); tube requests with delayed arrival.
 */
import { Rng } from '../rng/rng';
import type { Content } from '../../content/loader';
import type { ArchiveSection, Card, Effects, TubeItem } from '../../content/schemas';
import type { GameState, NotebookItem } from '../state';
import { evalCondition, type ConditionEnv } from '../conditions';
import { CLEARANCE_ORDER, type Clearance } from '../population/types';
import { TUNING } from '../tuning';
import { sectionCode } from '../world/worldvars';

export type SectionId = Clearance;

export interface TubeDelivery {
  itemId: string;
  kind: 'card' | 'item';
  card?: Card;
  item?: TubeItem;
}

export class Archive {
  constructor(
    private content: Content,
    private state: () => GameState,
    private env: () => ConditionEnv,
    private adjustScrutiny: (d: number, why: string) => void,
    private learn: (ids: string[]) => void,
    private apply: (e: Effects | undefined) => void,
  ) {}

  sections(): ArchiveSection[] {
    return this.content.archive;
  }

  section(id: SectionId): ArchiveSection | undefined {
    return this.content.archive.find((s) => s.id === id);
  }

  /** Has the player got this section open (code entered, or no code needed)? */
  isOpen(id: SectionId): boolean {
    const s = this.section(id);
    if (!s) return false;
    return s.code === null || this.state().archive.codesKnown.includes(id);
  }

  /** Is the player officially cleared for a section? (Otherwise opening it is logged.) */
  isAuthorized(id: SectionId): boolean {
    return CLEARANCE_ORDER.indexOf(this.state().archive.officialClearance) >= CLEARANCE_ORDER.indexOf(id);
  }

  tryCode(id: SectionId, code: string): boolean {
    const s = this.section(id);
    if (!s || s.code === null) return true;
    if (code.trim() !== sectionCode(this.state().seed, s.code)) return false;
    const st = this.state().archive;
    if (!st.codesKnown.includes(id)) st.codesKnown.push(id);
    this.learn([`code.${id}`].filter((x) => this.content.entities.has(x)));
    return true;
  }

  /** Opening a drawer in a section above official clearance leaves a line in the access log. */
  openDrawer(id: SectionId, drawerId: string): void {
    if (this.isAuthorized(id)) return;
    const st = this.state();
    const already = st.archive.accessLog.some((e) => e.day === st.day && e.section === id);
    st.archive.accessLog.push({ day: st.day, section: id as 'grey' | 'amber' | 'crimson' | 'heron', drawer: drawerId, authorized: false, falsified: false });
    if (!already) this.adjustScrutiny(TUNING.scrutiny.unauthorizedClearance, `opened the ${id} archive`);
  }

  cards(sectionId: SectionId, drawerId: string): Card[] {
    const d = this.section(sectionId)?.drawers.find((x) => x.id === drawerId);
    return (d?.cards ?? []).filter((c) => !c.if || evalCondition(c.if, this.env()));
  }

  viewCard(card: Card): void {
    const st = this.state();
    if (!st.archive.fichesViewed.includes(card.id)) {
      st.archive.fichesViewed.push(card.id);
      this.apply(card.effects);
    }
    this.learn(card.learn);
  }

  noteFor(card: Card): NotebookItem {
    return {
      id: `fiche:${card.id}`,
      kind: 'fiche',
      title: `${card.ref} · ${card.title}`,
      summary: card.fiche.body ?? card.fiche.caption ?? (card.fiche.rows ? `${card.fiche.rows.length} rows: ${card.fiche.columns?.join(', ')}` : card.title),
      day: this.state().day,
      entities: card.learn,
    };
  }

  /** Falsify today's unauthorized log lines (taught by Mother Brannock in Act IV). */
  falsifyLog(): number {
    const st = this.state();
    if (!st.archive.canFalsifyLog && !st.flags.brannockTaughtLog) return 0;
    let n = 0;
    for (const e of st.archive.accessLog) {
      if (!e.authorized && !e.falsified) {
        e.falsified = true;
        n++;
      }
    }
    if (n) this.adjustScrutiny(-TUNING.scrutiny.falsifiedLogRefund * Math.min(n, 3), 'falsified the access log');
    return n;
  }

  // ------------------------------------------------------------------ tube

  sectionOfCard(card: Card): SectionId | null {
    for (const s of this.content.archive) for (const d of s.drawers) if (d.cards.includes(card)) return s.id;
    return null;
  }

  /** Resolve a catalogue reference typed into a tube form. */
  resolveRef(ref: string): TubeDelivery | null {
    const key = ref.trim().toUpperCase();
    const card = this.content.cardByRef.get(key);
    if (card && (!card.if || evalCondition(card.if, this.env())) && card.tube) return { itemId: card.id, kind: 'card', card };
    const item = this.content.tubeItems.find((t) => t.ref.toUpperCase() === key && (!t.if || evalCondition(t.if, this.env())));
    if (item) return { itemId: item.id, kind: 'item', item };
    return null;
  }

  /** Request by tube. Returns arrival as an absolute minute (day*1440+minute) or null if unknown. */
  request(ref: string, day: number, minute: number): { arrivesAt: number; delivery: TubeDelivery } | null {
    const d = this.resolveRef(ref);
    if (!d) return null;
    const st = this.state();
    if (st.archive.tube.some((t) => t.itemId === d.itemId && !t.delivered)) return null;
    if (d.card) {
      const sec = this.sectionOfCard(d.card);
      if (sec && !this.isAuthorized(sec)) {
        if (!this.isOpen(sec)) return null; // the archive won't send what you can't name the drawer for
        st.archive.accessLog.push({ day, section: sec as 'grey' | 'amber' | 'crimson' | 'heron', drawer: `tube:${d.card.ref}`, authorized: false, falsified: false });
        this.adjustScrutiny(TUNING.scrutiny.unauthorizedClearance, 'tube request above clearance');
      }
    }
    const rng = new Rng(`tube/${day}/${ref}`);
    const hours = d.item?.hours ?? rng.int(TUNING.archive.tubeMinHours, TUNING.archive.tubeMaxHours);
    let arrivesAt = day * 1440 + minute + hours * 60;
    // After five, the archive closes: it comes up with the morning post.
    if ((arrivesAt % 1440) > 17 * 60 || Math.floor(arrivesAt / 1440) > day) arrivesAt = (day + 1) * 1440 + 8 * 60 + 15;
    st.archive.tube.push({ itemId: d.itemId, requestedDay: day, requestedMinute: minute, arrivesAt, delivered: false });
    return { arrivesAt, delivery: d };
  }

  /** Tube capsules that have arrived by now and haven't been taken out. */
  due(day: number, minute: number): TubeDelivery[] {
    const now = day * 1440 + minute;
    const out: TubeDelivery[] = [];
    for (const t of this.state().archive.tube) {
      if (t.delivered || t.arrivesAt > now) continue;
      const card = this.content.cardById.get(t.itemId);
      const item = this.content.tubeItems.find((x) => x.id === t.itemId);
      if (card) out.push({ itemId: t.itemId, kind: 'card', card });
      else if (item) out.push({ itemId: t.itemId, kind: 'item', item });
    }
    return out;
  }

  markDelivered(itemId: string): void {
    for (const t of this.state().archive.tube) if (t.itemId === itemId) t.delivered = true;
  }
}
