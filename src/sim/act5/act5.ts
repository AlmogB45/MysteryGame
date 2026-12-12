/**
 * Act V — the inversion. Allies, the Heron stamp, the forged reclassification, the dawn cart, the leak
 * to the Murmur, and how the routes resolve on the morning of 6.IV.388 (with a guaranteed fallback).
 */
import type { Game } from '../game';
import { TUNING } from '../tuning';
import type { NotebookItem } from '../state';

export type Route = 'paper' | 'cart' | 'exposure';
export type AllyId = 'fisk' | 'wynn' | 'tale' | 'quill' | 'pim' | 'oske';

export const ASSEMBLY_DAY = 35; // Sunday 5.IV.388, the First Registrar's Address
export const DAWN_DAY = 36; // Monday 6.IV.388, four bells

export interface AllyStatus {
  id: AllyId;
  name: string;
  /** What recruiting them needs, in words. */
  needs: string;
  ready: boolean;
  recruited: boolean;
  helps: string;
}

// ------------------------------------------------------------------ allies

export function allyStatus(g: Game): AllyStatus[] {
  const k = (x: string) => g.state.knowledge.includes(x);
  const f = g.state.flags;
  const rel = (x: string) => g.state.relationships[x] ?? 0;
  const songs = g.state.collections.filter((c) => c.startsWith('song:')).length;
  const deletedCopied = g.state.feed.pinned.filter((id) => g.murmur.isDeleted(id, g.day)).length;
  const list: Omit<AllyStatus, 'recruited'>[] = [
    { id: 'fisk', name: 'Dorran Fisk', needs: "Proof that Nell is alive above (her Heron Register entry), and his trust.", ready: !!f.metFisk && k('name.nell.heron'), helps: 'The dawn cart: a place in the long crate.' },
    { id: 'wynn', name: 'Wynn Harrowgate', needs: "Proof that Bel is alive above, and a kindness or two.", ready: !!f.metWynn && k('name.bel.heron') && (rel('wynn') >= 1 || !!f.helpedTeo), helps: "Sews a warden's coat; the cart and the gate go easier." },
    { id: 'tale', name: 'Osmund Tale', needs: 'His songs (four or more), and the truth of them.', ready: !!f.metTale && songs >= 4 && k('place.orchard-square'), helps: 'The choir will sing at the Wall on the night of the leak.' },
    { id: 'quill', name: 'Sefa Quill', needs: 'Two copied posts the Moderation Desk deleted — proof she cannot pretend not to have seen.', ready: k('person.quill') && deletedCopied >= 2, helps: 'Leaves the leak standing on Address night; keeps her own file of deletions.' },
    { id: 'pim', name: 'Pim Aldercott', needs: 'You protected him, and you know where he is.', ready: !!f.protectedPim && !!f.pimFound, helps: 'Sends down a Heron stamp, Heronmark paper and the transfer form.' },
    { id: 'oske', name: 'Halvard Oske', needs: "You didn't accuse him; show him Liesl's entry in the Heron Register.", ready: !f.oskeAccused && !!f.oskeConfronted && k('name.liesl.heron'), helps: 'Countersigns the transfer. Holds the key to Gate Nine.' },
  ];
  return list.map((a) => ({ ...a, recruited: g.state.allies.includes(a.id) }));
}

export function recruit(g: Game, id: AllyId): boolean {
  const a = allyStatus(g).find((x) => x.id === id);
  if (!a || !a.ready || a.recruited) return false;
  g.state.allies.push(id);
  g.adjust('fatigue', 10, `visiting ${a.name}`);
  g.adjust('scrutiny', 2, 'evening visits');
  if (id === 'pim' && !g.state.act5.heronStamp) {
    // A capsule comes down from above.
    g.state.act5.heronStamp = true;
    g.setFlag('heronPaper', true);
    g.setFlag('heronStampFrom', 'pim');
  }
  if (id === 'oske') g.setFlag('oskeShownLiesl', true);
  return true;
}

// ------------------------------------------------------------------ the Heron stamp

export function heronStampOptions(g: Game): { id: string; label: string; cost: number; scrutiny: number; available: boolean }[] {
  return [
    // By day, with the keys from his drawer, while he is at the window (Round 9: by night, the strongroom, is quieter).
    { id: 'drawer', label: "Lift it by day, with the keys from Oske's drawer", cost: 0, scrutiny: 12, available: g.state.knowledge.includes('office.heron') },
    { id: 'fisk', label: 'Buy one through Fisk', cost: TUNING.costs.heronStampFromFisk, scrutiny: 3, available: g.state.allies.includes('fisk') },
  ];
}

export function takeHeronStamp(g: Game, how: 'drawer' | 'fisk'): boolean {
  const opt = heronStampOptions(g).find((o) => o.id === how);
  if (!opt?.available || g.state.act5.heronStamp) return false;
  if (opt.cost > g.state.meters.money) return false;
  g.adjust('money', -opt.cost, 'the Heron stamp');
  g.adjust('scrutiny', opt.scrutiny, 'the Heron stamp');
  g.state.act5.heronStamp = true;
  g.setFlag('heronStampFrom', how);
  return true;
}

/** Lifted from the strongroom by night (Round 9): no one saw, so it costs little. */
export function takeHeronStampQuietly(g: Game): boolean {
  if (g.state.act5.heronStamp) return false;
  g.adjust('scrutiny', TUNING.night.heronStampScrutiny, 'the Heron stamp');
  g.state.act5.heronStamp = true;
  g.setFlag('heronStampFrom', 'strongroom');
  return true;
}

// ------------------------------------------------------------------ the forgery

export interface ForgeryChoice {
  revision: 3 | 4 | 5;
  paper: 'bond' | 'heronmark';
  typeface: 'imperial' | 'vale';
  ink: 'pilcher' | 'verdigris';
  date: 'official' | 'g15' | 'g16';
  /** 0..1 accuracy of the traced Warden's signature. */
  trace: number;
  stamped: boolean;
}

export const FORGERY_OPTIONS = {
  revision: [
    { v: 3, label: 'Rev. 3' },
    { v: 4, label: 'Rev. 4' },
    { v: 5, label: 'Rev. 5' },
  ],
  paper: [
    { v: 'bond', label: 'Office bond' },
    { v: 'heronmark', label: 'Heronmark' },
  ],
  typeface: [
    { v: 'imperial', label: 'Imperial' },
    { v: 'vale', label: 'Vale shapes' },
  ],
  ink: [
    { v: 'pilcher', label: "Pilcher's" },
    { v: 'verdigris', label: 'Verdigris' },
  ],
  date: [
    { v: 'official', label: '4.IV.388' },
    { v: 'g15', label: '4 Apr, G.15' },
    { v: 'g16', label: '4 Apr, G.16' },
  ],
} as const;

export function forgeryAvailable(g: Game): { paper: boolean; vale: boolean; verdigris: boolean; carrow: boolean; blankH2: boolean } {
  const f = g.state.flags;
  return {
    // Pim's capsule held a real blank H-2: its revision is printed on it, so it is not a guess.
    // Or one he put in his coat at the desk on the Friday (Round 9).
    blankH2: f.heronStampFrom === 'pim' || g.state.allies.includes('pim') || !!f['pocketed:h2'],
    paper: !!f.heronPaper || !!f.seedReqArrived || !!f['pocketed:bond'],
    vale: g.state.archive.fichesViewed.includes('h.specimen-h2'),
    verdigris: g.state.act5.heronStamp,
    carrow: !!f.knowsCarrowHand || g.state.archive.fichesViewed.includes('h.specimen-transfer') || g.state.archive.fichesViewed.includes('h.specimen-h2'),
  };
}

/** Checks a gate warden would make. All must pass. */
export function checkForgery(c: ForgeryChoice): Record<string, boolean> {
  return {
    'Form H-2, Revision 4': c.revision === 4,
    'Heronmark Bond (heron in the paper)': c.paper === 'heronmark',
    'Vale Pica letter shapes': c.typeface === 'vale',
    'Verdigris ink': c.ink === 'verdigris',
    'Garden date, current year (G.16 — the year turned on the Quiet Morning)': c.date === 'g16',
    "The Warden's signature": c.trace >= 0.7,
    'The heron stamp': c.stamped,
  };
}

export function submitForgery(g: Game, c: ForgeryChoice): { passed: boolean; checks: Record<string, boolean> } {
  const checks = checkForgery(c);
  const passed = Object.values(checks).every(Boolean);
  const score = Object.values(checks).filter(Boolean).length / Object.keys(checks).length;
  g.state.act5.forgery = { attempted: true, score, passed, checks };
  if (!g.state.act5.routes.includes('paper')) g.state.act5.routes.push('paper');
  g.adjust('fatigue', 15, 'a night at the typewriter');
  g.adjust('scrutiny', 4, 'the office after hours');
  g.setFlag('forgerySubmitted', true);
  return { passed, checks };
}

// ------------------------------------------------------------------ the cart

export function bookCart(g: Game): boolean {
  if (!g.state.allies.includes('fisk')) return false;
  if (g.state.meters.money < TUNING.costs.cartBribe) return false;
  g.adjust('money', -TUNING.costs.cartBribe, 'the warden at Gate Nine');
  g.state.act5.cart = { day: DAWN_DAY, cart: 'cart 3', crate: 'the long crate (medical linen)', paid: true };
  if (!g.state.act5.routes.includes('cart')) g.state.act5.routes.push('cart');
  g.adjust('scrutiny', 3, 'the depot yard at night');
  return true;
}

// ------------------------------------------------------------------ the leak

/** Items in the notebook that count as evidence, with their weight. */
export function evidence(g: Game): { item: NotebookItem; weight: number }[] {
  return g.state.notebook
    .map((item) => {
      let weight = 1;
      if (item.id.startsWith('fiche:')) weight = g.content.cardById.get(item.id.slice(6))?.weight ?? 1;
      else if (item.id.startsWith('post:')) {
        const pid = item.id.slice(5);
        const p = g.content.posts.find((x) => x.id === pid);
        weight = (p?.weight ?? 1) + (g.murmur.isDeleted(pid, g.day) ? 1 : 0);
      } else if (item.kind === 'finding') weight = 2;
      else if (item.entities.some((e) => e.startsWith('clue.'))) weight = 2;
      return { item, weight };
    })
    .filter((e) => e.weight > 0);
}

export function leak(g: Game, itemIds: string[]): { strength: number; deleted: boolean } {
  const ev = evidence(g).filter((e) => itemIds.includes(e.item.id));
  let strength = ev.reduce((s, e) => s + e.weight, 0);
  if (g.state.allies.includes('tale')) strength += 2;
  const quill = g.state.allies.includes('quill');
  const deleted = !(g.day === ASSEMBLY_DAY || quill);
  g.state.act5.leak = { day: g.day, items: itemIds, posted: true, deleted };
  g.state.feed.leaked.push(...itemIds);
  if (!g.state.act5.routes.includes('exposure')) g.state.act5.routes.push('exposure');
  g.setFlag('leakStrength', strength);
  if (deleted) g.adjust('scrutiny', 15, 'a leak, deleted within the hour');
  else g.adjust('scrutiny', 6, 'a leak that stayed up');
  return { strength, deleted };
}

// ------------------------------------------------------------------ resolution

export interface Resolution {
  results: Record<Route, 'success' | 'failure' | 'unused'>;
  how: 'paper' | 'cart' | 'exposure' | 'fallback';
  exposure: 'none' | 'partial' | 'full';
  oskeFate: 'exposed' | 'redeemed' | 'helped';
  allies: AllyId[];
  familiesReunited: number;
  certainty: 'certain' | 'told';
  notes: string[];
}

export function resolveRoutes(g: Game): Resolution {
  const s = g.state;
  const notes: string[] = [];
  const has = (r: Route) => s.act5.routes.includes(r);
  const scrut = s.meters.scrutiny;
  const paperOk = has('paper') && !!s.act5.forgery?.passed && s.act5.heronStamp;
  if (has('paper') && !paperOk) notes.push(s.act5.forgery && !s.act5.forgery.passed ? 'The warden at Gate Nine read the transfer order twice, and called for the Heron Office.' : 'Without the heron stamp the order was just paper.');
  const cartOk = has('cart') && s.allies.includes('fisk') && !!s.act5.cart?.paid && scrut < 75;
  if (has('cart') && !cartOk) notes.push(scrut >= 75 ? 'A man in a grey coat was waiting in the depot yard at four.' : 'The cart went up without him.');
  const leakS = Number(s.flags.leakStrength ?? 0);
  const threshold = s.allies.includes('quill') ? 4 : 6;
  const exposureOk = has('exposure') && !!s.act5.leak && !s.act5.leak.deleted && leakS >= threshold;
  if (has('exposure') && !exposureOk) notes.push(s.act5.leak?.deleted ? 'The posts were gone in an hour. Removed for public calm.' : 'The posts stayed up, but there was not enough in them to move anyone.');
  const results: Resolution['results'] = {
    paper: has('paper') ? (paperOk ? 'success' : 'failure') : 'unused',
    cart: has('cart') ? (cartOk ? 'success' : 'failure') : 'unused',
    exposure: has('exposure') ? (exposureOk ? 'success' : 'failure') : 'unused',
  };
  const how: Resolution['how'] = paperOk ? 'paper' : cartOk ? 'cart' : exposureOk ? 'exposure' : 'fallback';
  const certainty = g.deduction.certainty();
  const exposure: Resolution['exposure'] = exposureOk ? (leakS >= 9 && certainty === 'certain' ? 'full' : 'partial') : 'none';
  const oskeAlly = s.allies.includes('oske');
  const oskeFate: Resolution['oskeFate'] = how === 'fallback' || oskeAlly ? 'helped' : exposure === 'full' && !s.flags.oskeShownLiesl ? 'exposed' : 'redeemed';
  const k = (x: string) => s.knowledge.includes(x);
  const familiesReunited = ['name.nell.heron', 'name.bel.heron', 'name.liesl.heron', 'name.pella.heron', 'person.annis'].filter(k).length + (exposure !== 'none' ? 2 : 0);
  const allies = [...s.allies] as AllyId[];
  for (const r of ['paper', 'cart', 'exposure'] as Route[]) s.act5.results[r] = results[r] === 'unused' ? 'pending' : (results[r] as 'success' | 'failure');
  const res: Resolution = { results, how, exposure, oskeFate, allies, familiesReunited, certainty, notes };
  s.flags.endingHow = how;
  s.flags.endingExposure = exposure;
  s.flags.oskeFate = oskeFate;
  s.flags.familiesReunited = familiesReunited;
  return res;
}
