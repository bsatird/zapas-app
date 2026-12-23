// When the web version asks to save a copy (decision 139): there is progress, the last copy is a
// week old and something was studied since. Safari may delete the data of a site not visited for
// 7 days of its use, hence the week.
export const REMIND_MIN_WORDS = 10;
export const REMIND_AFTER_DAYS = 7;

export type ReminderFacts = {
  words: readonly { addedAt: string; updatedAt: string }[];
  testTimes: readonly string[];
  copiedAt: string | null;
  dismissedAt: string | null;
};

const DAY_MS = 24 * 60 * 60 * 1000;

export function shouldRemind({ words, testTimes, copiedAt, dismissedAt }: ReminderFacts, now: Date): boolean {
  if (words.length < REMIND_MIN_WORDS) return false;
  const old = (time: string) => now.getTime() - Date.parse(time) >= REMIND_AFTER_DAYS * DAY_MS;
  if (dismissedAt !== null && !old(dismissedAt)) return false;
  // Never copied: the week counts from the first word.
  if (copiedAt === null) return words.some((word) => old(word.addedAt));
  const since = Date.parse(copiedAt);
  const changed = (time: string) => Date.parse(time) > since;
  return old(copiedAt) && (words.some((word) => changed(word.updatedAt)) || testTimes.some(changed));
}
