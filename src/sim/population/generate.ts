/**
 * Seeded population of Anselbury: households across the listed districts, the Quieting's real deaths,
 * the Selection (staged deaths in the civic Ledger, new lives in the Heron Register), authored
 * story citizens and the player's family. Deterministic from the seed. Not saved; regenerated.
 */
import { Rng } from '../rng/rng';
import { parseOfficial, type GameDate, formatOfficial } from '../calendar/calendar';
import type { Content } from '../../content/loader';
import type { CitizenDef, LedgerOverride } from '../../content/schemas';
import type { FamilyConfig, Sex } from '../state';
import { familyDates } from '../family/family';
import { TUNING } from '../tuning';
import type { Citizen, Household, LedgerRecord, Population, StagedEvent, Clearance } from './types';

/**
 * The deaths of the winter of 379 (Round 16, docs/STORY_BIBLE.md). The selected were recorded dead in one of two
 * ways: killed outright when "the 6:10 Excursion Special came off the line in the Wren cutting" (14.XI.379), or
 * among the "survivors" lost in the St. Ide's fire (3.XII.379). The fever and the famine came after, for real.
 */
export const STAGED: Record<StagedEvent, { date: GameDate; cause: string; place: string }> = {
  train: { date: { y: 379, m: 11, d: 14 }, cause: 'Railway accident', place: 'Wren Cutting (the 6:10 Excursion Special)' },
  stides: { date: { y: 379, m: 12, d: 3 }, cause: 'Fire', place: "St. Ide's Hospital, Ostrel" },
  wren: { date: { y: 379, m: 12, d: 20 }, cause: 'Grey Fever', place: 'Wren Bridge quarantine ward' },
  lottery: { date: { y: 380, m: 1, d: 18 }, cause: 'Grey Fever', place: 'Ostrel (the winter ground)' },
  corrow: { date: { y: 379, m: 12, d: 19 }, cause: 'Grey Fever', place: 'Corrow General Hospital' },
};

export const ESSENTIAL_TRADES = ['teacher', 'nurse', 'baker', 'seedsman'];
/** The week before the Jubilee excursion: the Board's order withdrawing the chosen from the school rolls. */
const SELECTION_DATE: GameDate = { y: 379, m: 11, d: 7 };

export const PLAYER_IDS = {
  protagonist: 'player',
  spouse: 'player_spouse',
  child: (i: number) => `player_child${i + 1}`,
};

function ageOn(birth: GameDate, on: GameDate): number {
  let a = on.y - birth.y;
  if (on.m < birth.m || (on.m === birth.m && on.d < birth.d)) a--;
  return a;
}

function randomDate(rng: Rng, y0: number, y1: number): GameDate {
  return { y: rng.int(y0, y1), m: rng.int(1, 12), d: rng.int(1, 28) };
}

function dateBetween(rng: Rng, a: GameDate, b: GameDate): GameDate {
  // Coarse but deterministic: pick month/day within year range bounds.
  const y = rng.int(a.y, b.y);
  const mMin = y === a.y ? a.m : 1;
  const mMax = y === b.y ? b.m : 12;
  const m = rng.int(mMin, Math.max(mMin, mMax));
  return { y, m, d: rng.int(1, 28) };
}

class Builder {
  citizens: Citizen[] = [];
  byId = new Map<string, Citizen>();
  households: Household[] = [];
  usedNos = new Set<string>();
  usedHandles = new Set<string>();
  nextId = 1;

  constructor(
    readonly rng: Rng,
    readonly content: Content,
    /** Full names that belong to story people (authored citizens, the family): no stranger may carry one. */
    readonly reserved: ReadonlySet<string> = new Set(),
  ) {}

  /**
   * A stranger who drew a story person's name (a second "Hester Vane" at the window on day 16) takes the
   * next given name in the pool instead. No dice are thrown, so everyone else in the town stays who they
   * were in existing saves.
   */
  freeGiven(given: string, surname: string, sex: Sex): string {
    if (!this.reserved.has(`${given} ${surname}`)) return given;
    const names = this.content.populationNames;
    const pool = sex === 'm' ? names.male : names.female;
    const at = Math.max(0, pool.indexOf(given));
    for (let k = 1; k <= pool.length; k++) {
      const g = pool[(at + k) % pool.length]!;
      if (!this.reserved.has(`${g} ${surname}`)) return g;
    }
    return given;
  }

  ledgerNo(prefix: string): string {
    for (;;) {
      const a = this.rng.int(1000, 9999);
      const b = this.rng.int(0, 9999);
      const no = `${prefix} ${a}-${String(b).padStart(4, '0')}`;
      if (!this.usedNos.has(no)) {
        this.usedNos.add(no);
        return no;
      }
    }
  }

  handle(given: string, surname: string, district: string, birth: GameDate): string {
    const g = given.toLowerCase(),
      s = surname.toLowerCase().replace(/[^a-z]/g, '');
    const d = district.slice(0, 3);
    const options = [`${g[0]}.${s}`, `${s}_${d}`, `${g}${birth.y % 100}`, `${g}.${s}`, `${s}${g[0]}`, `${g}_of_${d}`];
    for (const o of this.rng.shuffle(options)) {
      if (!this.usedHandles.has(o)) {
        this.usedHandles.add(o);
        return o;
      }
    }
    const h = `${g}${this.rng.int(10, 999)}`;
    this.usedHandles.add(h);
    return h;
  }

  postal(district: string): string {
    const d = this.content.districtById.get(district);
    const prefix = district === 'upper' ? 'OS' : (d?.prefix ?? 'XX');
    const ranges = d?.postal ?? [[1, 10]];
    const [lo, hi] = this.rng.pick(ranges);
    return `${prefix} ${this.rng.int(lo, hi)}`;
  }

  add(c: Omit<Citizen, 'id' | 'handle' | 'portrait'> & { id?: string; handle?: string }): Citizen {
    const id = c.id ?? `c${this.nextId++}`;
    const given = c.id ? c.given : this.freeGiven(c.given, c.surname, c.sex);
    const full: Citizen = {
      ...c,
      given,
      // Callers spread a shared template ({ ...base }); without fresh arrays every member of a
      // household shared one childIds list, so children listed themselves as their own children.
      parentIds: [...c.parentIds],
      childIds: [...c.childIds],
      id,
      handle: c.handle ?? this.handle(given, c.surname, c.district, c.birth),
      portrait: this.rng.int(1, 2 ** 30),
    };
    this.citizens.push(full);
    this.byId.set(id, full);
    return full;
  }
}

function occupationFor(b: Builder, district: string, age: number, sex: Sex): string {
  if (age < 15) return 'pupil';
  if (age >= 68) return 'retired';
  const d = b.content.districtById.get(district);
  const occ = Object.entries(d?.occupations ?? { clerk: 1 });
  let pick = b.rng.weighted(occ, ([, w]) => w)[0];
  if (pick === 'retired' && age < 60) pick = sex === 'f' ? 'seamstress' : 'labourer';
  return pick;
}

function surnamePool(b: Builder, district: string): string[] {
  const n = b.content.populationNames;
  const local = n.district[district] ?? [];
  return [...n.common, ...local, ...local];
}

function genHousehold(b: Builder, district: string, hid: string): void {
  const rng = b.rng;
  const names = b.content.populationNames;
  const d = b.content.districtById.get(district);
  const street = rng.pick(d?.streets ?? ['High Street']);
  const houseNo = rng.int(1, 140);
  const postal = b.postal(district);
  const surname = rng.pick(surnamePool(b, district));
  const hh: Household = { id: hid, district, street, houseNo, postal, memberIds: [] };
  const flat = rng.chance(0.3) ? rng.int(1, 6) : null;
  const base = { district, street, houseNo, flat, postal, householdId: hid, spouseId: null, parentIds: [], childIds: [], maiden: null, truth: 'alive' as const, trueDeath: null, trueDeathCause: null, story: null, selection: null };

  const roll = rng.next();
  const fever = () => rng.weighted([0, 1, 2, 3, 4], (k) => [12, 25, 30, 20, 13][k] as number);
  if (roll < 0.62) {
    // Family: couple with children
    const fatherBirth = randomDate(rng, 318, 360);
    const motherBirth = { ...randomDate(rng, fatherBirth.y - 3, fatherBirth.y + 6) };
    const father = b.add({ ...base, given: rng.pick(names.male), surname, sex: 'm', birth: fatherBirth, occupation: occupationFor(b, district, ageOn(fatherBirth, { y: 388, m: 3, d: 2 }), 'm'), feverIndex: fever() });
    const mother = b.add({ ...base, given: rng.pick(names.female), surname, sex: 'f', birth: motherBirth, occupation: occupationFor(b, district, ageOn(motherBirth, { y: 388, m: 3, d: 2 }), 'f'), feverIndex: fever(), maiden: rng.pick(surnamePool(b, rng.pick(['corrow', 'saltmere', 'kessmoor', 'fennick', 'hallow', 'varrow', 'ostrel']))) });
    father.spouseId = mother.id;
    mother.spouseId = father.id;
    hh.memberIds.push(father.id, mother.id);
    const nKids = rng.int(1, 4);
    const firstKid = motherBirth.y + rng.int(19, 26);
    let y = firstKid;
    for (let k = 0; k < nKids && y <= 387; k++) {
      const sex: Sex = rng.chance(0.5) ? 'm' : 'f';
      const birth = { y, m: rng.int(1, 12), d: rng.int(1, 28) };
      // Ostrel tested its children first and most broadly: many more were classed F0.
      const fi = district === 'ostrel' && birth.y >= 365 && birth.y <= 374 ? rng.weighted([0, 1, 2, 3, 4], (q) => [35, 20, 22, 14, 9][q] as number) : fever();
      const kid = b.add({ ...base, given: rng.pick(sex === 'm' ? names.male : names.female), surname, sex, birth, occupation: occupationFor(b, district, ageOn(birth, { y: 388, m: 3, d: 2 }), sex), feverIndex: fi, parentIds: [father.id, mother.id] });
      father.childIds.push(kid.id);
      mother.childIds.push(kid.id);
      hh.memberIds.push(kid.id);
      y += rng.int(1, 4);
    }
  } else if (roll < 0.82) {
    // Older couple
    const hb = randomDate(rng, 300, 335);
    const wb = randomDate(rng, hb.y - 2, hb.y + 4);
    const h = b.add({ ...base, given: rng.pick(names.male), surname, sex: 'm', birth: hb, occupation: occupationFor(b, district, ageOn(hb, { y: 388, m: 3, d: 2 }), 'm'), feverIndex: fever() });
    const w = b.add({ ...base, given: rng.pick(names.female), surname, sex: 'f', birth: wb, occupation: occupationFor(b, district, ageOn(wb, { y: 388, m: 3, d: 2 }), 'f'), feverIndex: fever(), maiden: rng.pick(names.common) });
    h.spouseId = w.id;
    w.spouseId = h.id;
    hh.memberIds.push(h.id, w.id);
  } else {
    const sex: Sex = rng.chance(0.5) ? 'm' : 'f';
    const birth = randomDate(rng, 310, 368);
    const p = b.add({ ...base, given: rng.pick(sex === 'm' ? names.male : names.female), surname, sex, birth, occupation: occupationFor(b, district, ageOn(birth, { y: 388, m: 3, d: 2 }), sex), feverIndex: fever() });
    hh.memberIds.push(p.id);
  }
  b.households.push(hh);
}

/** Apply real Quieting deaths (fever, famine) and later natural deaths. */
function applyMortality(b: Builder): void {
  const rng = b.rng.fork('mortality');
  // The fever and the famine came after the excursion, that winter (Round 16).
  const q0: GameDate = { y: 379, m: 12, d: 1 },
    q1: GameDate = { y: 380, m: 3, d: 20 };
  for (const c of b.citizens) {
    if (c.story) continue;
    const d = b.content.districtById.get(c.district);
    const aliveThen = c.birth.y < 379 || (c.birth.y === 379 && c.birth.m < 12);
    if (aliveThen && rng.chance((d?.mortality ?? 0.1) * (c.feverIndex >= 3 ? 1.4 : 0.7))) {
      c.truth = 'dead';
      c.trueDeath = dateBetween(rng, q0, q1);
      c.trueDeathCause = rng.pick(['Grey Fever', 'Grey Fever', 'Grey Fever', 'Want of food', 'Fever complications']);
      continue;
    }
    if (c.birth.y < 322 && rng.chance(0.4)) {
      c.truth = 'dead';
      c.trueDeath = randomDate(rng, 375, 387);
      c.trueDeathCause = rng.pick(['Old age', 'Pneumonia', 'Heart failure', 'Chest complaint']);
    }
  }
}

/** The Selection: F0 children under 12 (and their mothers), essential trades, and a corrupt few. */
function applySelection(b: Builder): void {
  const rng = b.rng.fork('selection');
  // School age at the health checks of summer 379 (four to fourteen).
  const under12 = (c: Citizen) => c.birth.y >= 365 && (c.birth.y < 375 || (c.birth.y === 375 && c.birth.m <= 6));
  for (const hh of b.households) {
    const members = hh.memberIds.map((id) => b.byId.get(id) as Citizen).filter((c) => !c.story);
    const alive = (c: Citizen) => c.truth === 'alive';
    if (hh.district === 'ostrel' || hh.district === 'hallow') {
      const pure = members.filter((c) => under12(c) && c.feverIndex === 0 && alive(c));
      if (pure.length) {
        const event: StagedEvent = rng.pick(['stides', 'stides', 'train'] as StagedEvent[]);
        for (const kid of pure) kid.selection = { event, reason: 'pure' };
        const mother = members.find((c) => c.sex === 'f' && c.childIds.includes(pure[0]!.id) && alive(c));
        if (mother) mother.selection = { event, reason: 'guardian' };
      }
      for (const c of members) {
        if (!c.selection && alive(c) && ESSENTIAL_TRADES.includes(c.occupation) && c.birth.y >= 322 && c.birth.y <= 352 && rng.chance(0.3)) {
          c.selection = { event: rng.pick(['stides', 'train'] as StagedEvent[]), reason: 'trade' };
        }
      }
    } else if (hh.district === 'corrow') {
      const official = members.some((c) => c.occupation === 'civil servant');
      if (official) {
        const kids = members.filter((c) => under12(c) && c.feverIndex <= 2 && alive(c));
        if (kids.length && rng.chance(0.4)) {
          for (const k of kids) k.selection = { event: 'corrow', reason: k.feverIndex === 0 ? 'pure' : 'corrupt' };
          const mother = members.find((c) => c.sex === 'f' && c.childIds.includes(kids[0]!.id) && alive(c));
          if (mother) mother.selection = { event: 'corrow', reason: 'guardian' };
        }
      }
    }
  }
  for (const c of b.citizens) if (c.selection) c.truth = 'upper';
}

function addressOf(c: Citizen): string {
  return `${c.houseNo} ${c.street}${c.flat ? `, flat ${c.flat}` : ''}`;
}

const UPPER_STREETS = ['Orchard Square', 'Quince Rows', 'Bell Lane', 'Heron Walk', 'Reservoir Road', 'Seed Room Yard', 'School Path', 'Concert Green', "Wendel's Rise"];

function buildRecords(b: Builder): LedgerRecord[] {
  const records: LedgerRecord[] = [];
  const rng = b.rng.fork('records');
  const heronNos = new Set<string>();
  const heronNo = () => {
    for (;;) {
      const no = `HR ${rng.int(1000, 9999)}-${String(rng.int(0, 9999)).padStart(4, '0')}`;
      if (!heronNos.has(no)) {
        heronNos.add(no);
        return no;
      }
    }
  };
  for (const c of b.citizens) {
    if (c.story) continue; // authored citizens build their own records
    const prefix = b.content.districtById.get(c.district)?.prefix ?? 'XX';
    const no = b.ledgerNo(prefix);
    const rec: LedgerRecord = {
      key: `civic:${c.id}`,
      register: 'civic',
      citizenId: c.id,
      ledgerNo: no,
      given: c.given,
      surname: c.surname,
      sex: c.sex,
      birth: c.birth,
      district: c.district,
      address: addressOf(c),
      postal: c.postal,
      occupation: c.occupation,
      status: c.truth === 'alive' ? 'alive' : 'dead',
      deathDate: c.trueDeath,
      deathCause: c.trueDeathCause,
      deathPlace: c.truth === 'dead' ? b.content.districtById.get(c.district)?.name ?? null : null,
      qclass: false,
      clearance: 'grey',
      maiden: c.maiden,
      spouseNo: null,
      feverIndex: c.feverIndex,
      notes: [],
    };
    if (c.selection) {
      const ev = STAGED[c.selection.event];
      rec.status = 'dead';
      rec.deathDate = ev.date;
      rec.deathCause = ev.cause;
      rec.deathPlace = ev.place;
      rec.qclass = c.district === 'ostrel';
      rec.clearance = 'grey';
    }
    const qDeath = rec.status === 'dead' && rec.deathDate && rec.deathDate.y >= 379 && rec.deathDate.y <= 380 && c.district === 'ostrel';
    if (qDeath) rec.qclass = true;
    records.push(rec);

    // Heron Register: the selected (alive above) …
    if (c.selection) {
      const mother = c.parentIds.map((id) => b.byId.get(id)).find((p) => p?.sex === 'f');
      const heronSurname = c.selection.reason === 'guardian' && c.maiden ? c.maiden : c.selection.reason === 'pure' && mother?.maiden ? mother.maiden : c.surname;
      records.push({
        ...rec,
        key: `heron:${c.id}`,
        register: 'heron',
        ledgerNo: heronNo(),
        surname: heronSurname,
        district: 'upper',
        address: `${rng.int(1, 60)} ${rng.pick(UPPER_STREETS)}`,
        postal: `OS ${rng.int(40, 49)}`,
        occupation: c.birth.y >= 367 ? 'student' : c.selection.reason === 'trade' ? c.occupation : rng.pick(['orchard hand', 'seed room hand', 'teacher', 'student', 'nurse']),
        status: 'alive',
        deathDate: null,
        deathCause: null,
        deathPlace: null,
        qclass: false,
        clearance: 'heron',
        notes: [`Selected ${formatOfficial(SELECTION_DATE)} (${c.selection.reason === 'corrupt' ? 'by Board instruction' : c.selection.reason}).`],
      });
    }
  }
  // … and the left-behind relatives of the selected, recorded dead in the Heron Register.
  for (const c of b.citizens) {
    if (c.story || c.selection || c.truth !== 'alive') continue;
    const relatedSelected = [...c.childIds, c.spouseId ?? ''].some((id) => b.byId.get(id)?.selection);
    if (!relatedSelected) continue;
    const civic = records.find((r) => r.key === `civic:${c.id}`) as LedgerRecord;
    records.push({
      ...civic,
      key: `heron:${c.id}`,
      register: 'heron',
      ledgerNo: heronNo(),
      status: 'dead',
      deathDate: { y: 379, m: 12, d: rng.int(10, 30) },
      deathCause: 'Grey Fever',
      deathPlace: 'Ostrel (below)',
      qclass: false,
      clearance: 'heron',
      notes: ['Recorded for the family.'],
    });
  }
  return records;
}

// ------------------------------------------------------------- authored + family

function defDate(s: string): GameDate {
  return parseOfficial(s) as GameDate;
}

function overrideRecord(base: LedgerRecord, o: LedgerOverride | undefined): LedgerRecord {
  if (!o) return base;
  return {
    ...base,
    status: o.status ?? base.status,
    deathDate: o.deathDate ? defDate(o.deathDate) : o.status === 'alive' ? null : base.deathDate,
    deathCause: o.cause ?? (o.status === 'alive' ? null : base.deathCause),
    deathPlace: o.place ?? (o.status === 'alive' ? null : base.deathPlace),
    qclass: o.qclass ?? base.qclass,
    clearance: (o.clearance as Clearance | undefined) ?? base.clearance,
    given: o.given ?? base.given,
    surname: o.surname ?? base.surname,
    birth: o.birth ? defDate(o.birth) : base.birth,
    district: o.district ?? base.district,
    address: o.address ?? base.address,
    postal: o.postal ?? base.postal,
    notes: o.notes ?? base.notes,
  };
}

function injectAuthored(b: Builder, defs: CitizenDef[], records: LedgerRecord[]): void {
  for (const def of defs) {
    const birth = defDate(def.born);
    const [no, ...street] = def.address.split(' ');
    const c = b.add({
      id: def.id,
      given: def.given,
      surname: def.surname,
      sex: def.sex,
      birth,
      district: def.district,
      street: street.join(' '),
      houseNo: Number(no) || 1,
      flat: null,
      postal: def.postal,
      occupation: def.occupation,
      householdId: `hh_${def.id}`,
      spouseId: def.spouse ?? null,
      parentIds: def.parents,
      childIds: [],
      maiden: def.maiden ?? null,
      feverIndex: def.fever,
      truth: def.truth,
      trueDeath: def.trueDeath ? defDate(def.trueDeath) : null,
      trueDeathCause: def.trueCause ?? null,
      story: def.id,
      selection: null,
      handle: def.handle,
    });
    b.usedNos.add(def.ledgerNo);
    const base: LedgerRecord = {
      key: `civic:${c.id}`,
      register: 'civic',
      citizenId: c.id,
      ledgerNo: def.ledgerNo,
      given: def.given,
      surname: def.surname,
      sex: def.sex,
      birth,
      district: def.district,
      address: def.address,
      postal: def.postal,
      occupation: def.occupation,
      status: def.truth === 'dead' ? 'dead' : 'alive',
      deathDate: c.trueDeath,
      deathCause: c.trueDeathCause,
      deathPlace: null,
      qclass: false,
      clearance: 'grey',
      maiden: def.maiden ?? null,
      spouseNo: null,
      feverIndex: def.fever,
      notes: [],
    };
    records.push(overrideRecord(base, def.ledger));
    def.extraRecords.forEach((x, i) => {
      records.push({ ...overrideRecord(base, x), key: `civic:${c.id}:x${i}`, ledgerNo: x.ledgerNo, occupation: x.occupation ?? base.occupation });
    });
    if (def.heron) {
      records.push({
        ...overrideRecord({ ...base, clearance: 'heron', register: 'heron', key: `heron:${c.id}`, district: 'upper' }, def.heron),
        ledgerNo: def.heron.ledgerNo ?? `HR ${1000 + b.citizens.length}-${String(b.citizens.length * 7).padStart(4, '0')}`,
        occupation: def.heron.occupation ?? base.occupation,
      });
    }
  }
  // Link children + spouses both ways.
  for (const def of defs) {
    for (const p of def.parents) b.byId.get(p)?.childIds.push(def.id);
    if (def.spouse) {
      const s = b.byId.get(def.spouse);
      if (s && !s.spouseId) s.spouseId = def.id;
    }
  }
}

/** The player-named family: he is alive below; they are alive above; each recorded dead to the other. */
function injectFamily(b: Builder, seed: string, family: FamilyConfig, records: LedgerRecord[]): void {
  const dates = familyDates(seed, family);
  const rng = b.rng.fork('family-records');
  const common = { district: 'ostrel', street: 'Cinder Lane', houseNo: 14, postal: 'OS 22', householdId: 'hh_player', truth: 'alive' as const, trueDeath: null, trueDeathCause: null, selection: null };
  const he = b.add({ ...common, id: PLAYER_IDS.protagonist, given: family.protagonist, surname: family.surname, sex: 'm', birth: dates.protagonistBirth, flat: 3, occupation: 'clerk', spouseId: PLAYER_IDS.spouse, parentIds: [], childIds: [], maiden: null, feverIndex: 2, story: 'protagonist' });
  const she = b.add({ ...common, id: PLAYER_IDS.spouse, given: family.spouse, surname: family.surname, sex: 'f', birth: dates.spouseBirth, flat: 3, occupation: 'seedswoman', spouseId: he.id, parentIds: [], childIds: [], maiden: family.maiden, feverIndex: 1, story: 'spouse', truth: 'upper' });
  she.selection = { event: 'stides', reason: 'guardian' };
  const kids = family.children.map((ch, i) => {
    const k = b.add({ ...common, id: PLAYER_IDS.child(i), given: ch.given, surname: family.surname, sex: ch.sex, birth: dates.childBirths[i] as GameDate, flat: 3, occupation: 'student', spouseId: null, parentIds: [he.id, she.id], childIds: [], maiden: null, feverIndex: 0, story: `child${i + 1}`, truth: 'upper' });
    k.selection = { event: 'stides', reason: 'pure' };
    return k;
  });
  he.childIds = kids.map((k) => k.id);
  she.childIds = kids.map((k) => k.id);
  const heNo = b.ledgerNo('OS');
  const sheNo = b.ledgerNo('OS');
  const base = (c: Citizen, no: string): LedgerRecord => ({
    key: `civic:${c.id}`,
    register: 'civic',
    citizenId: c.id,
    ledgerNo: no,
    given: c.given,
    surname: c.surname,
    sex: c.sex,
    birth: c.birth,
    district: 'ostrel',
    address: '14 Cinder Lane, flat 3',
    postal: 'OS 22',
    occupation: c.occupation,
    status: 'alive',
    deathDate: null,
    deathCause: null,
    deathPlace: null,
    qclass: false,
    clearance: 'grey',
    maiden: c.maiden,
    spouseNo: null,
    feverIndex: c.feverIndex,
    notes: [],
  });
  const heCivic = { ...base(he, heNo), spouseNo: sheNo, notes: [`Married ${formatOfficial(dates.marriage)} to ${family.spouse} ${family.maiden}.`] };
  records.push(heCivic);
  const st = STAGED.stides;
  const dead = { status: 'dead' as const, deathDate: st.date, deathCause: st.cause, deathPlace: st.place, qclass: true };
  records.push({ ...base(she, sheNo), ...dead, spouseNo: heNo, notes: [`Née ${family.maiden}. Married ${formatOfficial(dates.marriage)}.`] });
  for (const k of kids) records.push({ ...base(k, b.ledgerNo('OS')), ...dead, occupation: 'pupil' });
  // Heron Register: wife and children under her maiden name; him recorded dead, signed H. Oske.
  const heronNo = () => `HR ${rng.int(1000, 9999)}-${String(rng.int(0, 9999)).padStart(4, '0')}`;
  // Six Bell Lane, as the family file and the beat that reads it say. The roll that used to choose the
  // house number is kept, so every number dealt after it stays as it was in existing saves.
  rng.int(2, 30);
  const heronAddr = '6 Bell Lane';
  records.push({ ...base(she, heronNo()), key: `heron:${she.id}`, register: 'heron', surname: family.maiden, district: 'upper', address: heronAddr, postal: 'OS 44', occupation: 'seed room hand', clearance: 'heron', notes: ['Selected 7.XI.379 (guardian).', 'Seed Room, Orchard Square.'] });
  for (const k of kids) records.push({ ...base(k, heronNo()), key: `heron:${k.id}`, register: 'heron', surname: family.maiden, district: 'upper', address: heronAddr, postal: 'OS 44', occupation: k.birth.y <= 369 ? 'Heron Office runner' : 'student', clearance: 'heron', notes: ['Selected 7.XI.379 (pure).'] });
  records.push({
    ...heCivic,
    key: `heron:${he.id}`,
    register: 'heron',
    ledgerNo: heronNo(),
    status: 'dead',
    deathDate: dates.protagonistRecordedDeath,
    deathCause: 'Grey Fever',
    deathPlace: 'Ostrel (below)',
    clearance: 'heron',
    notes: ['Recorded for the family. Certified: H. Oske, Office of Closed Records.', 'Remembered on the Orchard Square plaque.'],
  });
}

export function generatePopulation(content: Content, seed: string, family: FamilyConfig | null): Population {
  const rng = new Rng(seed).fork('population');
  const reserved = new Set(content.citizens.map((c) => `${c.given} ${c.surname}`));
  if (family) for (const g of [family.protagonist, family.spouse, ...family.children.map((ch) => ch.given)]) for (const sn of [family.surname, family.maiden]) reserved.add(`${g} ${sn}`);
  const b = new Builder(rng, content, reserved);
  let hid = 1;
  for (const [district, count] of Object.entries(TUNING.population.householdsPerDistrict)) {
    for (let i = 0; i < count; i++) genHousehold(b, district, `h${hid++}`);
  }
  applyMortality(b);
  applySelection(b);
  const records = buildRecords(b);
  injectAuthored(b, content.citizens, records);
  if (family) injectFamily(b, seed, family, records);

  const recordsByCitizen = new Map<string, LedgerRecord[]>();
  const recordsByNo = new Map<string, LedgerRecord[]>();
  for (const r of records) {
    (recordsByCitizen.get(r.citizenId) ?? recordsByCitizen.set(r.citizenId, []).get(r.citizenId)!).push(r);
    (recordsByNo.get(r.ledgerNo) ?? recordsByNo.set(r.ledgerNo, []).get(r.ledgerNo)!).push(r);
  }
  return { seed, citizens: b.citizens, byId: b.byId, households: b.households, records, recordsByCitizen, recordsByNo };
}

export function civicRecord(pop: Population, citizenId: string): LedgerRecord | undefined {
  return pop.recordsByCitizen.get(citizenId)?.find((r) => r.register === 'civic' && r.key === `civic:${citizenId}`);
}

export function heronRecord(pop: Population, citizenId: string): LedgerRecord | undefined {
  return pop.recordsByCitizen.get(citizenId)?.find((r) => r.register === 'heron');
}

export function fullName(r: { given: string; surname: string }): string {
  return `${r.given} ${r.surname}`;
}

export { addressOf };
