// Id 1110 belonged to `towards`, removed in stage 10b (decision 114). A phone may still hold
// progress for it: it must stay invisible everywhere and never meet another word.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { collectFacts } from '../achievements/facts';
import { createLearningService } from '../learning/LearningService';
import { zonedCalendar } from '../learning/testing/zonedCalendar';
import { progressStats } from '../progress/stats';
import { createRng } from '../srs/random';
import { simple5 } from '../srs/simple5';
import { createContentRepo } from './contentRepo';
import { progress } from './testing/fixtures';
import { createMemoryRepos } from './testing/memoryRepos';
import { openNodeDatabase } from './testing/nodeDriver';
import { createVocabulary } from './vocabulary';

const REMOVED_ID = 1110;
const root = join(__dirname, '../..');
const bundledWords = () => createContentRepo(openNodeDatabase(join(root, 'assets/db/words.db'))).list();

test('the bundled base and ids.csv do not use the removed id, and it is below the highest id', async () => {
  const words = await bundledWords();
  expect(words.some((w) => w.id === REMOVED_ID)).toBe(false);
  const csv = readFileSync(join(root, 'scripts/wordlist/curated/ids.csv'), 'utf-8');
  const ids = csv.trim().split(/\r?\n/).slice(1).map((line) => Number(line.split(',')[0]));
  expect(ids).not.toContain(REMOVED_ID);
  expect(Math.max(...ids)).toBeGreaterThan(REMOVED_ID); // new ids are max + 1: the gap is never refilled
});

const orphans = {
  'a due review': progress(REMOVED_ID, {
    dueDate: '2026-12-01',
    firstSeenDate: '2026-11-01',
    schedulerState: { stage: 5, reviewStep: 1, lapses: 0 },
  }),
  'a word learned in the app': progress(REMOVED_ID, {
    status: 'known',
    knownVia: 'learned',
    knownAt: '2026-12-10T10:00:00.000Z',
  }),
};

describe.each(Object.entries(orphans))('progress left over for the removed word: %s', (_name, orphan) => {
  async function observe(withOrphan: boolean) {
    const words = await bundledWords();
    const repos = createMemoryRepos(words);
    const service = createLearningService({
      ...repos,
      scheduler: simple5,
      calendar: zonedCalendar('Europe/Kyiv'),
      clock: () => new Date('2026-12-13T10:00:00Z'),
      rng: createRng(1),
      englishVoiceAvailable: async () => true,
    });
    for (const w of words.slice(0, 6)) await service.startLearning(w.id);
    if (withOrphan) await repos.progress.save(orphan);
    const vocabulary = createVocabulary(repos.content, repos.progress, jest.fn());
    return {
      counts: await vocabulary.counts(),
      listed: (await vocabulary.list()).map((e) => e.word.id),
      stats: progressStats(words, await repos.progress.listAll()),
      facts: await collectFacts(repos),
      summary: await service.trainingSummary(),
      forecast: await service.forecast(14),
      availability: await service.availability(),
    };
  }

  test('does not change counts, grid numbers, achievements, summary, forecast or the queue', async () => {
    const without = await observe(false);
    const withOrphan = await observe(true);
    expect(withOrphan).toEqual(without);
    expect(without.listed).not.toContain(REMOVED_ID);
  });
});
