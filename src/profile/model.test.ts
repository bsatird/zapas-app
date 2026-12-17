import { parseBackup, serializeBackup } from '../backup/format';
import { createContentRepo } from '../db/contentRepo';
import { migrate } from '../db/migrations';
import { createProgressRepo } from '../db/progressRepo';
import { createSettingsRepo } from '../db/settingsRepo';
import { createStatsRepo } from '../db/statsRepo';
import { progress, seedContent, word } from '../db/testing/fixtures';
import { openNodeDatabase } from '../db/testing/nodeDriver';
import { createUserDataRepo } from '../db/userData';
import { createVocabulary } from '../db/vocabulary';
import type { NotificationAccess } from '../reminders/service';
import { createProfileModel, remindersBlocked, remindersOn, shownAvatar, type ImportAnswer, type ProfileModel } from './model';

const KNOWN = { status: 'known' as const, knownAt: '2026-12-13T10:00:00.000Z' };

async function setup(options: { voice?: boolean; pick?: string | null; access?: NotificationAccess; answer?: NotificationAccess } = {}) {
  const contentDb = openNodeDatabase();
  await seedContent(contentDb, [word(1), word(2), word(3)]);
  const db = openNodeDatabase();
  await migrate(db, '2026-12-14T00:00:00.000Z');
  const progressRepo = createProgressRepo(db);
  const settings = createSettingsRepo(db);
  const userData = createUserDataRepo(db);
  await progressRepo.save(progress(1, KNOWN));
  await progressRepo.save(progress(2));
  await progressRepo.save(progress(99, KNOWN)); // a word that left words.db
  const log: string[] = [];
  const speech: string[] = [];
  const shared: { name: string; text: string }[] = [];
  const files = {
    share: jest.fn(async (name: string, text: string) => void shared.push({ name, text })),
    pick: jest.fn(async () => options.pick ?? null),
  };
  const ios = { access: options.access ?? ('undetermined' as NotificationAccess) };
  const earned: string[] = [];
  const notifications = {
    access: jest.fn(async () => ios.access),
    request: jest.fn(async () => {
      if (ios.access === 'undetermined') ios.access = options.answer ?? 'granted';
      return ios.access;
    }),
  };
  const model = createProfileModel({
    notifications,
    onRemindersChanged: async () => void log.push('replan'),
    earnedAchievements: async () => earned,
    settings,
    userData,
    vocabulary: createVocabulary(createContentRepo(contentDb), progressRepo, () => {}),
    files,
    schemaVersion: 1,
    contentVersion: 'v1',
    now: () => new Date(2026, 11, 14, 12, 0),
    ukrainianVoice: async () => options.voice ?? true,
    applyAudioMode: (on) => log.push(`audio ${on}`),
    applyTheme: (choice) => log.push(`theme ${choice}`),
    applyPalette: (id) => log.push(`palette ${id}`),
    applySpeech: (s) => speech.push(`${s.speechVoice} ${s.speechRate}`),
    onDataChanged: async (what) => void log.push(`data ${what}`),
  });
  await model.getState().load();
  return { speech, model, settings, userData, progress: progressRepo, stats: createStatsRepo(db), files, shared, log, ios, notifications, earned };
}

const s = (model: ProfileModel) => model.getState();
const quiet = () => jest.spyOn(console, 'error').mockImplementation(() => undefined);
const answer = (...answers: ImportAnswer[]) => jest.fn(async () => answers.shift() ?? 'cancel');

/** A backup with palette 'sea'; `palette: 'absent'` drops it, as in a file from before palettes. */
async function backupText(userName: string, palette: unknown = 'sea') {
  const env = await setup();
  await env.userData.wipe();
  await env.progress.save(progress(3, KNOWN));
  await env.settings.set('userName', userName);
  await env.settings.set('playInSilentMode', true);
  await env.settings.set('theme', 'dark');
  const data = await env.userData.read();
  const { palette: _, ...older } = data.settings;
  const settings = palette === 'absent' ? older : { ...data.settings, palette };
  return serializeBackup({ ...data, settings } as typeof data, {
    schemaVersion: 1,
    contentVersion: 'v1',
    exportedAt: '2026-12-01T00:00:00.000Z',
  });
}

afterEach(() => jest.restoreAllMocks());

describe('loading and settings', () => {
  it('applies a chosen speed at once and keeps it', async () => {
    const { model, settings, speech } = await setup();
    await s(model).set('speechRate', 0.75);
    expect(speech).toEqual(['auto 0.75']);
    expect(await settings.get('speechRate')).toBe(0.75);
  });

  it('a voice from a backup of another device is applied, never a failure', async () => {
    const data = JSON.parse(await backupText('Інна'));
    data.data.settings.speechVoice = 'com.apple.voice.enhanced.en-US.Elsewhere';
    const { model, speech } = await setup({ pick: JSON.stringify(data) });
    await s(model).importData(answer('replace'));
    expect(s(model).notice).toBe('imported');
    expect(speech).toEqual(['com.apple.voice.enhanced.en-US.Elsewhere 1']);
  });

  it('applies a chosen theme at once and keeps it', async () => {
    const { model, settings, log } = await setup();
    expect(s(model).settings?.theme).toBe('system');
    await s(model).set('theme', 'dark');
    expect(log).toEqual(['theme dark']);
    expect(await settings.get('theme')).toBe('dark');
    expect(s(model).settings?.theme).toBe('dark');
  });

  it('applies a chosen palette at once and keeps it', async () => {
    const { model, settings, log } = await setup();
    expect(s(model).settings?.palette).toBe('mint');
    await s(model).set('palette', 'violet');
    expect(log).toEqual(['palette violet']);
    expect(await settings.get('palette')).toBe('violet');
    expect(s(model).settings?.palette).toBe('violet');
  });

  it('does not apply a theme that was not saved', async () => {
    quiet();
    const { model, settings, log } = await setup();
    jest.spyOn(settings, 'set').mockRejectedValueOnce(new Error('disk'));
    await s(model).set('theme', 'light');
    expect(log).toEqual([]);
    expect(s(model).notice).toBe('save_failed');
  });

  it('shows the settings and counts known words that still exist', async () => {
    const { model } = await setup();
    expect(s(model)).toMatchObject({ status: 'ready', known: 1, hasUkrainianVoice: true, notice: null });
    expect(s(model).settings).toMatchObject({ dailyGoal: 10, newPerDay: 10, userName: '' });
  });

  it('reports a failed read and can try again', async () => {
    quiet();
    const { model, settings } = await setup();
    jest.spyOn(settings, 'getAll').mockRejectedValueOnce(new Error('disk'));
    await s(model).load();
    expect(s(model).status).toBe('error');
    await s(model).load();
    expect(s(model).status).toBe('ready');
  });

  it('knows when there is no Ukrainian voice', async () => {
    expect(s((await setup({ voice: false })).model).hasUkrainianVoice).toBe(false);
  });

  it('saves a setting and applies the silent mode one at once', async () => {
    const { model, settings, log } = await setup();
    await s(model).set('newPerDay', 20);
    await s(model).set('playInSilentMode', true);
    expect(await settings.getAll()).toMatchObject({ newPerDay: 20, playInSilentMode: true });
    expect(s(model).settings).toMatchObject({ newPerDay: 20, playInSilentMode: true });
    expect(log).toEqual(['replan', 'audio true']); // newPerDay changes the reminders
  });

  it('keeps the old value when saving fails', async () => {
    quiet();
    const { model, settings, log } = await setup();
    jest.spyOn(settings, 'set').mockRejectedValueOnce(new Error('disk'));
    await s(model).set('playInSilentMode', true);
    expect(s(model)).toMatchObject({ notice: 'save_failed', settings: { playInSilentMode: false } });
    expect(log).toEqual([]);
  });

  it('trims the name and keeps it short', async () => {
    const { model, settings } = await setup();
    await s(model).setName('  Оля  ');
    expect(await settings.get('userName')).toBe('Оля');
    await s(model).setName('я'.repeat(80));
    expect(await settings.get('userName')).toHaveLength(30);
  });

  it('says whether the name was saved', async () => {
    quiet();
    const { model, settings } = await setup();
    expect(await s(model).setName('Оля')).toBe(true);
    jest.spyOn(settings, 'set').mockRejectedValueOnce(new Error('disk'));
    expect(await s(model).setName('Марко')).toBe(false);
  });
});

describe('export', () => {
  it('shares a file named by the day that reads back as the current data', async () => {
    const { model, shared, userData } = await setup();
    await s(model).exportData();
    expect(shared[0].name).toBe('zapas-backup-2026-12-14.json');
    const parsed = parseBackup(shared[0].text, 1);
    expect(parsed.ok && parsed.backup.data).toEqual(await userData.read());
    expect(s(model).notice).toBeNull();
  });

  it('says so when it fails', async () => {
    quiet();
    const { model, files } = await setup();
    files.share.mockRejectedValueOnce(new Error('no space'));
    await s(model).exportData();
    expect(s(model)).toMatchObject({ notice: 'export_failed', busy: false });
  });
});

describe('import', () => {
  it('does nothing when no file is chosen', async () => {
    const { model, log } = await setup({ pick: null });
    const ask = answer('replace');
    await s(model).importData(ask);
    expect(ask).not.toHaveBeenCalled();
    expect(log).toEqual([]);
  });

  it.each([
    ['{', 'not_backup'],
    [JSON.stringify({ app: 'zapas', formatVersion: 9, schemaVersion: 1 }), 'newer'],
    [JSON.stringify({ app: 'zapas', formatVersion: 1, schemaVersion: 1 }), 'invalid'],
  ])('refuses %s as %s and touches nothing', async (text, notice) => {
    const { model, userData } = await setup({ pick: text });
    const before = await userData.read();
    const ask = answer('replace');
    await s(model).importData(ask);
    expect(ask).not.toHaveBeenCalled();
    expect(s(model).notice).toBe(notice);
    expect(await userData.read()).toEqual(before);
  });

  it('shows what is in the file and what is here, and waits for consent', async () => {
    const { model, userData } = await setup({ pick: await backupText('З файлу') });
    const before = await userData.read();
    const ask = answer('cancel');
    await s(model).importData(ask);
    expect(ask).toHaveBeenCalledWith(
      { learning: 0, known: 1, tests: 0 },
      { learning: 1, known: 2, tests: 0 },
      new Date('2026-12-01T00:00:00.000Z'),
    );
    expect(await userData.read()).toEqual(before);
  });

  it('replaces the data and brings the rest of the app up to date', async () => {
    const { model, userData, log } = await setup({ pick: await backupText('З файлу') });
    await s(model).importData(answer('replace'));
    expect((await userData.read()).wordProgress.map((row) => row.wordId)).toEqual([3]);
    expect(s(model)).toMatchObject({ notice: 'imported', known: 1, settings: { userName: 'З файлу' } });
    expect(log).toEqual(['audio true', 'theme dark', 'palette sea', 'data imported']);
  });

  it('can save a copy of the current data first, then asks again', async () => {
    const { model, shared } = await setup({ pick: await backupText('З файлу') });
    const ask = answer('backup', 'replace');
    await s(model).importData(ask);
    expect(ask).toHaveBeenCalledTimes(2);
    const copy = parseBackup(shared[0].text, 1);
    expect(copy.ok && copy.backup.data.wordProgress).toHaveLength(3);
    expect(s(model).notice).toBe('imported');
  });

  it.each([
    ['a palette the file holds is applied', 'sea', 'sea'],
    ['a file from before palettes keeps the current one', 'absent', 'forest'],
    ['an unknown palette (a later app) becomes the default', 'neon', 'mint'],
    ['a broken palette becomes the default', 42, 'mint'],
  ])('%s', async (_, inFile, expected) => {
    const { model, settings, log } = await setup({ pick: await backupText('З файлу', inFile) });
    await settings.set('palette', 'forest');
    await s(model).importData(answer('replace'));
    expect(s(model)).toMatchObject({ notice: 'imported', settings: { palette: expected } });
    expect(await settings.get('palette')).toBe(expected);
    expect(log).toContain(`palette ${expected}`);
  });

  it('keeps the data when writing fails', async () => {
    quiet();
    const { model, userData, log } = await setup({ pick: await backupText('З файлу') });
    const before = await userData.read();
    jest.spyOn(userData, 'replace').mockRejectedValueOnce(new Error('disk'));
    await s(model).importData(answer('replace'));
    expect(s(model)).toMatchObject({ notice: 'import_failed', busy: false });
    expect(await userData.read()).toEqual(before);
    expect(log).toEqual([]);
  });
});

describe('reset', () => {
  it.each([[[false]], [[true, false]]])('keeps everything unless confirmed twice (%j)', async (answers) => {
    const { model, userData } = await setup();
    const before = await userData.read();
    await s(model).reset(async () => answers.shift()!);
    expect(await userData.read()).toEqual(before);
  });

  it('wipes everything after two confirmations', async () => {
    const { model, userData, log, settings } = await setup();
    await settings.set('userName', 'Оля');
    const steps: number[] = [];
    await s(model).reset(async (step) => steps.push(step) > 0);
    expect(steps).toEqual([1, 2]);
    expect((await userData.read()).wordProgress).toEqual([]);
    expect(s(model)).toMatchObject({ notice: 'wiped', known: 0, settings: { userName: '' } });
    expect(log).toEqual(['audio false', 'theme system', 'palette mint', 'data wiped']);
  });

  it('keeps the chosen palette: it is the look, not progress', async () => {
    const { model, settings, log } = await setup();
    await s(model).set('palette', 'clay');
    await settings.set('theme', 'dark');
    await s(model).reset(async () => true);
    expect(s(model)).toMatchObject({ notice: 'wiped', settings: { palette: 'clay', theme: 'system' } });
    expect(await settings.get('palette')).toBe('clay');
    expect(log).toEqual(['palette clay', 'audio false', 'theme system', 'palette clay', 'data wiped']);
  });

  it('the rest of the app follows the wiped data even when this screen cannot show it', async () => {
    quiet();
    const { model, log, settings } = await setup();
    jest.spyOn(settings, 'getAll').mockRejectedValueOnce(new Error('disk'));
    await s(model).reset(async () => true);
    expect(s(model)).toMatchObject({ status: 'error', notice: 'wiped' });
    expect(log).toContain('data wiped'); // reminders cancelled, achievements cleared
  });

  it('ignores a second request while the first is being answered', async () => {
    const { model } = await setup();
    let answerFirst = (_: boolean) => {};
    const first = s(model).reset(() => new Promise<boolean>((done) => (answerFirst = done)));
    const ask = jest.fn(async () => true);
    await s(model).reset(ask);
    expect(ask).not.toHaveBeenCalled();
    answerFirst(false);
    await first;
    expect(s(model).busy).toBe(false);
  });
});

describe('reminders', () => {
  test('off by default; iOS is not asked until the switch is turned on', async () => {
    const env = await setup();
    expect(remindersOn(s(env.model))).toBe(false);
    expect(env.notifications.request).not.toHaveBeenCalled();
    await s(env.model).setReminders(true);
    expect(env.notifications.request).toHaveBeenCalledTimes(1);
    expect(remindersOn(s(env.model))).toBe(true);
    expect(await env.settings.get('reminders')).toBe(true);
    expect(env.log).toContain('replan');
  });

  test('refused: the switch stays off, the way to Settings is shown, the wish is kept', async () => {
    const env = await setup({ answer: 'denied' });
    await s(env.model).setReminders(true);
    expect(remindersOn(s(env.model))).toBe(false);
    expect(remindersBlocked(s(env.model))).toBe(true);
    expect(await env.settings.get('reminders')).toBe(true);
    // Allowed in iOS Settings: back in the app, reminders are on without another switch.
    env.ios.access = 'granted';
    await s(env.model).checkNotifications();
    expect(remindersOn(s(env.model))).toBe(true);
    expect(remindersBlocked(s(env.model))).toBe(false);
    // Switched off while refused: the explanation goes away.
    env.ios.access = 'denied';
    await s(env.model).checkNotifications();
    await s(env.model).setReminders(false);
    expect(remindersBlocked(s(env.model))).toBe(false);
  });

  test('denied earlier: no question at all, only the explanation', async () => {
    const env = await setup({ access: 'denied' });
    expect(remindersBlocked(s(env.model))).toBe(false); // nothing asked for yet
    await s(env.model).setReminders(true);
    expect(remindersBlocked(s(env.model))).toBe(true);
    expect(await env.settings.get('reminders')).toBe(true);
  });

  test('permission taken away in iOS Settings: the switch shows off and says why', async () => {
    const env = await setup({ access: 'granted' });
    await s(env.model).setReminders(true);
    env.ios.access = 'denied';
    await s(env.model).checkNotifications();
    expect(remindersOn(s(env.model))).toBe(false);
    expect(remindersBlocked(s(env.model))).toBe(true);
    expect(env.log.filter((l) => l === 'replan')).toHaveLength(2);
    // Allowed again: the wish was kept, so reminders are back without another switch.
    env.ios.access = 'granted';
    await s(env.model).checkNotifications();
    expect(remindersOn(s(env.model))).toBe(true);
    expect(remindersBlocked(s(env.model))).toBe(false);
  });

  test('off, the time, the goal and the daily allowance plan the reminders again', async () => {
    const env = await setup({ access: 'granted' });
    await s(env.model).setReminders(false);
    await s(env.model).set('reminderTime', 8 * 60);
    await s(env.model).set('dailyGoal', 20);
    await s(env.model).set('newPerDay', 5);
    await s(env.model).set('sounds', false);
    expect(env.log.filter((l) => l === 'replan')).toHaveLength(4);
    expect(await env.settings.get('reminderTime')).toBe(480);
  });
});

describe('avatar', () => {
  test('the letter on light mint until something else is chosen', async () => {
    const env = await setup();
    expect(shownAvatar(s(env.model))).toMatchObject({ icon: { id: 'letter' }, color: 'mintSoft' });
    await s(env.model).set('avatar', 'leaf.sky');
    expect(shownAvatar(s(env.model))).toMatchObject({ icon: { id: 'leaf' }, color: 'sky' });
  });

  test('an icon is shown only while its achievement is earned', async () => {
    const env = await setup();
    await env.settings.set('avatar', 'flame.plum');
    await s(env.model).load();
    expect(shownAvatar(s(env.model))).toMatchObject({ icon: { id: 'letter' }, color: 'plum' });
    env.earned.push('streak_7');
    await s(env.model).load();
    expect(shownAvatar(s(env.model))).toMatchObject({ icon: { id: 'flame' }, color: 'plum' });
  });
});
