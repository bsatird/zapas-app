import { DEFAULT_SETTINGS } from '../db/settingsRepo';
import { progress } from '../db/testing/fixtures';
import type { UserData } from '../db/types';
import { backupFileName, parseBackup, serializeBackup } from './format';

const { checkCounter: _, ...SETTINGS } = DEFAULT_SETTINGS;

const DATA: UserData = {
  wordProgress: [progress(1), progress(2, { status: 'known', dueDate: null, knownAt: '2026-12-13T10:00:00.000Z' })],
  dailyActivity: [{ date: '2026-12-14', wordsProgressed: 1, newWordsStarted: 1, sessionsCompleted: 1, perfectSessions: 1 }],
  testAttempts: [{ levelFilter: 'all', score: 3, total: 20, takenAt: '2026-12-14T09:00:00.000Z' }],
  settings: { ...SETTINGS, userName: 'Оля' },
  achievements: [{ id: 'sessions_1', earnedAt: '2026-12-14T10:00:00.000Z' }],
};

const META = { schemaVersion: 1, contentVersion: 'v1', exportedAt: '2026-12-14T12:00:00.000Z' };
const file = () => JSON.parse(serializeBackup(DATA, META));
const parse = (value: unknown) => parseBackup(typeof value === 'string' ? value : JSON.stringify(value), 1);

it('reads back what it wrote', () => {
  expect(parse(serializeBackup(DATA, META))).toEqual({ ok: true, backup: { ...META, data: DATA } });
});

it('names the file by the local day', () => {
  expect(backupFileName(new Date(2026, 11, 4, 23, 30))).toBe('zapas-backup-2026-12-04.json');
});

it('tells apart what is not a backup at all', () => {
  expect(parse('{ not json')).toEqual({ ok: false, error: 'not_backup' });
  expect(parse('[1]')).toEqual({ ok: false, error: 'not_backup' });
  expect(parse({ app: 'other', formatVersion: 1 })).toEqual({ ok: false, error: 'not_backup' });
});

it('refuses a file from a newer app, whatever is inside', () => {
  expect(parse({ ...file(), formatVersion: 2, data: 'new shape' })).toEqual({ ok: false, error: 'newer' });
  expect(parse({ ...file(), schemaVersion: 2 })).toEqual({ ok: false, error: 'newer' });
});

it('ignores fields and settings it does not know', () => {
  const value = file();
  value.data.wordProgress[0].extra = 1;
  value.data.settings.legacy = true;
  value.data.settings.checkCounter = 9;
  const result = parse(value);
  expect(result.ok && result.backup.data).toEqual(DATA);
});

describe('palette', () => {
  it('is carried over', () => {
    const data = { ...DATA, settings: { ...DATA.settings, palette: 'clay' as const } };
    const result = parse(serializeBackup(data, META));
    expect(result.ok && result.backup.data.settings.palette).toBe('clay');
  });

  it.each([['an unknown one (a later app)', 'neon'], ['not text', 7], ['null', null]])(
    '%s becomes the default and the file is still taken',
    (_, palette) => {
      const value = file();
      value.data.settings.palette = palette;
      const result = parse(value);
      expect(result.ok && result.backup.data.settings.palette).toBe('mint');
    },
  );

  it('a file from before palettes has none, so the current one stays', () => {
    const value = file();
    delete value.data.settings.palette;
    const result = parse(value);
    expect(result.ok && 'palette' in result.backup.data.settings).toBe(false);
  });
});

describe('speech', () => {
  it.each([
    ['a voice of another device is kept: speaking falls back by itself', 'id.Gone', 'id.Gone'],
    ['a broken voice becomes auto', 42, 'auto'],
    ['an endless voice becomes auto', 'x'.repeat(300), 'auto'],
  ])('%s', (_, stored, expected) => {
    const value = file();
    value.data.settings.speechVoice = stored;
    const result = parse(value);
    expect(result.ok && result.backup.data.settings.speechVoice).toBe(expected);
  });

  it('an unknown speed becomes the normal one and the file is still taken', () => {
    const value = file();
    value.data.settings.speechRate = 9;
    const result = parse(value);
    expect(result.ok && result.backup.data.settings.speechRate).toBe(1);
  });
});

it('leaves out a setting the file does not have', () => {
  const value = file();
  delete value.data.settings.sounds;
  const result = parse(value);
  expect(result.ok && 'sounds' in result.backup.data.settings).toBe(false);
});

type File = ReturnType<typeof file>;
const broken: [string, (value: File) => void][] = [
  ['a missing version', (v) => delete v.formatVersion],
  ['version zero', (v) => (v.schemaVersion = 0)],
  ['no export time', (v) => delete v.exportedAt],
  ['a missing table', (v) => delete v.data.dailyActivity],
  ['a table that is not a list', (v) => (v.data.testAttempts = {})],
  ['an unknown status', (v) => (v.data.wordProgress[0].status = 'new')],
  ['a word twice', (v) => (v.data.wordProgress[1].wordId = 1)],
  ['a fractional word id', (v) => (v.data.wordProgress[0].wordId = 1.5)],
  ['an unknown scheduler', (v) => (v.data.wordProgress[0].scheduler = 'fsrs')],
  ['a state the scheduler cannot use', (v) => (v.data.wordProgress[0].schedulerState = { stage: 9 })],
  ['an impossible day', (v) => (v.data.wordProgress[0].dueDate = '2026-02-30')],
  ['a negative counter', (v) => (v.data.wordProgress[0].wrongCount = -1)],
  ['a broken time', (v) => (v.data.wordProgress[0].addedAt = 'yesterday')],
  ['a missing nullable field', (v) => delete v.data.wordProgress[0].knownAt],
  ['a day twice', (v) => v.data.dailyActivity.push({ ...v.data.dailyActivity[0] })],
  ['an unknown level', (v) => (v.data.testAttempts[0].levelFilter = 'C2')],
  ['more right answers than questions', (v) => (v.data.testAttempts[0].score = 21)],
  ['a setting of the wrong type', (v) => (v.data.settings.sounds = 'yes')],
  ['a zero daily goal', (v) => (v.data.settings.dailyGoal = 0)],
  ['an endless name', (v) => (v.data.settings.userName = 'я'.repeat(200))],
  ['a reminder past midnight', (v) => (v.data.settings.reminderTime = 24 * 60)],
  ['a reminder between minutes', (v) => (v.data.settings.reminderTime = 600.5)],
  ['reminders that are not on or off', (v) => (v.data.settings.reminders = 1)],
  ['an avatar that is not text', (v) => (v.data.settings.avatar = 5)],
  ['an unknown way into «Знаю»', (v) => (v.data.wordProgress[1].knownVia = 'swipe')],
  ['a learning word with a way into «Знаю»', (v) => (v.data.wordProgress[0].knownVia = 'learned')],
  ['a known word without one', (v) => (v.data.wordProgress[1].knownVia = null)],
  ['more clean sessions than sessions', (v) => (v.data.dailyActivity[0].perfectSessions = 2)],
  ['an achievement twice', (v) => v.data.achievements.push({ ...v.data.achievements[0] })],
  ['an achievement without a time', (v) => (v.data.achievements[0].earnedAt = 'today')],
];

it.each(broken)('refuses the whole file over %s', (_name, damage) => {
  const value = file();
  damage(value);
  expect(parse(value)).toEqual({ ok: false, error: 'invalid' });
});

describe('files from before stage 11c', () => {
  function oldFile() {
    const value = file();
    value.schemaVersion = 1;
    delete value.data.achievements;
    for (const row of value.data.wordProgress) delete row.knownVia;
    for (const day of value.data.dailyActivity) delete day.perfectSessions;
    return value;
  }

  it('are taken, the new fields filled from the history', () => {
    const value = oldFile();
    value.data.wordProgress.push(
      progress(3, {
        status: 'known',
        knownAt: '2026-12-13T10:00:00.000Z',
        schedulerState: { stage: 5, reviewStep: 5, lapses: 0 },
        correctCount: 12,
      }),
    );
    delete value.data.wordProgress[2].knownVia;
    const result = parse(value);
    if (!result.ok) throw new Error(result.error);
    const { data } = result.backup;
    expect(data.wordProgress.map((row) => [row.wordId, row.knownVia])).toEqual([
      [1, null],
      [2, 'marked'], // known with stage 1: marked by hand
      [3, 'learned'], // every review passed
    ]);
    expect(data.dailyActivity[0].perfectSessions).toBe(0);
    expect(data.achievements).toEqual([]);
  });

  it('achievements this app does not know are left out, not refused', () => {
    const value = file();
    value.data.achievements.push({ id: 'known_5000', earnedAt: '2026-12-14T10:00:00.000Z' });
    const result = parse(value);
    expect(result.ok && result.backup.data.achievements.map((a) => a.id)).toEqual(['sessions_1']);
  });

  it('an avatar this app does not know is left out: the default applies', () => {
    for (const avatar of ['dragon.mint', 'letter.constructor']) {
      const value = file();
      value.data.settings.avatar = avatar;
      const result = parse(value);
      expect(result.ok && 'avatar' in result.backup.data.settings).toBe(false);
    }
  });
});
