// The shipped words.db (5104 entries): "Слухай" (the listening exercise) is off for every spelling
// that occurs more than once (decision 104), and still on for the others.
import { join } from 'node:path';

import { createContentRepo } from '../db/contentRepo';
import { progress } from '../db/testing/fixtures';
import { createMemoryRepos } from '../db/testing/memoryRepos';
import { openNodeDatabase } from '../db/testing/nodeDriver';
import type { Word } from '../db/types';
import { createRng } from '../srs/random';
import { simple5 } from '../srs/simple5';
import { normalizeAnswer } from './answers';
import { canSpeakWord, hasTwin } from './homographs';
import { createLearningService } from './LearningService';
import { correctAnswer } from './testing/answers';
import { zonedCalendar } from './testing/zonedCalendar';

let words: readonly Word[];
beforeAll(async () => {
  const db = openNodeDatabase(join(__dirname, '../../assets/db/words.db'));
  words = Object.freeze(await createContentRepo(db).list());
  await db.close();
});

const count = (list: readonly Word[]) => {
  const spellings = new Map<string, number>();
  for (const w of list) spellings.set(normalizeAnswer(w.word), (spellings.get(normalizeAnswer(w.word)) ?? 0) + 1);
  return spellings;
};

test('hasTwin is true exactly for the entries whose spelling occurs more than once', () => {
  const spellings = count(words);
  const twins = words.filter((w) => hasTwin(w, words));
  expect(twins.every((w) => spellings.get(normalizeAnswer(w.word))! > 1)).toBe(true);
  expect(words.filter((w) => spellings.get(normalizeAnswer(w.word))! > 1)).toHaveLength(twins.length);
  expect(twins).toHaveLength(84); // 42 spellings × 2 (docs/14)
  expect(twins.map((w) => w.word)).toEqual(expect.arrayContaining(['record', 'May', 'may']));
});

test('a session on the full base never gives a listening exercise for a twin spelling', async () => {
  const spellings = count(words);
  const isTwin = (w: Word) => spellings.get(normalizeAnswer(w.word))! > 1;
  const twinIds = words.filter(isTwin).slice(0, 12).map((w) => w.id);
  const plainIds = words.filter((w) => !isTwin(w)).slice(0, 12).map((w) => w.id);

  const repos = createMemoryRepos(words);
  const now = new Date('2026-12-13T10:00:00Z');
  const zone = zonedCalendar('Europe/Kyiv');
  const service = createLearningService({
    ...repos,
    scheduler: simple5,
    calendar: { dayOf: (d) => zone.dayOf(d), minuteOf: (d) => zone.minuteOf(d) },
    clock: () => now,
    rng: createRng(1),
    englishVoiceAvailable: async () => true,
  });
  // Stage 3 is where the listening exercise comes first.
  for (const id of [...twinIds, ...plainIds]) {
    await repos.progress.save(progress(id, { schedulerState: { stage: 3, reviewStep: 0, lapses: 0 } }));
  }

  const listened = new Set<number>();
  for (let round = 0; round < 6; round += 1) {
    const started = await service.startSession();
    if (!started.ok) break;
    for (let ex = started.session.current(); ex; ex = started.session.current()) {
      if (ex.type === 'listen') listened.add(ex.word.id);
      await started.session.submit(correctAnswer(ex));
    }
  }
  expect([...listened].filter((id) => twinIds.includes(id))).toEqual([]);
  expect([...listened].filter((id) => plainIds.includes(id)).length).toBeGreaterThan(0);
});

test('the speaker button on a word card is off for exactly the 84 twin entries', () => {
  const silent = words.filter((w) => !canSpeakWord(w, words));
  expect(silent).toHaveLength(84);
  expect(silent.every((w) => hasTwin(w, words))).toBe(true);
  expect(words.filter((w) => !hasTwin(w, words)).every((w) => canSpeakWord(w, words))).toBe(true);
  expect(silent.map((w) => w.word)).toEqual(expect.arrayContaining(['record', 'May', 'may']));
});
