import { migrate } from './migrations';
import { createAchievementsRepo } from './achievementsRepo';
import { createProgressRepo } from './progressRepo';
import { createSettingsRepo, DEFAULT_SETTINGS } from './settingsRepo';
import { createStatsRepo } from './statsRepo';
import { progress } from './testing/fixtures';
import { openNodeDatabase } from './testing/nodeDriver';
import { createUserDataRepo } from './userData';

async function open() {
  const db = openNodeDatabase();
  await migrate(db, '2026-12-14T00:00:00.000Z');
  return {
    db,
    progress: createProgressRepo(db),
    stats: createStatsRepo(db),
    settings: createSettingsRepo(db),
    userData: createUserDataRepo(db),
    achievements: createAchievementsRepo(db),
  };
}

const attempt = (takenAt: string, score: number) => ({ levelFilter: 'A1' as const, score, total: 20, takenAt });

async function filled() {
  const repos = await open();
  await repos.progress.save(progress(1, { correctCount: 3 }));
  await repos.progress.save(progress(2, { status: 'known', knownAt: '2026-12-10T10:00:00.000Z' }));
  await repos.stats.addToDay('2027-01-02', { wordsProgressed: 2, newWordsStarted: 1, sessionsCompleted: 1, perfectSessions: 1 });
  await repos.achievements.add(['sessions_1', 'perfect_1'], '2027-01-02T10:00:00.000Z');
  await repos.stats.addTestAttempt(attempt('2026-12-12T10:00:00.000Z', 7));
  await repos.stats.addTestAttempt(attempt('2026-12-11T10:00:00.000Z', 5));
  await repos.settings.set('userName', 'Оля');
  await repos.settings.set('newPerDay', 20);
  await repos.settings.set('checkCounter', 4);
  return repos;
}

const EMPTY_DEFAULTS = (({ checkCounter: _, ...rest }) => rest)(DEFAULT_SETTINGS);

it('reads everything the user owns, attempts oldest first', async () => {
  const { userData } = await filled();
  const data = await userData.read();
  expect(data.wordProgress.map((row) => row.wordId)).toEqual([1, 2]);
  expect(data.dailyActivity).toEqual([
    { date: '2027-01-02', wordsProgressed: 2, newWordsStarted: 1, sessionsCompleted: 1, perfectSessions: 1 },
  ]);
  expect(data.wordProgress.map((row) => row.knownVia)).toEqual([null, 'marked']);
  expect(data.achievements).toEqual([
    { id: 'perfect_1', earnedAt: '2027-01-02T10:00:00.000Z' },
    { id: 'sessions_1', earnedAt: '2027-01-02T10:00:00.000Z' },
  ]);
  expect(data.testAttempts).toEqual([
    attempt('2026-12-11T10:00:00.000Z', 5),
    attempt('2026-12-12T10:00:00.000Z', 7),
  ]);
  expect(data.settings).toEqual({ ...EMPTY_DEFAULTS, userName: 'Оля', newPerDay: 20 });
});

it('replaces the current data entirely, settings included', async () => {
  const source = await filled();
  const data = await source.userData.read();
  const target = await open();
  await target.progress.save(progress(9));
  await target.settings.set('sounds', false);
  await target.stats.addToDay('2026-12-01', { sessionsCompleted: 3 });
  await target.achievements.add(['streak_3'], '2026-12-01T10:00:00.000Z');
  await target.userData.replace(data);
  expect(await target.userData.read()).toEqual(data);
});

it('keeps the old data when a write fails half way', async () => {
  const { userData } = await filled();
  const before = await userData.read();
  const broken = { ...before, wordProgress: [progress(5), progress(6, { status: 'oops' as never })] };
  await expect(userData.replace(broken)).rejects.toThrow();
  expect(await userData.read()).toEqual(before);
});

it('wipes all user data and keeps the schema', async () => {
  const { db, userData } = await filled();
  await userData.wipe();
  expect(await userData.read()).toEqual({
    wordProgress: [],
    dailyActivity: [],
    testAttempts: [],
    settings: EMPTY_DEFAULTS,
    achievements: [],
  });
  expect(await db.all('SELECT key FROM settings')).toEqual([]);
  expect(await db.all('SELECT version FROM schema_migrations')).toEqual([{ version: 1 }, { version: 2 }]);
});

describe('the palette is the look, not progress', () => {
  it('a backup holds it', async () => {
    const { settings, userData } = await filled();
    await settings.set('palette', 'graphite');
    expect((await userData.read()).settings.palette).toBe('graphite');
  });

  it('a wipe keeps it and clears every other setting', async () => {
    const { db, settings, userData } = await filled();
    await settings.set('palette', 'forest');
    await settings.set('theme', 'dark');
    await userData.wipe();
    expect((await userData.read()).settings).toEqual({ ...EMPTY_DEFAULTS, palette: 'forest' });
    expect(await db.all('SELECT key FROM settings')).toEqual([{ key: 'palette' }]);
  });

  it('a backup that holds one replaces it', async () => {
    const { settings, userData } = await filled();
    await settings.set('palette', 'forest');
    const data = await userData.read();
    await userData.replace({ ...data, settings: { ...data.settings, palette: 'sea' } });
    expect(await settings.get('palette')).toBe('sea');
  });

  it('a backup from before palettes keeps the current one', async () => {
    const { settings, userData } = await filled();
    const data = await userData.read();
    const { palette: _, ...older } = data.settings;
    await settings.set('palette', 'violet');
    await userData.replace({ ...data, settings: older });
    expect(await settings.get('palette')).toBe('violet');
  });
});

describe('the voice belongs to the device', () => {
  it('a wipe keeps it, and so does a backup from before voices', async () => {
    const { settings, userData } = await filled();
    await settings.set('speechVoice', 'id.Ava');
    const { speechVoice: _, ...older } = (await userData.read()).settings;
    await userData.replace({ ...(await userData.read()), settings: older });
    expect(await settings.get('speechVoice')).toBe('id.Ava');
    await userData.wipe();
    expect(await settings.get('speechVoice')).toBe('id.Ava');
  });
});

it('counts every replace and wipe from the moment it is asked for', async () => {
  const { userData } = await open();
  const data = await userData.read();
  expect(userData.generation()).toBe(0);
  const replaced = userData.replace(data);
  expect(userData.generation()).toBe(1); // before the transaction has even run
  await replaced;
  await userData.wipe();
  expect(userData.generation()).toBe(2);
  await userData.read();
  expect(userData.generation()).toBe(2);
});
