import { progress, word } from './testing/fixtures';
import { createMemoryRepos } from './testing/memoryRepos';
import { createVocabulary } from './vocabulary';

async function setup() {
  const repos = createMemoryRepos([word(1, 'A1'), word(2, 'A1', 'verb'), word(3, 'B1')]);
  await repos.progress.save(progress(2));
  await repos.progress.save(progress(3, { status: 'known' }));
  const log = jest.fn();
  return { ...repos, log, vocabulary: createVocabulary(repos.content, repos.progress, log) };
}

test('a word without a progress row is new', async () => {
  const { vocabulary } = await setup();
  expect(await vocabulary.list({ status: 'new' })).toEqual([
    { word: word(1, 'A1'), status: 'new', progress: null },
  ]);
});

test('attaches progress to learning and known words', async () => {
  const { vocabulary } = await setup();
  expect(await vocabulary.list({ status: 'learning' })).toEqual([
    { word: word(2, 'A1', 'verb'), status: 'learning', progress: progress(2) },
  ]);
  expect((await vocabulary.list()).map((e) => e.status)).toEqual(['new', 'learning', 'known']);
});

test('filters by level and part of speech together with status', async () => {
  const { vocabulary } = await setup();
  expect(await vocabulary.list({ status: 'learning', level: 'B1' })).toEqual([]);
  expect((await vocabulary.list({ level: 'A1', pos: 'verb' })).map((e) => e.word.id)).toEqual([2]);
});

test('counts words per status, optionally within a level', async () => {
  const { vocabulary } = await setup();
  expect(await vocabulary.counts()).toEqual({ new: 1, learning: 1, known: 1 });
  expect(await vocabulary.counts({ level: 'A1' })).toEqual({ new: 1, learning: 1, known: 0 });
});

test('ignores progress for a removed word, logs it once and keeps the row', async () => {
  const { vocabulary, progress: progressRepo, log } = await setup();
  await progressRepo.save(progress(99));
  expect(await vocabulary.counts()).toEqual({ new: 1, learning: 1, known: 1 });
  await vocabulary.list();
  expect(log).toHaveBeenCalledTimes(1);
  expect(log.mock.calls[0][0]).toContain('99');
  expect(await progressRepo.get(99)).not.toBeNull();
});

test('reads words.db once: it does not change while the app runs (docs/09-performance.md)', async () => {
  const { content, progress: progressRepo } = await setup();
  const list = jest.spyOn(content, 'list');
  const vocabulary = createVocabulary(content, progressRepo, jest.fn());
  await vocabulary.counts();
  await progressRepo.save(progress(1, { status: 'known' }));
  expect(await vocabulary.counts()).toEqual({ new: 0, learning: 1, known: 2 });
  expect(list).toHaveBeenCalledTimes(1);
});

test('a failed read of the words is not kept', async () => {
  const { content, progress: progressRepo } = await setup();
  jest.spyOn(content, 'list').mockRejectedValueOnce(new Error('busy'));
  const vocabulary = createVocabulary(content, progressRepo, jest.fn());
  await expect(vocabulary.counts()).rejects.toThrow('busy');
  expect(await vocabulary.counts()).toEqual({ new: 1, learning: 1, known: 1 });
});
