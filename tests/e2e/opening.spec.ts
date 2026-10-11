import { test, expect, type Page } from '@playwright/test';
import { boot, waitForScene, shot, pageErrors } from './helpers';

interface Fam {
  surname: string;
  maiden: string;
  protagonist: string;
  spouse: string;
  children: { given: string; sex: 'm' | 'f' }[];
}

async function setFamily(page: Page, fam: Fam) {
  await page.evaluate((f) => {
    const scene = window.__ledger!.game.scene.getScene('FamilyPortrait') as unknown as { setFamily(x: unknown): void };
    scene.setFamily(f);
  }, fam);
  await page.waitForTimeout(300);
}

async function confirm(page: Page) {
  await page.evaluate(() => {
    const scene = window.__ledger!.game.scene.getScene('FamilyPortrait') as unknown as { confirm(): void };
    scene.confirm();
  });
}

const LONG: Fam = {
  surname: 'Fairweather-Holt',
  maiden: 'Merriweather',
  protagonist: 'Bartholomew',
  spouse: 'Wilhelmina',
  children: [
    { given: 'Clementine', sex: 'f' },
    { given: 'Bartholomew', sex: 'm' },
    { given: 'Rosalind', sex: 'f' },
  ],
};
const SHORT: Fam = { surname: 'Bly', maiden: 'Ash', protagonist: 'Max', spouse: 'May', children: [{ given: 'Bo', sex: 'f' }] };

test('family portrait → cemetery with engraved names (long names, 3 children)', async ({ page }) => {
  await boot(page);
  await waitForScene(page, 'Title');
  await page.evaluate(() => window.__ledger!.goto('FamilyPortrait'));
  await waitForScene(page, 'FamilyPortrait');
  await page.waitForTimeout(1200);
  await shot(page, '01-family-portrait');
  await setFamily(page, LONG);
  await shot(page, '02-family-portrait-long');
  await confirm(page);
  await waitForScene(page, 'Cemetery');
  await page.waitForTimeout(9500);
  await shot(page, '03-cemetery-long');
  const fam = await page.evaluate(() => window.__ledger!.services.session?.state.family);
  expect(fam?.children.length).toBe(3);
  expect(pageErrors(page)).toEqual([]);
});

test('cemetery with the shortest names and one child', async ({ page }) => {
  await boot(page);
  await waitForScene(page, 'Title');
  await page.evaluate(() => window.__ledger!.goto('FamilyPortrait'));
  await waitForScene(page, 'FamilyPortrait');
  await setFamily(page, SHORT);
  await confirm(page);
  await waitForScene(page, 'Cemetery');
  await page.waitForTimeout(9500);
  await shot(page, '04-cemetery-short');
  expect(pageErrors(page)).toEqual([]);
});
