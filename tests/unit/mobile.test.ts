import { describe, it, expect } from 'vitest';
import { keyed } from '../../src/ui/keys';
import { computeZoom } from '../../src/app/viewport';
import { nodeContentFiles } from '../../tools/node-content';
import { buildContent } from '../../src/content/loader';

/** docs/MOBILE.md: text that names keys reads right on a touch screen. */
describe('keys on a touch screen', () => {
  it('drops the key and its wording, and says tap', () => {
    expect(keyed('Ring the bell on the counter, or press [key:next], to call the first person.', true)).toBe('Ring the bell on the counter to call the first person.');
    expect(keyed('Pick up SO RECORDED ([key:stampRecord]) — or drag it straight from the rack onto the permit.', true)).toBe('Pick up SO RECORDED — or drag it straight from the rack onto the permit.');
    expect(keyed('SO RECORDED (black, [key:stampRecord]): the papers agree', true)).toBe('SO RECORDED (black): the papers agree');
    expect(keyed('Click the terminal or press [key:terminal]. Search by name.', true)).toBe('Tap the terminal. Search by name.');
    expect(keyed('A mismatch. Press [key:question] or click QUESTION to ask them about it.', true)).toBe('A mismatch. Tap QUESTION to ask them about it.');
    expect(keyed('The lamp has a UV bulb now: press [key:lamp] twice.', true)).toBe('The lamp has a UV bulb now: tap LAMP twice.');
    expect(keyed('COMPARE: take up the red thread (the box bottom left, or [key:thread]). Click the Name.', true)).toBe('COMPARE: take up the red thread (the box bottom left). Tap the Name.');
    expect(keyed('Click a room to go there; LOOK (ENTER) to go into the room.', true)).toBe('Tap a room to go there; LOOK to go into the room.');
    expect(keyed('Folds it.\nWith the keyboard: [key:focusNext] moves. On a gamepad: Y.\nTIDY ([key:tidy]) stacks.', true)).toBe('Folds it.\nTIDY stacks.');
    expect(keyed('Ring the bell on the counter (or press [key:next]) to call.', true)).toBe('Ring the bell on the counter to call.');
  });

  it('keeps every key on a keyboard', () => {
    expect(keyed('Press [key:lamp] twice.', false)).toMatch(/^Press \S+ twice\.$/);
  });

  it('leaves no key mark, and no "press" a key, in any tutorial or case hint', () => {
    const c = buildContent(nodeContentFiles());
    const texts: string[] = [];
    for (const p of c.tutorials.values()) texts.push(p.page, ...p.steps.map((s) => s.text));
    for (const d of c.days.values()) for (const k of d.cases ?? []) texts.push(...(k.tutorial ?? []));
    expect(texts.length).toBeGreaterThan(40);
    for (const s of texts) {
      const out = keyed(s, true);
      expect(out, s).not.toMatch(/\[key:|\bpress (?:[A-Z]|TAB|ENTER|SPACE)\b|\((?:TAB|ENTER|[A-Z0-9])\)|\bclick/i);
      // No empty brackets, dangling commas or stops, and no sentence left starting in lower case.
      expect(out, s).not.toMatch(/\(\s*\)|,\s*\)|\s\.|,\s*to |\.\s+tap\b/);
    }
  });
});

describe('the canvas on a Retina screen', () => {
  it('counts device pixels: an iPhone 14 Pro Max and an iPad Air draw at 3×', () => {
    // Safari, sideways: 932×430 (full screen) and 814×380 (with its bars) at 3 device pixels to the point.
    expect(Math.min(3, computeZoom(932 * 3, 430 * 3))).toBe(3);
    expect(Math.min(3, computeZoom(814 * 3, 380 * 3))).toBe(3);
    // iPad Air 11" (M2), sideways in Safari: 1180×760 at 2.
    expect(Math.min(3, computeZoom(1180 * 2, 760 * 2))).toBe(3);
  });
});
