/**
 * Petitioners' greetings are written for the morning queue; by the afternoon "Morning." rings false.
 * The greeting is chosen when the case is made, before anyone knows when it will be heard, so the time
 * of day is applied when it is said.
 */
export function timelyGreeting(text: string, minuteOfDay: number): string {
  if (minuteOfDay < 12 * 60) return text;
  return text.replace(/^Good morning\b/, 'Good afternoon').replace(/^Morning\b/, 'Afternoon');
}
