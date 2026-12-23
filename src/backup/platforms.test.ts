/* eslint-disable import/no-duplicates -- two files, the phone's and the browser's: the lint resolver takes them for one */
// The phone and the web version write and take the same file (docs/18-pwa.md): each export below is
// read by the other side's import, through the real modules of both.
import { createContentRepo } from '../db/contentRepo';
import { migrate } from '../db/migrations';
import { createProgressRepo } from '../db/progressRepo';
import { createSettingsRepo } from '../db/settingsRepo';
import { createStatsRepo } from '../db/statsRepo';
import { progress, seedContent, word } from '../db/testing/fixtures';
import { openNodeDatabase } from '../db/testing/nodeDriver';
import { createUserDataRepo } from '../db/userData';
import { createVocabulary } from '../db/vocabulary';
import { createProfileModel, type BackupFiles, type ImportAnswer } from '../profile/model';
import { backupFiles as phone } from './files';
import { backupFiles as web } from './files.web';
import { browser } from './testing/browser';

// The phone's file system and sheets, as one shared "Files" folder.
const mockDisk = new Map<string, string>();
let mockShared = '';
jest.mock('expo-file-system', () => ({
  Paths: { cache: 'cache:' },
  File: class {
    uri: string;
    constructor(...parts: string[]) {
      this.uri = parts.join('/');
    }
    create() {}
    async write(text: string) {
      mockDisk.set(this.uri, text);
    }
    async text() {
      return mockDisk.get(this.uri)!;
    }
    delete() {
      mockDisk.delete(this.uri);
    }
  },
}));
jest.mock('expo-sharing', () => ({ shareAsync: async (uri: string) => void (mockShared = mockDisk.get(uri)!) }));
jest.mock('expo-document-picker', () => ({
  getDocumentAsync: async () => {
    mockDisk.set('cache:/picked.json', mockShared);
    return { canceled: false, assets: [{ uri: 'cache:/picked.json' }] };
  },
}));

async function device(files: BackupFiles) {
  const contentDb = openNodeDatabase();
  await seedContent(contentDb, [word(1), word(2), word(3)]);
  const db = openNodeDatabase();
  await migrate(db, '2026-12-14T00:00:00.000Z');
  const progressRepo = createProgressRepo(db);
  const settings = createSettingsRepo(db);
  const userData = createUserDataRepo(db);
  const model = createProfileModel({
    notifications: { access: async () => 'undetermined', request: async () => 'undetermined' },
    onRemindersChanged: async () => {},
    earnedAchievements: async () => [],
    settings,
    userData,
    vocabulary: createVocabulary(createContentRepo(contentDb), progressRepo, () => {}),
    files,
    schemaVersion: 2,
    contentVersion: 'v1',
    now: () => new Date(2026, 11, 14, 12, 0),
    ukrainianVoice: async () => true,
    applyAudioMode: () => {},
    applyTheme: () => {},
    applyPalette: () => {},
    applySpeech: () => {},
    onDataChanged: async () => {},
  });
  await model.getState().load();
  return { model, progress: progressRepo, settings, userData, stats: createStatsRepo(db) };
}

type Device = Awaited<ReturnType<typeof device>>;

async function study(on: Device) {
  await on.progress.save(progress(1, { status: 'known', knownVia: 'marked', knownAt: '2026-12-13T10:00:00.000Z' }));
  await on.progress.save(progress(2));
  await on.stats.addToDay('2026-12-13', { wordsProgressed: 2, newWordsStarted: 2, sessionsCompleted: 1 });
  await on.stats.addTestAttempt({ levelFilter: 'all', score: 3, total: 4, takenAt: '2026-12-13T10:05:00.000Z' });
  await on.settings.set('userName', 'Оля ’ї');
  await on.settings.set('palette', 'sea');
}

const replace = async (): Promise<ImportAnswer> => 'replace';

it('a copy saved on the phone opens in the web version', async () => {
  const from = await device(phone);
  await study(from);
  await from.model.getState().exportData();

  const page = browser();
  const to = await device(web);
  const imported = to.model.getState().importData(replace);
  page.choose(mockShared);
  await imported;

  expect(to.model.getState().notice).toBe('imported');
  expect(await to.userData.read()).toEqual(await from.userData.read());
});

it('a copy saved in the web version opens on the phone', async () => {
  const page = browser();
  const from = await device(web);
  await study(from);
  await from.model.getState().exportData();
  mockShared = await page.shared[0].text();

  const to = await device(phone);
  await to.model.getState().importData(replace);

  expect(to.model.getState().notice).toBe('imported');
  expect(await to.userData.read()).toEqual(await from.userData.read());
});

it.each([
  ['another app’s file', '{"app":"other"}', 'not_backup'],
  ['a photo', '\u0000\u0001JFIF', 'not_backup'],
  ['a cut file', '{"app":"zapas","formatVersion":1,"schemaVersion":2,"data":{', 'not_backup'],
  ['a damaged file', '{"app":"zapas","formatVersion":1,"schemaVersion":2,"contentVersion":"v1","exportedAt":"2026-12-01T00:00:00.000Z","data":{}}', 'invalid'],
])('%s changes nothing in the web version and asks nothing', async (_, text, notice) => {
  const page = browser();
  const to = await device(web);
  await study(to);
  const before = await to.userData.read();
  const ask = jest.fn(replace);
  const imported = to.model.getState().importData(ask);
  page.choose(text);
  await imported;

  expect(to.model.getState().notice).toBe(notice);
  expect(ask).not.toHaveBeenCalled();
  expect(await to.userData.read()).toEqual(before);
});

// A file as the app writes it today. If a change breaks this, older copies stop opening.
const WRITTEN = JSON.stringify({
  app: 'zapas',
  formatVersion: 1,
  schemaVersion: 2,
  contentVersion: 'v1',
  exportedAt: '2026-12-20T08:00:00.000Z',
  data: {
    wordProgress: [
      {
        wordId: 3,
        status: 'learning',
        dueDate: '2026-12-21',
        scheduler: 'simple5',
        schedulerState: progress(3).schedulerState,
        correctCount: 1,
        wrongCount: 0,
        firstSeenDate: '2026-12-20',
        lastProgressedDate: '2026-12-20',
        addedAt: '2026-12-20T07:00:00.000Z',
        knownAt: null,
        knownVia: null,
        updatedAt: '2026-12-20T07:00:00.000Z',
      },
    ],
    dailyActivity: [{ date: '2026-12-20', wordsProgressed: 1, newWordsStarted: 1, sessionsCompleted: 1, perfectSessions: 0 }],
    testAttempts: [],
    settings: { userName: 'Ім’я', dailyGoal: 15 },
    achievements: [],
  },
});

it('takes the written format in the web version', async () => {
  const page = browser();
  const to = await device(web);
  const imported = to.model.getState().importData(replace);
  page.choose(WRITTEN);
  await imported;
  expect(to.model.getState().notice).toBe('imported');
  expect((await to.userData.read()).wordProgress.map((row) => row.wordId)).toEqual([3]);
});
