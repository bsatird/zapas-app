import { createMemoryRepos } from '../db/testing/memoryRepos';
import { progress, word } from '../db/testing/fixtures';
import type { Level } from '../db/types';
import { ACHIEVEMENTS, ACHIEVEMENT_IDS } from './catalog';
import { evaluate, levelTarget, longestRun, type Facts } from './evaluate';
import { collectFacts } from './facts';
import { messageOf } from './messages';
import { createAchievements } from './service';

const levels = (n: number): Record<Level, number> => ({ A1: n, A2: n, B1: n, B2: n, C1: n });
const NONE: Facts = {
  learned: 0,
  learnedByLevel: levels(0),
  levelSizes: levels(10),
  bestStreak: 0,
  sessions: 0,
  perfectSessions: 0,
  tests: 0,
  tests90: 0,
  tests100: 0,
};
const reached = (facts: Partial<Facts>) =>
  evaluate({ ...NONE, ...facts })
    .filter((p) => p.reached)
    .map((p) => p.achievement.id);

describe('the catalog', () => {
  test('25 achievements, ids unique', () => {
    expect(ACHIEVEMENTS).toHaveLength(25);
    expect(ACHIEVEMENT_IDS.size).toBe(25);
  });

  test('nothing is reached on a fresh start', () => {
    expect(reached({})).toEqual([]);
  });
});

describe('thresholds', () => {
  test.each([
    [{ learned: 1 }, ['known_1']],
    [{ learned: 9 }, ['known_1']],
    [{ learned: 10 }, ['known_1', 'known_10']],
    [{ learned: 1000 }, ['known_1', 'known_10', 'known_50', 'known_100', 'known_250', 'known_500', 'known_1000']],
    [{ bestStreak: 7 }, ['streak_3', 'streak_7']],
    [{ bestStreak: 100 }, ['streak_3', 'streak_7', 'streak_14', 'streak_30', 'streak_100']],
    [{ sessions: 1 }, ['sessions_1']],
    [{ sessions: 10 }, ['sessions_1', 'sessions_10']],
    [{ sessions: 50 }, ['sessions_1', 'sessions_10', 'sessions_50']],
    [{ perfectSessions: 10 }, ['perfect_1', 'perfect_10']],
    [{ tests: 1 }, ['test_1']],
    [{ tests: 1, tests90: 1, tests100: 1 }, ['test_1', 'test_90', 'test_100']],
  ] as [Partial<Facts>, string[]][])('%o', (facts, ids) => {
    expect(reached(facts)).toEqual(ids);
  });

  test('a level needs half of its words learned in the app, rounded up', () => {
    expect(levelTarget(280)).toBe(140);
    expect(levelTarget(55)).toBe(28);
    expect(levelTarget(0)).toBe(Number.POSITIVE_INFINITY);
    const sizes = { ...levels(10), C1: 55 };
    expect(reached({ levelSizes: sizes, learnedByLevel: { ...levels(4), A1: 5, C1: 27 } })).toEqual(['level_A1']);
    expect(reached({ levelSizes: sizes, learnedByLevel: { ...levels(0), C1: 28 } })).toEqual(['level_C1']);
    // A level without words in the base is never reached.
    expect(reached({ levelSizes: { ...levels(10), B2: 0 }, learnedByLevel: levels(0) })).toEqual([]);
  });

  test('progress shows how far the rest are', () => {
    const view = evaluate({ ...NONE, learned: 34 }).find((p) => p.achievement.id === 'known_50')!;
    expect(view).toMatchObject({ current: 34, target: 50, reached: false });
  });
});

describe('longest run of days', () => {
  test.each([
    [[], 0],
    [['2026-12-01'], 1],
    [['2026-12-03', '2026-12-01', '2026-12-02'], 3],
    [['2026-12-01', '2026-12-02', '2026-12-04', '2026-12-05', '2026-12-06'], 3],
    [['2026-12-31', '2027-01-01', '2027-01-01'], 2], // across the year, repeats count once
    [['2027-02-28', '2027-03-01'], 2],
  ] as [string[], number][])('%o → %i', (days, run) => {
    expect(longestRun(days)).toBe(run);
  });
});

describe('facts from the history', () => {
  async function history() {
    const repos = createMemoryRepos([word(1, 'A1'), word(2, 'A1'), word(3, 'B2'), word(4, 'C1')]);
    const learned = { status: 'known' as const, knownVia: 'learned' as const, knownAt: '2026-12-10T10:00:00.000Z' };
    await repos.progress.save(progress(1, learned));
    await repos.progress.save(progress(3, learned));
    await repos.progress.save(progress(2, { status: 'known', knownAt: '2026-12-10T10:00:00.000Z' })); // marked
    await repos.progress.save(progress(4)); // learning
    await repos.progress.save(progress(99, learned)); // gone from words.db
    for (const date of ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-05']) {
      await repos.stats.addToDay(date, { sessionsCompleted: 2, perfectSessions: 1 });
    }
    await repos.stats.addToDay('2026-12-06', { wordsProgressed: 4 }); // no session that day
    const attempt = (score: number, total: number) =>
      repos.stats.addTestAttempt({ levelFilter: 'A1', score, total, takenAt: '2026-12-05T10:00:00.000Z' });
    await attempt(9, 9); // too short to count for the records
    await attempt(18, 20);
    await attempt(17, 20);
    await attempt(20, 20);
    return repos;
  }

  test('only words learned in the app and still in the base count', async () => {
    const facts = await collectFacts(await history());
    expect(facts).toEqual({
      learned: 2,
      learnedByLevel: { A1: 1, A2: 0, B1: 0, B2: 1, C1: 0 },
      levelSizes: { A1: 2, A2: 0, B1: 0, B2: 1, C1: 1 },
      bestStreak: 3,
      sessions: 8,
      perfectSessions: 4,
      tests: 4,
      tests90: 2,
      tests100: 1,
    });
  });
});

describe('earned achievements', () => {
  async function setup() {
    const repos = createMemoryRepos([1, 2, 3, 4].map((id) => word(id))); // 1 of 4 A1 words: no level yet
    const env = { now: new Date('2026-12-14T10:00:00.000Z'), generation: 0, onFacts: () => {} };
    const service = createAchievements({
      facts: async () => {
        const facts = await collectFacts(repos);
        env.onFacts();
        return facts;
      },
      repo: repos.achievements,
      clock: () => env.now,
      generation: () => env.generation,
    });
    return { ...repos, env, service };
  }
  const learned = { status: 'known' as const, knownVia: 'learned' as const, knownAt: '2026-12-13T10:00:00.000Z' };

  test('a sync that read the facts before an import or reset stores nothing', async () => {
    const ctx = await setup();
    await ctx.stats.addToDay('2026-12-13', { sessionsCompleted: 1 });
    ctx.env.onFacts = () => (ctx.env.generation += 1); // a reset is asked for meanwhile
    expect(await ctx.service.sync()).toEqual([]);
    expect(await ctx.achievements.list()).toEqual([]);
    ctx.env.onFacts = () => {};
    expect((await ctx.service.sync()).map((a) => a.id)).toEqual(['sessions_1']);
  });

  test('a first sync takes everything already earned at once; the next finds nothing new', async () => {
    const ctx = await setup();
    for (const date of ['2026-12-11', '2026-12-12', '2026-12-13']) await ctx.stats.addToDay(date, { sessionsCompleted: 1 });
    await ctx.progress.save(progress(1, learned));
    expect((await ctx.service.sync()).map((a) => a.id)).toEqual(['known_1', 'streak_3', 'sessions_1']);
    expect(await ctx.service.sync()).toEqual([]);
    expect(await ctx.achievements.list()).toEqual([
      { id: 'known_1', earnedAt: '2026-12-14T10:00:00.000Z' },
      { id: 'sessions_1', earnedAt: '2026-12-14T10:00:00.000Z' },
      { id: 'streak_3', earnedAt: '2026-12-14T10:00:00.000Z' },
    ]);
  });

  test('two syncs at once never both call the same achievement new', async () => {
    const ctx = await setup();
    await ctx.stats.addToDay('2026-12-13', { sessionsCompleted: 1 });
    const [first, second] = await Promise.all([ctx.service.sync(), ctx.service.sync()]);
    expect([...first, ...second].map((a) => a.id)).toEqual(['sessions_1']);
  });

  test('marked words earn nothing', async () => {
    const ctx = await setup();
    await ctx.progress.save(progress(1, { status: 'known', knownAt: '2026-12-13T10:00:00.000Z' }));
    expect(await ctx.service.sync()).toEqual([]);
  });

  test('once earned it stays, even when the word goes back to the dictionary', async () => {
    const ctx = await setup();
    await ctx.progress.save(progress(1, learned));
    await ctx.service.sync();
    await ctx.progress.remove(1);
    await ctx.progress.save(progress(1, { status: 'known', knownAt: '2026-12-14T10:00:00.000Z' })); // marked now
    expect(await ctx.service.sync()).toEqual([]);
    const view = (await ctx.service.overview()).find((v) => v.achievement.id === 'known_1')!;
    expect(view).toMatchObject({ earned: true, reached: false, current: 0, target: 1 });
  });

  test('the overview lists all 25 with how far each is', async () => {
    const ctx = await setup();
    await ctx.stats.addToDay('2026-12-13', { sessionsCompleted: 4 });
    const overview = await ctx.service.overview();
    expect(overview).toHaveLength(25);
    expect(overview.find((v) => v.achievement.id === 'sessions_10')).toMatchObject({ earned: false, current: 4, target: 10 });
  });
});

describe('the message', () => {
  const pick = (...ids: string[]) => ACHIEVEMENTS.filter((a) => ids.includes(a.id));

  test('nothing new, no message', () => {
    expect(messageOf([], false, 1)).toBeNull();
    expect(messageOf([], true, 1)).toBeNull();
  });

  test('one new: its name', () => {
    expect(messageOf(pick('sessions_10'), false, 1)).toEqual({ key: 1, title: 'Нове досягнення', body: 'Десять сесій' });
  });

  test('several new: one message with every name', () => {
    expect(messageOf(pick('known_1', 'streak_3'), false, 2)).toEqual({
      key: 2,
      title: 'Нові досягнення: 2',
      body: 'Перше слово, Три дні',
    });
  });

  test('progress made before: one summary, however many', () => {
    expect(messageOf(pick('known_1', 'known_10', 'streak_3', 'sessions_1'), true, 3)).toEqual({
      key: 3,
      title: 'Ваш прогрес уже приніс 4 досягнення',
      body: 'Усі — на «Прогресі», вкладка «Досягнення».',
    });
  });
});
