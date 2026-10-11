import { describe, expect, it } from 'vitest';
import { buildContent } from '../../src/content/loader';
import { contentFiles } from '../../src/content/sources';
import { generatePopulation, civicRecord, heronRecord, PLAYER_IDS } from '../../src/sim/population/generate';
import { defaultFamily } from '../../src/sim/state';

const content = buildContent(contentFiles());

describe('population', () => {
  const t0 = performance.now();
  const pop = generatePopulation(content, 'POPSEED', defaultFamily());
  const ms = performance.now() - t0;

  it('generates thousands of citizens quickly', () => {
    expect(pop.citizens.length).toBeGreaterThan(2500);
    expect(pop.citizens.length).toBeLessThan(4500);
    expect(ms).toBeLessThan(1500);
  });

  it('is deterministic per seed', () => {
    const again = generatePopulation(content, 'POPSEED', defaultFamily());
    expect(again.citizens.map((c) => `${c.given} ${c.surname}`).slice(0, 50)).toEqual(pop.citizens.map((c) => `${c.given} ${c.surname}`).slice(0, 50));
    expect(again.records.length).toBe(pop.records.length);
    const other = generatePopulation(content, 'OTHER', defaultFamily());
    expect(other.citizens[0]?.given + other.citizens[1]?.given).not.toBe(pop.citizens[0]?.given + pop.citizens[1]?.given);
  });

  it('gives every citizen exactly one primary civic record with a unique number', () => {
    const nos = new Set<string>();
    for (const c of pop.citizens) {
      const r = civicRecord(pop, c.id);
      expect(r, c.id).toBeDefined();
      expect(nos.has(r!.ledgerNo)).toBe(false);
      nos.add(r!.ledgerNo);
      expect(r!.ledgerNo).toMatch(/^[A-Z]{2} \d{4}-\d{4}$/);
    }
  });

  it('records the selected as dead below and alive above', () => {
    const selected = pop.citizens.filter((c) => c.selection);
    expect(selected.length).toBeGreaterThan(50);
    for (const c of selected) {
      expect(c.truth).toBe('upper');
      expect(civicRecord(pop, c.id)?.status).toBe('dead');
      const h = heronRecord(pop, c.id);
      expect(h?.status).toBe('alive');
      expect(h?.district).toBe('upper');
    }
    // Fathers of selected Pure children are alive below and dead in the Heron Register.
    const pureKid = selected.find((c) => c.selection?.reason === 'pure' && c.district === 'ostrel' && !c.story);
    const father = pureKid && pop.byId.get(pureKid.parentIds.find((p) => pop.byId.get(p)?.sex === 'm') ?? '');
    if (father && father.truth === 'alive' && !father.selection) {
      expect(civicRecord(pop, father.id)?.status).toBe('alive');
      expect(heronRecord(pop, father.id)?.status).toBe('dead');
    }
  });

  it('leaves Ostrel schools half-empty', () => {
    const ostrelKids = pop.citizens.filter((c) => c.district === 'ostrel' && c.birth.y >= 361 && c.birth.y <= 372 && !c.story);
    const gone = ostrelKids.filter((c) => c.truth !== 'alive').length;
    expect(gone / ostrelKids.length).toBeGreaterThan(0.4);
  });

  it('injects the player family: him alive below, them alive above under her maiden name', () => {
    const fam = defaultFamily();
    const he = civicRecord(pop, PLAYER_IDS.protagonist)!;
    expect(he.status).toBe('alive');
    expect(he.address).toBe('14 Cinder Lane, flat 3');
    expect(heronRecord(pop, PLAYER_IDS.protagonist)?.status).toBe('dead');
    expect(heronRecord(pop, PLAYER_IDS.protagonist)?.notes.join(' ')).toMatch(/Oske/);
    const she = civicRecord(pop, PLAYER_IDS.spouse)!;
    expect(she.status).toBe('dead');
    expect(she.qclass).toBe(true);
    expect(heronRecord(pop, PLAYER_IDS.spouse)?.surname).toBe(fam.maiden);
    fam.children.forEach((_, i) => {
      expect(civicRecord(pop, PLAYER_IDS.child(i))?.status).toBe('dead');
      expect(heronRecord(pop, PLAYER_IDS.child(i))?.surname).toBe(fam.maiden);
    });
  });
});
