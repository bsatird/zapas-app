// Several words added one after another, on the real SQL engine (not the memory fakes).
import { createContentRepo } from '../db/contentRepo';
import { migrate } from '../db/migrations';
import { createProgressRepo } from '../db/progressRepo';
import { createSettingsRepo } from '../db/settingsRepo';
import { createStatsRepo } from '../db/statsRepo';
import { seedContent } from '../db/testing/fixtures';
import { openNodeDatabase } from '../db/testing/nodeDriver';
import { createLearningService } from '../learning/LearningService';
import { testWords } from '../learning/testing/words';
import { zonedCalendar } from '../learning/testing/zonedCalendar';
import { createRng } from '../srs/random';
import { simple5 } from '../srs/simple5';
import { createWordsModel } from './model';
import { countByStatus, selectWords } from './select';

async function setup() {
  const contentDb = openNodeDatabase();
  await seedContent(contentDb, testWords(20));
  const userDb = openNodeDatabase();
  await migrate(userDb, '2026-12-14T00:00:00.000Z');
  const content = createContentRepo(contentDb);
  const progress = createProgressRepo(userDb);
  let tick = 0;
  const learning = createLearningService({
    content,
    progress,
    stats: createStatsRepo(userDb),
    settings: createSettingsRepo(userDb),
    scheduler: simple5,
    calendar: zonedCalendar('Europe/Kyiv'),
    clock: () => new Date(Date.UTC(2026, 11, 14, 10, 0, tick++)),
    rng: createRng(1),
    englishVoiceAvailable: async () => true,
  });
  const model = createWordsModel({ content, progress, learning });
  await model.getState().load();
  const state = () => model.getState();
  const learningList = () =>
    selectWords(state().index, state().rows, 'learning', { query: '', levels: [], pos: [] }).map((w) => w.id);
  return { model, state, learning, progress, learningList };
}

const IDS = [1, 2, 3, 4, 5, 6];

describe.each([
  ['one after another', async (act: (id: number) => Promise<void>) => { for (const id of IDS) await act(id); }],
  ['without waiting (quick swipes)', async (act: (id: number) => Promise<void>) => { await Promise.all(IDS.map(act)); }],
])('adding several words %s', (_name, add) => {
  it('the list, the counters and the session all see every one of them', async () => {
    const { state, learning, learningList } = await setup();
    await add((id) => state().act(id, 'learn'));

    expect(learningList()).toEqual([6, 5, 4, 3, 2, 1]);
    expect(countByStatus(state().index, state().rows)).toEqual({ new: 14, learning: 6, known: 0 });
    expect(state().summary).toMatchObject({ availability: { ok: true }, fresh: 6 });
    const started = await learning.startSession();
    expect(started.ok).toBe(true);

    // and after a restart of the screen state
    await state().refresh();
    expect(learningList()).toEqual([6, 5, 4, 3, 2, 1]);
  });

  it('the same for «know», «relearn» and «forget»', async () => {
    const { state, progress } = await setup();
    await add((id) => state().act(id, 'know'));
    expect(countByStatus(state().index, state().rows)).toEqual({ new: 14, learning: 0, known: 6 });
    await add((id) => state().act(id, 'relearn'));
    expect(countByStatus(state().index, state().rows)).toEqual({ new: 14, learning: 6, known: 0 });
    await add((id) => state().act(id, 'forget'));
    expect(countByStatus(state().index, state().rows)).toEqual({ new: 20, learning: 0, known: 0 });
    expect(await progress.listAll()).toEqual([]);
  });
});
