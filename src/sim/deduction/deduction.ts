/**
 * The Private Ledger's logic: which entities the player knows, which assertion chapters are open,
 * filling blanks, and the Obra Dinn rule — correct assertions confirm only in batches of three.
 */
import type { Content } from '../../content/loader';
import type { Assertion, Chapter, Effects, Entity } from '../../content/schemas';
import { render, type TemplateContext } from '../../content/template';
import type { GameState } from '../state';
import { evalCondition, type ConditionEnv } from '../conditions';
import { TUNING } from '../tuning';

/** Confirmed assertions needed among an act's gate chapters before its last day ends. */
export const GATE_THRESHOLD: Record<number, number> = { 2: 6, 3: 6, 4: 9 };

export interface BatchResult {
  confirmed: string[];
  correctPending: number;
}

export class Deduction {
  constructor(
    private content: Content,
    private state: () => GameState,
    private env: () => ConditionEnv,
    private tctx: () => TemplateContext,
    private apply: (e: Effects | undefined) => void,
    private onConfirm: (ids: string[]) => void,
  ) {}

  entity(id: string): Entity | undefined {
    return this.content.entities.get(id);
  }

  label(id: string): string {
    const e = this.entity(id);
    return e ? render(e.label, this.tctx()) : id;
  }

  isKnown(id: string): boolean {
    const e = this.entity(id);
    if (!e) return false;
    if (e.if && !evalCondition(e.if, this.env())) return false;
    return e.known || this.state().knowledge.includes(id);
  }

  /** Known entities of a type, for an assertion blank. */
  options(type: string): Entity[] {
    return [...this.content.entities.values()].filter((e) => e.type === type && this.isKnown(e.id));
  }

  openChapters(): Chapter[] {
    // In story order (files load alphabetically: chapter2.yaml came before chapters.yaml's Chapter 1).
    return this.content.chapters
      .filter((c) => !c.opens || evalCondition(c.opens, this.env()))
      .sort((a, b) => a.act - b.act || a.id.localeCompare(b.id, 'en', { numeric: true }));
  }

  assertions(ch: Chapter): Assertion[] {
    return ch.assertions.filter((a) => !a.if || evalCondition(a.if, this.env()));
  }

  private allOpen(): { ch: Chapter; a: Assertion }[] {
    return this.openChapters().flatMap((ch) => this.assertions(ch).map((a) => ({ ch, a })));
  }

  find(id: string): { ch: Chapter; a: Assertion } | undefined {
    for (const ch of this.content.chapters) for (const a of ch.assertions) if (a.id === id) return { ch, a };
    return undefined;
  }

  fills(id: string): Record<string, string> {
    return this.state().assertions[id]?.fills ?? {};
  }

  isConfirmed(id: string): boolean {
    return !!this.state().assertions[id]?.confirmed;
  }

  isCorrect(a: Assertion): boolean {
    const f = this.fills(a.id);
    return a.slots.every((s, i) => f[String(i)] === s.answer);
  }

  /** Fill (or clear) a blank, then run the batch check. Confirmed assertions are locked. */
  fill(assertionId: string, slot: number, entityId: string | null): BatchResult {
    const st = this.state();
    const cur = st.assertions[assertionId] ?? { fills: {}, confirmed: false };
    if (cur.confirmed) return { confirmed: [], correctPending: this.correctPending().length };
    const fills = { ...cur.fills };
    if (entityId === null) delete fills[String(slot)];
    else fills[String(slot)] = entityId;
    st.assertions[assertionId] = { ...cur, fills };
    return this.checkBatch();
  }

  private correctPending(): string[] {
    return this.allOpen()
      .filter(({ a }) => !this.isConfirmed(a.id) && this.isCorrect(a))
      .map(({ a }) => a.id);
  }

  checkBatch(): BatchResult {
    const pending = this.correctPending();
    const n = Math.floor(pending.length / TUNING.deduction.batchSize) * TUNING.deduction.batchSize;
    const confirm = pending.slice(0, n);
    const st = this.state();
    for (const id of confirm) {
      st.assertions[id] = { ...(st.assertions[id] ?? { fills: {} }), confirmed: true, confirmedDay: st.day };
      this.apply(this.find(id)?.a.onConfirm);
    }
    if (confirm.length) {
      for (const ch of this.content.chapters) {
        const all = this.assertions(ch);
        if (all.every((a) => this.isConfirmed(a.id)) && !st.flags[`chapter:${ch.id}`]) {
          st.flags[`chapter:${ch.id}`] = true;
          this.apply(ch.onComplete);
        }
      }
      this.onConfirm(confirm);
    }
    return { confirmed: confirm, correctPending: pending.length - n };
  }

  chapterStatus(ch: Chapter): { confirmed: number; total: number } {
    const all = this.assertions(ch);
    return { confirmed: all.filter((a) => this.isConfirmed(a.id)).length, total: all.length };
  }

  gateChapters(act: number): Chapter[] {
    return this.content.chapters.filter((c) => c.gate && c.act === act);
  }

  gateCount(act: number): number {
    return this.gateChapters(act).reduce((s, ch) => s + this.chapterStatus(ch).confirmed, 0);
  }

  gateMet(act: number): boolean {
    const need = GATE_THRESHOLD[act];
    return need === undefined || this.gateCount(act) >= need;
  }

  /**
   * Soft gate: if the act's threshold wasn't reached, an assist supplies the missing truths.
   * Returns the ids filled in (recorded as `assisted`, so the ending knows they were told, not certain).
   */
  assist(act: number): string[] {
    if (this.gateMet(act)) return [];
    const st = this.state();
    const need = (GATE_THRESHOLD[act] ?? 0) - this.gateCount(act);
    const out: string[] = [];
    for (const ch of this.gateChapters(act)) {
      for (const a of ch.assertions) {
        if (out.length >= need) break;
        if (this.isConfirmed(a.id)) continue;
        st.assertions[a.id] = {
          fills: Object.fromEntries(a.slots.map((s, i) => [String(i), s.answer])),
          confirmed: true,
          confirmedDay: st.day,
          assisted: true,
        };
        for (const s of a.slots) if (!st.knowledge.includes(s.answer)) st.knowledge.push(s.answer);
        this.apply(a.onConfirm);
        out.push(a.id);
      }
    }
    st.flags[`assisted:act${act}`] = true;
    return out;
  }

  /** "certain" unless any gate was assisted. */
  certainty(): 'certain' | 'told' {
    return Object.keys(this.state().flags).some((k) => k.startsWith('assisted:act')) ? 'told' : 'certain';
  }

  /** Render an assertion sentence with its current fills (blanks as ____). */
  sentence(a: Assertion): string {
    const f = this.fills(a.id);
    return render(a.text, this.tctx()).replace(/\[(\d)\]/g, (_, i: string) => (f[i] ? this.label(f[i] as string) : '______'));
  }
}
