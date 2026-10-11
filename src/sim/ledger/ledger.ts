/**
 * The Civic Ledger as the game sees it: generated records + the amendments made during play.
 * Also the terminal's query engine (with clearance redaction and logging hooks).
 */
import { parseOfficial } from '../calendar/calendar';
import type { LedgerAmendment } from '../state';
import { CLEARANCE_ORDER, type Clearance, type LedgerRecord, type Population } from '../population/types';

export interface LedgerQuery {
  name?: string;
  ledgerNo?: string;
  district?: string;
  bornFrom?: number;
  bornTo?: number;
  register?: 'civic' | 'heron';
}

export interface QueryResult {
  records: LedgerRecord[];
  truncated: boolean;
  restricted: boolean;
  qclass: boolean;
}

const MAX_RESULTS = 8;

export class LedgerView {
  private cache = new Map<string, LedgerRecord>();

  constructor(
    readonly pop: Population,
    private amendments: LedgerAmendment[],
  ) {}

  invalidate(): void {
    this.cache.clear();
  }

  private apply(rec: LedgerRecord): LedgerRecord {
    const mine = this.amendments.filter((a) => a.citizenId === rec.citizenId && (a.field.startsWith(`${rec.key}:`) || (!a.field.includes(':') && rec.key === `civic:${rec.citizenId}`)));
    if (!mine.length) return rec;
    const out: LedgerRecord = { ...rec, notes: [...rec.notes] };
    for (const a of mine) {
      const field = a.field.includes(':') ? a.field.split(':').pop()! : a.field;
      switch (field) {
        case 'status':
          out.status = a.to === 'dead' ? 'dead' : 'alive';
          if (out.status === 'alive') {
            out.deathDate = null;
            out.deathCause = null;
            out.deathPlace = null;
          }
          break;
        case 'deathDate':
          out.deathDate = parseOfficial(a.to);
          break;
        case 'deathCause':
          out.deathCause = a.to;
          break;
        case 'deathPlace':
          out.deathPlace = a.to;
          break;
        case 'given':
          out.given = a.to;
          break;
        case 'surname':
          out.surname = a.to;
          break;
        case 'birth':
          out.birth = parseOfficial(a.to) ?? out.birth;
          break;
        case 'address':
          out.address = a.to;
          break;
        case 'district':
          out.district = a.to;
          break;
        case 'qclass':
          out.qclass = a.to === 'true';
          break;
        case 'clearance':
          out.clearance = a.to as Clearance;
          break;
        case 'note':
          out.notes.push(a.to);
          break;
      }
    }
    return out;
  }

  record(key: string): LedgerRecord | undefined {
    const cached = this.cache.get(key);
    if (cached) return cached;
    const cid = key.split(':')[1] ?? '';
    const base = this.pop.recordsByCitizen.get(cid)?.find((r) => r.key === key);
    if (!base) return undefined;
    const r = this.apply(base);
    this.cache.set(key, r);
    return r;
  }

  civic(citizenId: string): LedgerRecord | undefined {
    return this.record(`civic:${citizenId}`);
  }

  heron(citizenId: string): LedgerRecord | undefined {
    return this.record(`heron:${citizenId}`);
  }

  allFor(citizenId: string): LedgerRecord[] {
    return (this.pop.recordsByCitizen.get(citizenId) ?? []).map((r) => this.record(r.key) as LedgerRecord);
  }

  query(q: LedgerQuery): QueryResult {
    const register = q.register ?? 'civic';
    const name = q.name?.trim().toLowerCase();
    const no = q.ledgerNo?.replace(/\s+/g, '').toUpperCase();
    const hits: LedgerRecord[] = [];
    for (const base of this.pop.records) {
      if (base.register !== register) continue;
      const r = this.record(base.key) as LedgerRecord;
      if (no && r.ledgerNo.replace(/\s+/g, '').toUpperCase() !== no) continue;
      if (name) {
        const full = `${r.given} ${r.surname}`.toLowerCase();
        const parts = name.split(' ').filter(Boolean);
        if (!parts.every((p) => full.includes(p))) continue;
      }
      if (q.district && r.district !== q.district) continue;
      if (q.bornFrom !== undefined && r.birth.y < q.bornFrom) continue;
      if (q.bornTo !== undefined && r.birth.y > q.bornTo) continue;
      if (!no && !name && !q.district) continue; // refuse empty queries
      hits.push(r);
      if (hits.length > MAX_RESULTS * 4) break;
    }
    hits.sort((a, b) => a.surname.localeCompare(b.surname) || a.given.localeCompare(b.given));
    return {
      records: hits.slice(0, MAX_RESULTS),
      truncated: hits.length > MAX_RESULTS,
      restricted: hits.some((r) => r.clearance !== 'grey'),
      qclass: hits.some((r) => r.qclass),
    };
  }
}

export function clearanceAtLeast(have: Clearance, need: Clearance): boolean {
  return CLEARANCE_ORDER.indexOf(have) >= CLEARANCE_ORDER.indexOf(need);
}
