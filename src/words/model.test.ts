import { createMemoryRepos } from '../db/testing/memoryRepos';
import { createLearningService } from '../learning/LearningService';
import { testWords } from '../learning/testing/words';
import { zonedCalendar } from '../learning/testing/zonedCalendar';
import { createRng } from '../srs/random';
import { simple5 } from '../srs/simple5';
import { actionsFor, createWordsModel, wordsNeeded } from './model';
import { countByStatus } from './select';

async function setup({ load = true } = {}) {
  const repos = createMemoryRepos(testWords(20));
  const learning = createLearningService({
    ...repos,
    scheduler: simple5,
    calendar: zonedCalendar('Europe/Kyiv'),
    clock: () => new Date('2026-12-13T10:00:00Z'),
    rng: createRng(1),
    englishVoiceAvailable: async () => true,
  });
  const model = createWordsModel({ content: repos.content, progress: repos.progress, learning });
  if (load) await model.getState().load();
  const state = () => model.getState();
  const counts = () => countByStatus(state().index, state().rows);
  return { ...repos, learning, model, state, counts };
}

// The failure cases log on purpose.
beforeEach(() => jest.spyOn(console, 'error').mockImplementation(() => {}));
afterEach(() => jest.restoreAllMocks());

describe('loading', () => {
  it('goes from loading to ready with the words and the summary', async () => {
    const { state } = await setup({ load: false });
    expect(state().status).toBe('loading');
    await state().load();
    expect(state().status).toBe('ready');
    expect(state().index).toHaveLength(20);
    expect(state().summary?.availability).toEqual({ ok: false, reason: 'too_few' });
  });

  it('reports a failed read and recovers on retry', async () => {
    const { state, content } = await setup({ load: false });
    const list = content.list;
    content.list = () => Promise.reject(new Error('disk'));
    await state().load();
    expect(state().status).toBe('error');
    content.list = list;
    await state().load();
    expect(state().status).toBe('ready');
  });

  it('picks up changes made elsewhere on refresh', async () => {
    const { state, counts, learning } = await setup();
    await learning.markKnown(3);
    await state().refresh();
    expect(counts()).toEqual({ new: 19, learning: 0, known: 1 });
  });
});

describe('status changes', () => {
  it('moves a word through every transition and keeps the counters right', async () => {
    const { state, counts, progress } = await setup();

    await state().act(1, 'learn');
    await state().act(2, 'know');
    expect(counts()).toEqual({ new: 18, learning: 1, known: 1 });

    await state().act(1, 'know'); // learning → known
    await state().act(2, 'relearn'); // known → learning
    expect(counts()).toEqual({ new: 18, learning: 1, known: 1 });

    await state().act(2, 'forget'); // learning → dictionary
    expect(counts()).toEqual({ new: 19, learning: 0, known: 1 });
    expect(await progress.get(2)).toBeNull();
  });

  it('ignores an action the word does not allow', async () => {
    const { state, counts } = await setup();
    await state().act(1, 'relearn');
    await state().act(1, 'forget');
    expect(counts()).toEqual({ new: 20, learning: 0, known: 0 });
    expect(state().undo).toBeNull();
  });

  it('applies two quick actions on one word in order', async () => {
    const { state, counts } = await setup();
    await Promise.all([state().act(1, 'learn'), state().act(1, 'know')]);
    expect(counts().known).toBe(1);
  });

  it('counts down the words still needed for training', async () => {
    const { state, counts } = await setup();
    for (let id = 1; id <= 4; id += 1) await state().act(id, 'learn');
    expect(wordsNeeded(counts().learning)).toBe(1);
    await state().act(5, 'learn');
    expect(wordsNeeded(counts().learning)).toBe(0);
    expect(state().summary).toMatchObject({ availability: { ok: true }, fresh: 5 });
  });

  it('leaves everything as it was and flags the failure when a write fails', async () => {
    const { state, counts, progress } = await setup();
    progress.save = () => Promise.reject(new Error('disk'));
    await state().act(1, 'learn');
    expect(counts().learning).toBe(0);
    expect(state().actionFailed).toBe(true);
    expect(state().undo).toBeNull();
  });
});

describe('undo', () => {
  it.each([
    ['learn', []],
    ['know', []],
    ['forget', ['learn']],
    ['relearn', ['know']],
  ] as const)('takes back "%s"', async (kind, before) => {
    const { state, progress } = await setup();
    for (const step of before) await state().act(1, step);
    const row = await progress.get(1);

    await state().act(1, kind);
    expect(state().undo).toMatchObject({ kind, wordId: 1 });
    await state().undoLast();

    expect(await progress.get(1)).toEqual(row);
    expect(state().rows.get(1) ?? null).toEqual(row);
    expect(state().undo).toBeNull();
  });

  it('keeps only the latest action', async () => {
    const { state, counts } = await setup();
    await state().act(1, 'learn');
    await state().act(2, 'know');
    await state().undoLast();
    await state().undoLast();
    expect(counts()).toEqual({ new: 19, learning: 1, known: 0 });
  });

  it('can be dismissed', async () => {
    const { state, counts } = await setup();
    await state().act(1, 'learn');
    state().dismissUndo();
    await state().undoLast();
    expect(counts().learning).toBe(1);
  });
});

describe('open training session', () => {
  it('locks "known" and "back to the dictionary" for learning words', async () => {
    const { state, counts } = await setup();
    await state().act(1, 'learn');
    state().setSessionOpen(true);
    await state().act(1, 'know');
    await state().act(1, 'forget');
    expect(counts().learning).toBe(1);
  });

  it('drops the pending undo', async () => {
    const { state, counts } = await setup();
    await state().act(1, 'learn');
    state().setSessionOpen(true);
    await state().undoLast();
    expect(counts().learning).toBe(1);
  });

  it('lists what each status allows', () => {
    expect(actionsFor('new', false)).toEqual(['learn', 'know']);
    expect(actionsFor('learning', false)).toEqual(['forget', 'know']);
    expect(actionsFor('known', false)).toEqual(['relearn']);
    expect(actionsFor('new', true)).toEqual(['learn', 'know']);
    expect(actionsFor('learning', true)).toEqual([]);
  });
});

describe('controls', () => {
  it('toggles filters on and off and resets them with the search', async () => {
    const { state } = await setup();
    state().setTab('known');
    state().setQuery('ka');
    state().toggleLevel('A1');
    state().toggleLevel('B1');
    state().toggleLevel('A1');
    state().togglePos('noun');
    expect(state()).toMatchObject({ tab: 'known', query: 'ka', levels: ['B1'], pos: ['noun'] });
    state().resetFilters();
    expect(state()).toMatchObject({ tab: 'known', query: '', levels: [], pos: [] });
  });
});

it('forgets the undo when the stored data is replaced', async () => {
  const env = await setup();
  const id = env.model.getState().index[0].word.id;
  await env.model.getState().act(id, 'know');
  await env.progress.remove(id); // a reset or an import
  await env.model.getState().dataReplaced();
  expect(env.model.getState().undo).toBeNull();
  expect(env.model.getState().rows.has(id)).toBe(false);
});
