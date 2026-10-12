/**
 * Petitioners' greetings are written for one time of day; by the afternoon "Morning." rings false, and
 * the odd "Afternoon." at eight o'clock is no better. The greeting is chosen when the case is made,
 * before anyone knows when it will be heard, so the time of day is applied when it is said.
 */
export function timelyGreeting(text: string, minuteOfDay: number): string {
  if (minuteOfDay < 12 * 60) return text.replace(/^Good afternoon\b/, 'Good morning').replace(/^Afternoon\b/, 'Morning');
  return text.replace(/^Good morning\b/, 'Good afternoon').replace(/^Morning\b/, 'Afternoon');
}
