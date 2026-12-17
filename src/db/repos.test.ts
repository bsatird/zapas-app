import { createAchievementsRepo } from './achievementsRepo';
import { createContentRepo } from './contentRepo';
import { migrate } from './migrations';
import { createProgressRepo } from './progressRepo';
import { createSettingsRepo } from './settingsRepo';
import { createStatsRepo } from './statsRepo';
import { progress, seedContent, word } from './testing/fixtures';
import { createMemoryRepos } from './testing/memoryRepos';
import { openNodeDatabase } from './testing/nodeDriver';

const WORDS = [word(3, 'B1', 'verb'), word(1, 'A1'), word(2, 'A1', 'verb')];

async function sqlRepos() {
  const contentDb = openNodeDatabase();
  await seedContent(contentDb, WORDS);
  const userDb = openNodeDatabase();
  await migrate(userDb, '2026-12-13T00:00:00.000Z');
  return {
    content: createContentRepo(contentDb),
    progress: createProgressRepo(userDb),
    stats: createStatsRepo(userDb),
    settings: createSettingsRepo(userDb),
    achievements: createAchievementsRepo(userDb),
  };
}

// The in-memory fakes must behave like the real thing, or tests built on them would lie.
describe.each([
  ['sql', sqlRepos],
  ['memory', async () => createMemoryRepos(WORDS)],
])('%s repositories', (_name, make) => {
  describe('content', () => {
    test('lists words by frequency and filters by level and part of speech', async () => {
      const { content } = await make();
      expect((await content.list()).map((w) => w.id)).toEqual([1, 2, 3]);
      expect((await content.list({ level: 'A1' })).map((w) => w.id)).toEqual([1, 2]);
      expect((await content.list({ level: 'A1', pos: 'verb' })).map((w) => w.id)).toEqual([2]);
    });

    test('gets words by id, skipping unknown ids', async () => {
      const { content } = await make();
      expect(await content.getByIds([2, 99])).toEqual([word(2, 'A1', 'verb')]);
      expect(await content.getByIds([])).toEqual([]);
    });

    test('reads the style of the translation', async () => {
      const { content } = await make();
      expect((await content.list()).map((w) => [w.id, w.register])).toEqual([
        [1, 'none'],
        [2, 'none'],
        [3, 'colloq'],
      ]);
    });

    test('counts every level, including empty ones', async () => {
      const { content } = await make();
      expect(await content.countByLevel()).toEqual({ A1: 2, A2: 0, B1: 1, B2: 0, C1: 0 });
    });

    test('reads the content version', async () => {
      const { content } = await make();
      expect((await content.getMeta()).contentVersion).toBe('v1');
    });
  });

  describe('achievements', () => {
    test('keeps the first time each was earned, oldest first', async () => {
      const { achievements } = await make();
      expect(await achievements.list()).toEqual([]);
      await achievements.add(['streak_3', 'known_1'], '2026-12-14T10:00:00.000Z');
      await achievements.add(['known_1', 'known_10'], '2026-12-15T10:00:00.000Z');
      await achievements.add([], '2026-12-16T10:00:00.000Z');
      expect(await achievements.list()).toEqual([
        { id: 'known_1', earnedAt: '2026-12-14T10:00:00.000Z' },
        { id: 'streak_3', earnedAt: '2026-12-14T10:00:00.000Z' },
        { id: 'known_10', earnedAt: '2026-12-15T10:00:00.000Z' },
      ]);
    });
  });

  describe('progress', () => {
    test('a word without progress is null', async () => {
      const repos = await make();
      expect(await repos.progress.get(1)).toBeNull();
    });

    test('saves every field and overwrites on the second save', async () => {
      const repos = await make();
      const first = progress(1, { dueDate: '2026-12-14', wrongCount: 2, correctCount: 3 });
      await repos.progress.save(first);
      expect(await repos.progress.get(1)).toEqual(first);

      const second = progress(1, {
        status: 'known',
        knownAt: '2027-02-01T00:00:00.000Z',
        firstSeenDate: '2026-12-13',
        lastProgressedDate: '2027-02-01',
        schedulerState: { anything: [1, 'two'] },
        knownVia: 'learned',
      });
      await repos.progress.save(second);
      expect(await repos.progress.listAll()).toEqual([second]);
    });

    test('lists by status and removes a word back to the dictionary', async () => {
      const repos = await make();
      await repos.progress.save(progress(2));
      await repos.progress.save(progress(1, { status: 'known' }));
      expect((await repos.progress.listByStatus('learning')).map((p) => p.wordId)).toEqual([2]);
      await repos.progress.remove(2);
      expect((await repos.progress.listAll()).map((p) => p.wordId)).toEqual([1]);
    });
  });

  describe('stats', () => {
    test('a day without activity is all zeros', async () => {
      const { stats } = await make();
      expect(await stats.getDay('2026-12-13')).toEqual({
        date: '2026-12-13',
        wordsProgressed: 0,
        newWordsStarted: 0,
        sessionsCompleted: 0,
        perfectSessions: 0,
      });
    });

    test('adds up activity and lists a date range in order', async () => {
      const { stats } = await make();
      await stats.addToDay('2026-12-15', { sessionsCompleted: 1, perfectSessions: 1 });
      await stats.addToDay('2026-12-13', { wordsProgressed: 2, newWordsStarted: 1 });
      await stats.addToDay('2026-12-13', { wordsProgressed: 3 });
      await stats.addToDay('2027-01-01', { wordsProgressed: 1 });
      expect(await stats.listDays('2026-12-13', '2026-12-31')).toEqual([
        { date: '2026-12-13', wordsProgressed: 5, newWordsStarted: 1, sessionsCompleted: 0, perfectSessions: 0 },
        { date: '2026-12-15', wordsProgressed: 0, newWordsStarted: 0, sessionsCompleted: 1, perfectSessions: 1 },
      ]);
    });

    test('keeps test history newest first, optionally by level', async () => {
      const { stats } = await make();
      const a = await stats.addTestAttempt({
        levelFilter: 'A1', score: 10, total: 20, takenAt: '2026-12-13T10:00:00.000Z',
      });
      const b = await stats.addTestAttempt({
        levelFilter: 'all', score: 18, total: 20, takenAt: '2026-12-14T10:00:00.000Z',
      });
      expect(a.id).not.toBe(b.id);
      expect(await stats.listTestAttempts()).toEqual([b, a]);
      expect(await stats.listTestAttempts('A1')).toEqual([a]);
    });
  });

  describe('settings', () => {
    test('returns defaults until a value is set', async () => {
      const { settings } = await make();
      expect(await settings.getAll()).toEqual({
        dailyGoal: 10,
        newPerDay: 10,
        userName: '',
        sounds: true,
        speech: true,
        haptics: true,
        speakTranslation: false,
        playInSilentMode: false,
        theme: 'system',
        palette: 'mint',
        speechVoice: 'auto',
        speechRate: 1,
        reminders: false,
        reminderTime: 1140,
        avatar: 'letter.mintSoft',
        checkCounter: 0,
      });
      await settings.set('dailyGoal', 20);
      await settings.set('dailyGoal', 25);
      await settings.set('theme', 'dark');
      expect(await settings.get('dailyGoal')).toBe(25);
      expect((await settings.getAll()).theme).toBe('dark');
    });
  });
});

test('a corrupt or unknown stored setting falls back to the default', async () => {
  const db = openNodeDatabase();
  await migrate(db, '2026-12-13T00:00:00.000Z');
  await db.exec(`INSERT INTO settings VALUES
    ('dailyGoal', 'not json'), ('sounds', '"yes"'), ('theme', '"neon"'), ('legacy', '1'),
    ('reminderTime', '1440'), ('avatar', '"dragon.mint"'), ('palette', '"neon"')`);
  expect(await createSettingsRepo(db).getAll()).toMatchObject({
    dailyGoal: 10,
    sounds: true,
    theme: 'system',
    reminderTime: 1140,
    avatar: 'letter.mintSoft',
    palette: 'mint',
  });
});
