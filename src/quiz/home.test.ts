import { createMemoryRepos } from '../db/testing/memoryRepos';
import { testWords } from '../learning/testing/words';
import { createQuizHomeModel } from './home';

function setup() {
  const repos = createMemoryRepos(testWords(7));
  const learning = { quizAttempts: () => repos.stats.listTestAttempts() };
  const model = createQuizHomeModel({ learning, content: repos.content });
  const add = (levelFilter: 'all' | 'A1', score: number) =>
    repos.stats.addTestAttempt({ levelFilter, score, total: 20, takenAt: '2026-12-14T10:00:00.000Z' });
  return { ...repos, model, add };
}

it('loads the history and how many words each choice has', async () => {
  const { model, add } = setup();
  await add('A1', 12);
  await model.getState().load();
  expect(model.getState()).toMatchObject({ status: 'ready', level: 'all', attempts: [{ score: 12 }] });
  expect(model.getState().counts).toMatchObject({ all: 7, A1: 7, C1: 0 });
});

it('keeps the chosen level across a reload that shows new attempts', async () => {
  const { model, add } = setup();
  await model.getState().load();
  model.getState().setLevel('A1');
  await add('A1', 20);
  await model.getState().load();
  expect(model.getState()).toMatchObject({ level: 'A1', attempts: [{ score: 20 }] });
});

it('reports a failed read', async () => {
  const { model, content } = setup();
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
  jest.spyOn(content, 'countByLevel').mockRejectedValueOnce(new Error('disk'));
  await model.getState().load();
  expect(model.getState().status).toBe('error');
  await model.getState().load();
  expect(model.getState().status).toBe('ready');
  jest.restoreAllMocks();
});
