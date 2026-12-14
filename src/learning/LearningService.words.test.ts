// What the words screen needs from the service (stage 5).
import { createMemoryRepos } from '../db/testing/memoryRepos';
import { createRng } from '../srs/random';
import { simple5 } from '../srs/simple5';
import { createLearningService } from './LearningService';
import { testWords } from './testing/words';
import { zonedCalendar } from './testing/zonedCalendar';

function setup() {
  const repos = createMemoryRepos(testWords(40));
  const env = { now: new Date('2026-12-13T10:00:00Z') };
  const service = createLearningService({
    ...repos,
    scheduler: simple5,
    calendar: zonedCalendar('Europe/Kyiv'),
    clock: () => env.now,
    rng: createRng(1),
    englishVoiceAvailable: async () => true,
  });
  const learn = async (from: number, to: number) => {
    for (let id = from; id <= to; id += 1) await service.startLearning(id);
  };
  // Puts a learning word into the given scheduler state.
  const patch = async (id: number, reviewStep: number, dueDate: string | null, firstSeenDate: string | null) => {
    const row = (await repos.progress.get(id))!;
    await repos.progress.save({
      ...row,
      dueDate,
      firstSeenDate,
      schedulerState: { stage: reviewStep ? 5 : 2, reviewStep, lapses: 0 },
    });
  };
  return { ...repos, env, service, learn, patch };
}

describe('trainingSummary', () => {
  it('says there are too few words below five', async () => {
    const { service, learn } = setup();
    await learn(1, 4);
    expect(await service.trainingSummary()).toEqual({
      availability: { ok: false, reason: 'too_few' },
      reviews: 0,
      continuing: 0,
      fresh: 4,
    });
  });

  it('splits words into due reviews, started words and new ones', async () => {
    const { service, learn, patch } = setup();
    await learn(1, 8);
    await patch(1, 1, '2026-12-13', '2026-12-10'); // due today
    await patch(2, 2, '2026-12-20', '2026-12-10'); // not due yet
    await patch(3, 0, null, '2026-12-12'); // phase A, started
    expect(await service.trainingSummary()).toEqual({
      availability: { ok: true },
      reviews: 1,
      continuing: 1,
      fresh: 5,
    });
  });

  it("limits new words by what is left of today's allowance", async () => {
    const { service, learn, settings, stats } = setup();
    await learn(1, 8);
    await settings.set('newPerDay', 10);
    await stats.addToDay('2026-12-13', { newWordsStarted: 7 });
    expect((await service.trainingSummary()).fresh).toBe(3);
    await stats.addToDay('2026-12-13', { newWordsStarted: 9 });
    expect(await service.trainingSummary()).toMatchObject({
      availability: { ok: false, reason: 'nothing_due' },
      fresh: 0,
    });
  });
});

describe('progressOf', () => {
  it('reports the step of a stored word', async () => {
    const { service, learn, patch, progress } = setup();
    await learn(1, 1);
    await patch(1, 3, '2026-12-20', '2026-12-10');
    expect(service.progressOf((await progress.get(1))!)).toEqual({ done: 7, total: 10 });
  });
});

describe('snapshot and restore', () => {
  it('removes the row of a word that was in the dictionary', async () => {
    const { service, progress } = setup();
    for (const act of [() => service.startLearning(1), () => service.markKnown(1)]) {
      const before = await service.snapshot(1);
      await act();
      await service.restore(before);
      expect(await progress.get(1)).toBeNull();
    }
  });

  it('brings back the exact row after markKnown, returnToDictionary and returnToLearning', async () => {
    const { service, learn, patch, progress, env } = setup();
    await learn(1, 1);
    await patch(1, 3, '2026-12-20', '2026-12-10');

    for (const act of [() => service.markKnown(1), () => service.returnToDictionary(1)]) {
      const before = await service.snapshot(1);
      await act();
      await service.restore(before);
      expect(await progress.get(1)).toEqual(before.row);
    }

    await service.markKnown(1);
    const known = await service.snapshot(1);
    env.now = new Date('2026-12-15T10:00:00Z');
    await service.returnToLearning(1);
    await service.restore(known);
    expect(await progress.get(1)).toEqual(known.row);
  });
});
