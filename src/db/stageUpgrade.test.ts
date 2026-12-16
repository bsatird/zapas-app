// Updates on a phone with progress: words.db at stage 10a (the 300-word pilot → 1000 words),
// stage 11a (the `register` column) and stage 10b (`alt_register`, homograph twins); user.db at stage 11c (schema 2, achievements). The device copy of words.db is a real file here, replaced
// the way installContent does it.
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import manifest from '../../assets/db/words.manifest.json';
import { collectFacts } from '../achievements/facts';
import { parseBackup, serializeBackup } from '../backup/format';
import { createAchievements } from '../achievements/service';
import type { ContentFiles } from './installContent';
import { createContentRepo } from './contentRepo';
import { migrate, MIGRATIONS } from './migrations';
import { openData } from './openData';
import type { Word } from './types';
import { progress, seedContent, word } from './testing/fixtures';
import { openNodeDatabase } from './testing/nodeDriver';

const root = join(__dirname, '../..');
const bundled = join(root, 'assets/db/words.db');

// The frozen pilot pairs; the pipeline fails the build if any of them changes.
const pilot = new Map(
  readFileSync(join(root, 'scripts/wordlist/curated/pilot_ids.snapshot.csv'), 'utf-8')
    .trim()
    .split(/\r?\n/)
    .slice(1)
    .map((line) => {
      const [id, ...rest] = line.split(',');
      return [Number(id), rest.join(',')] as const;
    }),
);

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'zapas-upgrade-'));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

function deviceFiles(source: string): ContentFiles {
  const copy = join(dir, 'words.db');
  return {
    async import(overwrite) {
      if (overwrite || !existsSync(copy)) copyFileSync(source, copy);
    },
    async open() {
      return openNodeDatabase(copy);
    },
  };
}

async function pilotDatabase(): Promise<string> {
  const path = join(dir, 'pilot.db');
  const db = openNodeDatabase(path);
  const words = [...pilot].map(([id, text]) => ({ ...word(id), word: text }));
  await seedContent(db, words, '0.1.0-pilot+test');
  await db.close();
  return path;
}

const launch = (source: string, version: string) =>
  openData({
    content: deviceFiles(source),
    expectedVersion: version,
    openUserDb: async () => openNodeDatabase(join(dir, 'user.db')),
    now: '2026-12-14T10:00:00.000Z',
  });

test('progress on pilot words keeps its ids after the update to the bundled database', async () => {
  expect(pilot.size).toBe(300);
  const learning = progress(5, { correctCount: 3, wrongCount: 1 });
  const known = progress(120, { status: 'known', knownAt: '2026-12-13T12:00:00.000Z' });

  const before = await launch(await pilotDatabase(), '0.1.0-pilot+test');
  expect((await before.vocabulary.counts()).new).toBe(300);
  await before.progress.save(learning);
  await before.progress.save(known);
  await before.close();

  const after = await launch(bundled, manifest.content_version);
  const learningNow = await after.vocabulary.list({ status: 'learning' });
  const knownNow = await after.vocabulary.list({ status: 'known' });
  expect(learningNow.map((v) => [v.word.id, v.word.word, v.progress])).toEqual([
    [5, pilot.get(5), learning],
  ]);
  expect(knownNow.map((v) => [v.word.id, v.word.word, v.progress])).toEqual([
    [120, pilot.get(120), known],
  ]);
  expect(await after.vocabulary.counts()).toEqual({
    new: manifest.word_count - 2,
    learning: 1,
    known: 1,
  });
  await after.close();
});

// What stage 10a shipped: no `register` column, the style mark at the end of the translation.
const MARKS = { none: '', colloq: ' (розм.)', rude: ' (груб.)', vulgar: ' (вульг.)', offensive: ' (образл.)' };
const STAGE_10A = '0.2.0-stage10a+07aa2254';

async function stage10aDatabase(words: Word[]): Promise<string> {
  const path = join(dir, 'stage10a.db');
  const db = openNodeDatabase(path);
  const old = words.map((w) => ({ ...w, translation: w.translation + MARKS[w.register] }));
  await seedContent(db, old, STAGE_10A, { schema: 'stage10a' });
  await db.close();
  return path;
}

// Ids themselves are guarded by the pipeline (check_stable_ids, the pilot snapshot) and by
// bundledContent.test.ts against ids.csv; here the stage 10a copy is made from today's words.
test('stage 11a: the copy without `register` is replaced and progress stays on its words', async () => {
  const bundledDb = openNodeDatabase(bundled);
  const words = await createContentRepo(bundledDb).list();
  await bundledDb.close();
  const kid = words.find((w) => w.word === 'kid')!;
  expect(kid.register).toBe('colloq');

  const learning = progress(kid.id, { correctCount: 2 });
  const known = progress(5, { status: 'known', knownAt: '2026-12-14T12:00:00.000Z' });
  const before = await launch(await stage10aDatabase(words), STAGE_10A);
  await before.progress.save(learning);
  await before.progress.save(known);
  // The new code cannot read the old copy: only replacing it keeps the app working.
  await expect(before.content.list()).rejects.toThrow(/register/);
  await before.close();
  const copy = openNodeDatabase(join(dir, 'words.db'));
  const columns = await copy.all<{ name: string }>('SELECT name FROM pragma_table_info(?)', ['words']);
  expect(columns.map((c) => c.name)).not.toContain('register');
  await copy.close();

  const after = await launch(bundled, manifest.content_version);
  expect((await after.content.getMeta()).contentVersion).toBe(manifest.content_version);
  const learningNow = await after.vocabulary.list({ status: 'learning' });
  expect(learningNow.map((v) => [v.word.id, v.word.word, v.word.translation, v.word.register, v.progress])).toEqual([
    [kid.id, 'kid', 'дитина', 'colloq', learning],
  ]);
  const knownNow = await after.vocabulary.list({ status: 'known' });
  expect(knownNow.map((v) => [v.word.id, v.progress])).toEqual([[5, known]]);
  expect((await after.content.list()).map((w) => [w.id, w.word])).toEqual(words.map((w) => [w.id, w.word]));
  await after.close();
});

// What stage 11a shipped (and the public release): `register`, but no `alt_register`.
const STAGE_11A = '0.3.0-stage11a+35103ab0';

test('stage 10b: the copy without `alt_register` is replaced and progress stays on its words', async () => {
  const bundledDb = openNodeDatabase(bundled);
  const words = await createContentRepo(bundledDb).list();
  await bundledDb.close();
  const path = join(dir, 'stage11a.db');
  const old = openNodeDatabase(path);
  await seedContent(old, words, STAGE_11A, { schema: 'stage11a' });
  await old.close();

  const record = words.find((w) => w.word === 'record')!;
  const learning = progress(record.id, { correctCount: 4 });
  const before = await launch(path, STAGE_11A);
  await before.progress.save(learning);
  await expect(before.content.list()).rejects.toThrow(/alt_register/);
  await before.close();

  const after = await launch(bundled, manifest.content_version);
  const now = await after.vocabulary.list({ status: 'learning' });
  expect(now.map((v) => [v.word.id, v.word.word, v.word.pos, v.progress])).toEqual([
    [record.id, 'record', record.pos, learning],
  ]);
  expect((await after.content.list()).every((w) => w.altRegister !== undefined)).toBe(true);
  await after.close();
});

// Stage 11c: user.db goes from schema 1 to 2 under a phone's progress. Rows are written the way
// stage 11b wrote them (no `known_via`, no `perfect_sessions`), straight in SQL.
test('stage 11c: progress made before achievements keeps its data and earns them at once', async () => {
  const userPath = join(dir, 'user.db');
  const old = openNodeDatabase(userPath);
  await migrate(old, '2026-12-01T00:00:00.000Z', MIGRATIONS.slice(0, 1));
  const row = (id: number, status: string, state: object, correct: number, knownAt: string | null) =>
    old.run(
      `INSERT INTO word_progress (word_id, status, due_date, scheduler, scheduler_state, correct_count,
        wrong_count, first_seen_date, last_progressed_date, added_at, known_at, updated_at)
       VALUES (?, ?, NULL, 'simple5', ?, ?, 0, '2026-11-01', '2026-12-01', ?, ?, ?)`,
      [id, status, JSON.stringify(state), correct, '2026-11-01T10:00:00.000Z', knownAt, '2026-12-01T10:00:00.000Z'],
    );
  const finished = { stage: 5, reviewStep: 5, lapses: 0 };
  for (const id of [1, 2, 3]) await row(id, 'known', finished, 10, '2026-12-01T10:00:00.000Z'); // learned
  for (const id of [4, 5, 6, 7, 8, 9, 10, 11, 12, 13]) {
    await row(id, 'known', { stage: 1, reviewStep: 0, lapses: 0 }, 0, '2026-12-01T10:00:00.000Z'); // swiped
  }
  await row(14, 'learning', { stage: 5, reviewStep: 2, lapses: 0 }, 6, null);
  for (const date of ['2026-12-10', '2026-12-11', '2026-12-12']) {
    await old.run('INSERT INTO daily_activity VALUES (?, 5, 0, 1)', [date]);
  }
  await old.run("INSERT INTO test_attempts (level_filter, score, total, taken_at) VALUES ('all', 18, 20, ?)", [
    '2026-12-12T10:00:00.000Z',
  ]);
  await old.run("INSERT INTO settings VALUES ('userName', '\"Оля\"'), ('dailyGoal', '15')");
  await old.close();

  const after = await launch(bundled, manifest.content_version);
  expect(after.schemaVersion).toBe(2);
  const known = await after.progress.listByStatus('known');
  expect(known.map((r) => [r.wordId, r.knownVia])).toEqual([
    [1, 'learned'],
    [2, 'learned'],
    [3, 'learned'],
    ...[4, 5, 6, 7, 8, 9, 10, 11, 12, 13].map((id) => [id, 'marked']),
  ]);
  expect((await after.progress.get(14))!.knownVia).toBeNull();
  expect(await after.vocabulary.counts()).toMatchObject({ known: 13, learning: 1 });
  expect(await after.stats.listDays('2026-12-10', '2026-12-12')).toHaveLength(3);
  expect((await after.settings.getAll()).dailyGoal).toBe(15);

  const service = createAchievements({
    facts: () => collectFacts(after),
    repo: after.achievements,
    clock: () => new Date('2026-12-14T10:00:00.000Z'),
    generation: after.userData.generation,
  });
  // One batch, the swiped words left out: 3 learned words reach «Перше слово», not «Десятка».
  expect((await service.sync()).map((a) => a.id)).toEqual(['known_1', 'streak_3', 'sessions_1', 'test_1', 'test_90']);
  expect(await service.sync()).toEqual([]);

  // A backup of the upgraded data goes the whole way round.
  const data = await after.userData.read();
  expect(data.achievements).toHaveLength(5);
  const meta = { schemaVersion: 2, contentVersion: manifest.content_version, exportedAt: '2026-12-14T10:00:00.000Z' };
  const parsed = parseBackup(serializeBackup(data, meta), after.schemaVersion);
  expect(parsed).toEqual({ ok: true, backup: { ...meta, data } });
  await after.userData.wipe();
  await after.userData.replace(data);
  expect(await after.userData.read()).toEqual(data);
  await after.close();
});

// Stage 10b, the whole step: the public release (1000 words, ids 1..1000) → the 5104 entries.
// release_ids.snapshot.csv is that release's id → word/pos list (taken from its words.db).
test('stage 10b: a device with the 1000-word release moves to 5104 entries; every old id keeps its word', async () => {
  const snapshot = readFileSync(join(root, 'scripts/wordlist/curated/release_ids.snapshot.csv'), 'utf-8')
    .trim()
    .split(/\r?\n/)
    .slice(1)
    .map((line) => {
      const [id, word, pos] = line.split(',');
      return { id: Number(id), word, pos };
    });
  expect(snapshot).toHaveLength(1000);

  const bundledDb = openNodeDatabase(bundled);
  const words = await createContentRepo(bundledDb).list();
  await bundledDb.close();
  const byId = new Map(words.map((w) => [w.id, w]));
  const releaseWords = snapshot.map((s) => ({ ...byId.get(s.id)!, word: s.word, pos: s.pos as Word['pos'] }));
  const path = join(dir, 'release.db');
  const old = openNodeDatabase(path);
  await seedContent(old, releaseWords, STAGE_11A, { schema: 'stage11a' });
  await old.close();

  const learning = progress(1, { correctCount: 3 });
  const known = progress(500, { status: 'known', knownAt: '2026-12-14T12:00:00.000Z' });
  const last = progress(1000, { status: 'known', knownAt: '2026-12-14T12:00:00.000Z' });
  const before = await launch(path, STAGE_11A);
  for (const row of [learning, known, last]) await before.progress.save(row);
  await before.close();

  const after = await launch(bundled, manifest.content_version);
  expect(manifest.word_count).toBe(5104);
  expect(await after.vocabulary.counts()).toEqual({ new: 5104 - 3, learning: 1, known: 2 });
  const now = new Map((await after.content.list()).map((w) => [w.id, w]));
  for (const s of snapshot) expect([s.id, now.get(s.id)?.word, now.get(s.id)?.pos]).toEqual([s.id, s.word, s.pos]);
  const rows = await after.vocabulary.list();
  expect(rows.filter((v) => v.progress).map((v) => [v.word.id, v.progress])).toEqual(
    expect.arrayContaining([[1, learning], [500, known], [1000, last]]),
  );
  await after.close();
});
