import { createMemoryRepos } from '../db/testing/memoryRepos';
import { progress } from '../db/testing/fixtures';
import type { DayOverview } from '../learning/LearningService';
import { testWords } from '../learning/testing/words';
import { createProgressModel } from './model';

const DAY: DayOverview = { streak: 2, week: [], goal: { goal: 10, done: 3, reached: false } };

function setup() {
  const repos = createMemoryRepos(testWords(7));
  const learning = { dayOverview: jest.fn(async () => DAY) };
  const model = createProgressModel({ learning, content: repos.content, progress: repos.progress });
  return { ...repos, learning, model };
}

afterEach(() => jest.restoreAllMocks());

it('loads the day and the statistics', async () => {
  const { model, progress: repo } = setup();
  await repo.save(progress(1, { status: 'known' }));
  expect(model.getState().status).toBe('loading');
  await model.getState().load();
  expect(model.getState()).toMatchObject({ status: 'ready', tab: 'stats', day: DAY });
  expect(model.getState().stats?.overall).toEqual({ known: 1, learning: 0, new: 6, total: 7 });
});

it('reads progress again on every load, the words only once', async () => {
  const { model, progress: repo, content } = setup();
  const list = jest.spyOn(content, 'list');
  await model.getState().load();
  await repo.save(progress(2));
  await model.getState().load();
  expect(model.getState().stats?.overall.learning).toBe(1);
  expect(list).toHaveBeenCalledTimes(1);
});

it('reports a failed read, caches nothing and recovers on retry', async () => {
  const { model, content } = setup();
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
  jest.spyOn(content, 'list').mockRejectedValueOnce(new Error('disk'));
  await model.getState().load();
  expect(model.getState().status).toBe('error');
  await model.getState().load();
  expect(model.getState().stats?.overall.total).toBe(7);
});

it('ignores an older load that finishes after a newer one', async () => {
  const { model, learning } = setup();
  let release = (_day: DayOverview) => {};
  learning.dayOverview.mockImplementationOnce(() => new Promise<DayOverview>((done) => (release = done)));
  const older = model.getState().load();
  await model.getState().load();
  release({ ...DAY, streak: 99 });
  await older;
  expect(model.getState().day?.streak).toBe(2);
});

it('keeps the chosen sub-tab across a reload', async () => {
  const { model } = setup();
  await model.getState().load();
  model.getState().setTab('achievements');
  await model.getState().load();
  expect(model.getState().tab).toBe('achievements');
});
