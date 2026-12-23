import { progress } from '../db/testing/fixtures';
import { shouldRemind, type ReminderFacts } from './reminder';

const NOW = new Date('2026-12-23T12:00:00.000Z');
const daysAgo = (days: number) => new Date(NOW.getTime() - days * 24 * 60 * 60 * 1000).toISOString();

const words = (count: number, addedDays: number, changedDays = addedDays) =>
  Array.from({ length: count }, (_, i) => progress(i + 1, { addedAt: daysAgo(addedDays), updatedAt: daysAgo(changedDays) }));

const facts = (over: Partial<ReminderFacts>): ReminderFacts => ({
  words: words(10, 7),
  testTimes: [],
  copiedAt: null,
  dismissedAt: null,
  ...over,
});

it.each([
  ['10 words, a week old, never copied', facts({}), true],
  ['nothing studied', facts({ words: [] }), false],
  ['fewer than 10 words', facts({ words: words(9, 30) }), false],
  ['never copied, but begun less than a week ago', facts({ words: words(10, 6) }), false],
  ['copied a week ago, studied since', facts({ words: words(10, 30, 1), copiedAt: daysAgo(7) }), true],
  ['copied less than a week ago', facts({ words: words(10, 30, 1), copiedAt: daysAgo(6) }), false],
  ['copied long ago, nothing changed since', facts({ words: words(10, 30), copiedAt: daysAgo(20) }), false],
  ['only a test taken since the copy', facts({ words: words(10, 30), copiedAt: daysAgo(20), testTimes: [daysAgo(1)] }), true],
  ['closed less than a week ago', facts({ dismissedAt: daysAgo(6) }), false],
  ['closed a week ago', facts({ dismissedAt: daysAgo(7) }), true],
])('%s: %s', (_, given, expected) => {
  expect(shouldRemind(given, NOW)).toBe(expected);
});
