/**
 * Builders that turn Ledger records into clean documents (errors are injected afterwards).
 */
import { Rng } from '../rng/rng';
import { addDays, formatOfficial, type GameDate } from '../calendar/calendar';
import type { Citizen, LedgerRecord, Population } from '../population/types';
import { districtName, recordValue } from './analyze';
import type { Doc } from './types';
import { PORTRAIT_COUNTS, HAIR_HINTS, type PortraitSpec } from '../../ui/portraitLayout';

let docSeq = 0;
export function docId(prefix: string): string {
  docSeq = (docSeq + 1) % 1_000_000;
  return `${prefix}${docSeq}`;
}
export function resetDocIds(): void {
  docSeq = 0;
}

const HAIR_TINTS = [0x2a1e16, 0x4a3424, 0x6a4a2a, 0x8a5a2a, 0xb08a50, 0xc8a870, 0x3a2a20, 0x5a4030];
const OLD_TINTS = [0xc8c8c0, 0xd8d8d8, 0xa8a8a0, 0xe8e8e8];
const CLOTH_TINTS = [
  0x3a3e4a, 0x4a4038, 0x5e6b52, 0x6a5a48, 0x3b4a6b, 0x5a5754, 0x6a6e72, 0x7a6a50, 0x4a3a3a, 0x2a2e3a,
];

/** Deterministic portrait for a citizen (same face every time they appear). */
export function portraitFor(
  c: Citizen,
  on: GameDate,
): PortraitSpec & { hair: number; clothes: number; hairTint: number; clothesTint: number } {
  const rng = new Rng(`portrait/${c.id}/${c.portrait}`);
  const age = on.y - c.birth.y;
  const old = age >= 58;
  let hair: number;
  if (old) hair = c.sex === 'f' ? rng.pick([14, 15, 10]) : rng.pick([12, 13, 15]);
  else if (c.sex === 'f') hair = rng.chance(0.65) ? rng.pick(HAIR_HINTS.long) : rng.pick(HAIR_HINTS.short);
  else hair = rng.pick(HAIR_HINTS.short);
  let extra: number;
  const r = rng.next();
  if (c.sex === 'm')
    extra =
      r < 0.15 ? 1 : r < 0.25 ? 4 : r < 0.35 ? 5 : r < 0.43 ? 2 : r < 0.48 ? 7 : r < 0.52 && old ? 8 : 0;
  else extra = r < 0.15 ? 6 : r < 0.25 ? 3 : r < 0.33 ? 2 : 0;
  const occ = c.occupation;
  let clothes = rng.int(0, PORTRAIT_COUNTS.clothes - 1);
  if (/miner|slate|labourer|hand|docker|fisherman/.test(occ)) clothes = rng.pick([2, 4, 8]);
  else if (/clerk|civil|lawyer|registrar|teacher/.test(occ)) clothes = rng.pick([0, 3, 6]);
  else if (/nurse/.test(occ)) clothes = 5;
  else if (/signal|porter|driver|fireman|conductor/.test(occ)) clothes = rng.pick([7, 9]);
  return {
    head: rng.int(0, PORTRAIT_COUNTS.head - 1),
    eyes: old ? rng.pick([1, 5, 4]) : rng.int(0, PORTRAIT_COUNTS.eyes - 1),
    mouth: rng.int(0, PORTRAIT_COUNTS.mouth - 1),
    hair,
    extra,
    clothes,
    hairTint: old ? rng.pick(OLD_TINTS) : rng.pick(HAIR_TINTS),
    clothesTint: rng.pick(CLOTH_TINTS),
  };
}

export function idBooklet(rec: LedgerRecord, cit: Citizen, today: GameDate, rng: Rng): Doc {
  const expiry = addDays(today, rng.int(120, 3000));
  const p = portraitFor(cit, today);
  return {
    id: docId('id'),
    type: 'id_booklet',
    roles: { subject: cit.id },
    values: {
      name: `${rec.given} ${rec.surname}`,
      ledgerNo: rec.ledgerNo,
      birth: formatOfficial(rec.birth),
      district: districtName(rec.district),
      expiry: formatOfficial(expiry),
      address: rec.address,
    },
    sealed: true,
    photo: { ...p, hair: p.hair, clothes: p.clothes },
    stamps: [],
  };
}

export function birthCert(rec: LedgerRecord, cit: Citizen, pop: Population): Doc {
  const parents = cit.parentIds.map((id) => pop.byId.get(id)).filter(Boolean) as Citizen[];
  const father = parents.find((p) => p.sex === 'm');
  const mother = parents.find((p) => p.sex === 'f');
  return {
    id: docId('bc'),
    type: 'birth_cert',
    roles: { subject: cit.id },
    values: {
      name: `${rec.given} ${rec.surname}`,
      birth: formatOfficial(rec.birth),
      district: districtName(cit.district),
      father: father ? `${father.given} ${father.surname}` : 'Not recorded',
      mother: mother ? `${mother.given} ${mother.maiden ?? mother.surname}` : 'Not recorded',
      ledgerNo: rec.ledgerNo,
    },
    sealed: true,
    stamps: [],
  };
}

export function ledgerExtract(rec: LedgerRecord, redact: (field: string) => boolean): Doc {
  const v = (k: string, s: string) => (redact(k) ? '████████' : s);
  return {
    id: docId('lx'),
    type: 'ledger_extract',
    roles: { subject: rec.citizenId },
    values: {
      name: v('name', `${rec.given} ${rec.surname}`),
      ledgerNo: v('ledgerNo', rec.ledgerNo),
      birth: v('birth', formatOfficial(rec.birth)),
      district: v('district', recordValue(rec, 'district') ?? districtName(rec.district)),
      status: v('status', rec.status === 'alive' ? 'Living' : 'Deceased'),
      address: v('address', rec.address),
      died: v('died', rec.deathDate ? formatOfficial(rec.deathDate) : '—'),
      class: v('class', rec.qclass ? 'Q' : 'General'),
    },
    stamps: [],
    reference: true,
    noteTitle: `Ledger extract: ${rec.given} ${rec.surname}`,
  };
}

export function remembranceFile(rec: LedgerRecord, burial: string): Doc {
  return {
    id: docId('rf'),
    type: 'remembrance_file',
    roles: { lost: rec.citizenId },
    values: {
      name: `${rec.given} ${rec.surname}`,
      ledgerNo: rec.ledgerNo,
      birth: formatOfficial(rec.birth),
      deathDate: rec.deathDate ? formatOfficial(rec.deathDate) : '—',
      place: rec.deathPlace ?? '—',
      cause: rec.deathCause ?? '—',
      burial,
      class: rec.qclass ? 'Q' : 'General',
    },
    stamps: [],
  };
}

export function signatureOf(name: string): string {
  // Signatures are written as initial + surname in the handwriting face.
  const parts = name.split(' ');
  return parts.length > 1 ? `${parts[0]?.[0]}. ${parts.slice(1).join(' ')}` : name;
}
