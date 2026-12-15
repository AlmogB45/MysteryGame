/**
 * Keys shown in text: a keyboard player is told the key ("LAMP (L)", "press TAB"); a touch screen has no
 * keyboard, so there the key and the words around it go, and "click" reads "tap" (docs/MOBILE.md).
 */
import { isTouchDevice } from '../app/viewport';
import { services } from '../app/services';
import { DEFAULT_KEYS, shownKey } from '../settings/settings';

/** What each bound action is called on screen, for "press [key:lamp] twice" → "tap LAMP twice". */
const ON_SCREEN: Record<string, string> = {
  thread: 'COMPARE',
  rulebook: 'the Handbook',
  terminal: 'the terminal',
  lamp: 'LAMP',
  loupe: 'LOUPE',
  reagent: 'REAGENT',
  shutter: 'the shutter',
  alarm: 'the alarm',
  notebook: 'NOTEBOOK',
  tidy: 'TIDY',
  question: 'QUESTION',
  tray: "Oske's tray",
  next: 'the bell',
  stampRecord: 'SO RECORDED',
  stampContest: 'CONTESTED',
  stampHeron: 'the Heron stamp',
  pen: '"Circle it myself"',
  pause: '☰',
};

/** " (L)" to follow a label, or nothing on a touch screen. */
export function keyHint(key: string): string {
  return isTouchDevice() ? '' : ` (${shownKey(key)})`;
}

/** The bound key's name for an action (`thread` → "TAB"). */
export function boundKey(action: string): string {
  const K = (services.settings?.keys ?? DEFAULT_KEYS) as unknown as Record<string, string>;
  return shownKey(K[action] ?? action);
}

/**
 * Text with `[key:action]` marks (tutorials, case hints): the bound key on a keyboard. On a touch screen
 * the mark goes with its brackets and "or press", a "With the keyboard:" line goes, and click reads tap.
 */
export function keyed(s: string, touch = isTouchDevice()): string {
  if (!touch) return s.replace(/\[key:(\w+)\]/g, (_, k: string) => boundKey(k));
  const label = (k: string) => ON_SCREEN[k] ?? k;
  let out = s
    .replace(/^[ \t]*With the keyboard:.*$\n?/gim, '')
    .replace(/\s*\(\s*(?:or )?press \[key:\w+\]\s*\)/gi, '')
    .replace(/\s*\(\s*\[key:\w+\]\s*\)/g, '')
    .replace(/,\s*\[key:\w+\]\s*\)/g, ')')
    .replace(/,\s*or press \[key:\w+\],/gi, '')
    .replace(/,?\s+or press \[key:\w+\]/gi, '')
    .replace(/,\s*or \[key:\w+\]/gi, '')
    .replace(/\bpress \[key:(\w+)\] or click /gi, (m) => (m[0] === 'P' ? 'Click ' : 'click '))
    .replace(/\b([Pp])ress \[key:(\w+)\]/g, (_, p: string, k: string) => `${p === 'P' ? 'Tap' : 'tap'} ${label(k)}`)
    .replace(/\[key:(\w+)\]/g, (_, k: string) => label(k))
    // Keys written out in older text.
    .replace(/\s*\((?:ENTER|ESC|TAB|SPACE|[A-Z0-9])\)/g, '')
    .replace(/,\s*or (?:TAB|ENTER|SPACE)\)/g, ')')
    .replace(/\bHover it and it lifts; click it/g, 'Click it');
  out = out
    .replace(/\bClick(s|ed|ing)?\b/g, (_, e: string | undefined) => `Tap${e === 'ed' ? 'ped' : e === 'ing' ? 'ping' : (e ?? '')}`)
    .replace(/\bclick(s|ed|ing)?\b/g, (_, e: string | undefined) => `tap${e === 'ed' ? 'ped' : e === 'ing' ? 'ping' : (e ?? '')}`);
  return out.replace(/[ \t]{2,}/g, ' ');
}
