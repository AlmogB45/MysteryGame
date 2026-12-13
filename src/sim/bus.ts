/**
 * Tiny typed event bus between the simulation and the presentation layer.
 * The sim emits; scenes subscribe. No Phaser here.
 */

export interface SimEvents {
  'meter.changed': { meter: string; from: number; to: number; reason: string };
  'case.opened': { caseId: string };
  'case.closed': { caseId: string; stamp: string; correct: boolean };
  'finding.added': { caseId: string; findingId: string; text: string };
  'thread.pulled': { caseId: string; threadId: string; result: string };
  /** Round 14: the lamp showed a figure written over, or the UV bulb a VOID. */
  'doc.revealed': { docId: string; what: 'overwritten' | 'void' };
  'assertion.confirmed': { ids: string[] };
  'feed.deleted': { postId: string };
  'tube.arrived': { itemId: string };
  'phone.ring': { callId: string };
  'day.started': { day: number };
  'day.ended': { day: number };
  'knowledge.learned': { entityIds: string[] };
  'flag.set': { flag: string; value: unknown };
  'toast': { text: string; kind?: 'info' | 'good' | 'bad' };
}

type Handler<T> = (payload: T) => void;

export class EventBus<E extends object = SimEvents> {
  private handlers = new Map<keyof E, Set<Handler<never>>>();

  on<K extends keyof E>(event: K, handler: Handler<E[K]>): () => void {
    let set = this.handlers.get(event);
    if (!set) {
      set = new Set();
      this.handlers.set(event, set);
    }
    set.add(handler as Handler<never>);
    return () => this.off(event, handler);
  }

  off<K extends keyof E>(event: K, handler: Handler<E[K]>): void {
    this.handlers.get(event)?.delete(handler as Handler<never>);
  }

  emit<K extends keyof E>(event: K, payload: E[K]): void {
    const set = this.handlers.get(event);
    if (!set) return;
    for (const h of [...set]) (h as Handler<E[K]>)(payload);
  }

  clear(): void {
    this.handlers.clear();
  }
}
