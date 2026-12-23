import { migrate } from '../db/migrations';
import { createProgressRepo } from '../db/progressRepo';
import { createStatsRepo } from '../db/statsRepo';
import { progress } from '../db/testing/fixtures';
import { openNodeDatabase } from '../db/testing/nodeDriver';
import { createUserDataRepo } from '../db/userData';
import { parseBackup } from './format';
import { copyMarks } from './marks.web';
import { createReminderModel } from './reminderModel';
import { browser } from './testing/browser';

const NOW = new Date('2026-12-23T12:00:00.000Z');

async function setup(options: Parameters<typeof browser>[0] = {}) {
  const page = browser(options);
  copyMarks.forgotten();
  const db = openNodeDatabase();
  await migrate(db, '2026-12-01T00:00:00.000Z');
  const progressRepo = createProgressRepo(db);
  for (let id = 1; id <= 10; id += 1) await progressRepo.save(progress(id));
  const files = {
    share: jest.fn(async (_name: string, _text: string) => copyMarks.copied(NOW)),
    pick: jest.fn(async () => null),
  };
  const model = createReminderModel({
    progress: progressRepo,
    stats: createStatsRepo(db),
    userData: createUserDataRepo(db),
    files,
    marks: copyMarks,
    schemaVersion: 2,
    contentVersion: 'v1',
    now: () => NOW,
  });
  await model.getState().check();
  return { model, files, page, progress: progressRepo };
}

afterEach(() => jest.restoreAllMocks());

it('is due for progress that was never copied, and goes once a copy is saved', async () => {
  const { model, files } = await setup();
  expect(model.getState().due).toBe(true);
  await model.getState().save();
  expect(files.share.mock.calls[0][0]).toBe('zapas-backup-2026-12-23.json');
  const parsed = parseBackup(files.share.mock.calls[0][1], 2);
  expect(parsed.ok && parsed.backup.data.wordProgress).toHaveLength(10);
  expect(model.getState()).toMatchObject({ due: false, busy: false, failed: false });
});

it('stays when the share menu was closed', async () => {
  const { model, files } = await setup();
  files.share.mockImplementationOnce(async () => {});
  await model.getState().save();
  expect(model.getState().due).toBe(true);
});

it('says when saving failed', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
  const { model, files } = await setup();
  files.share.mockRejectedValueOnce(new Error('disk'));
  await model.getState().save();
  expect(model.getState()).toMatchObject({ due: true, busy: false, failed: true });
});

it('closes, and stays closed on the next look', async () => {
  const { model } = await setup();
  model.getState().dismiss();
  expect(model.getState().due).toBe(false);
  await model.getState().check();
  expect(model.getState().due).toBe(false);
});

it('shows nothing when the data cannot be read', async () => {
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  const { model, progress: repo } = await setup();
  jest.spyOn(repo, 'listAll').mockRejectedValueOnce(new Error('disk'));
  await model.getState().check();
  expect(model.getState().due).toBe(false);
});
