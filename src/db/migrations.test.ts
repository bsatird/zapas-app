import { legacyKnownVia } from './knownVia';
import { migrate, MIGRATIONS } from './migrations';
import { openNodeDatabase } from './testing/nodeDriver';

const NOW = '2026-12-13T10:00:00.000Z';
const latest = MIGRATIONS[MIGRATIONS.length - 1].version;

async function tables(db: ReturnType<typeof openNodeDatabase>) {
  const rows = await db.all<{ name: string }>(
    "SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name",
  );
  return rows.map((r) => r.name);
}

test('creates the whole schema in an empty database', async () => {
  const db = openNodeDatabase();
  expect(await migrate(db, NOW)).toBe(latest);
  expect(await tables(db)).toEqual([
    'achievements',
    'daily_activity',
    'schema_migrations',
    'settings',
    'test_attempts',
    'word_progress',
  ]);
});

test('running again changes nothing', async () => {
  const db = openNodeDatabase();
  await migrate(db, NOW);
  await migrate(db, '2027-01-01T00:00:00.000Z');
  expect(await db.all('SELECT version, applied_at FROM schema_migrations')).toEqual(
    MIGRATIONS.map((m) => ({ version: m.version, applied_at: NOW })),
  );
});

test('a newer migration keeps the existing data', async () => {
  const db = openNodeDatabase();
  await migrate(db, NOW);
  await db.run("INSERT INTO settings VALUES ('dailyGoal', '15')");
  const next = { version: latest + 1, sql: 'ALTER TABLE settings ADD COLUMN note TEXT' };
  expect(await migrate(db, NOW, [...MIGRATIONS, next])).toBe(latest + 1);
  expect(await db.all('SELECT * FROM settings')).toEqual([
    { key: 'dailyGoal', value: '15', note: null },
  ]);
});

test('a broken migration leaves no half-applied schema', async () => {
  const db = openNodeDatabase();
  await migrate(db, NOW);
  const broken = { version: latest + 1, sql: 'CREATE TABLE half (x); THIS IS NOT SQL;' };
  await expect(migrate(db, NOW, [...MIGRATIONS, broken])).rejects.toThrow();
  expect(await tables(db)).not.toContain('half');
  expect(await db.all('SELECT version FROM schema_migrations')).toHaveLength(MIGRATIONS.length);
});

test('refuses a database made by a newer app and leaves it alone', async () => {
  const db = openNodeDatabase();
  await migrate(db, NOW);
  await db.run('INSERT INTO schema_migrations VALUES (?, ?)', [latest + 5, NOW]);
  await expect(migrate(db, NOW)).rejects.toThrow('newer');
});

describe('version 2: achievements (stage 11c)', () => {
  const ROW = `INSERT INTO word_progress (word_id, status, due_date, scheduler, scheduler_state,
    correct_count, wrong_count, added_at, known_at, updated_at) VALUES (?, ?, NULL, ?, ?, ?, 0, ?, ?, ?)`;
  const at = '2026-12-01T10:00:00.000Z';
  const state = (stage: number, reviewStep: number) => JSON.stringify({ stage, reviewStep, lapses: 0 });

  // The stage 11b schema with what a phone may hold: words learned in the app and words marked.
  async function version1() {
    const db = openNodeDatabase();
    await migrate(db, NOW, MIGRATIONS.slice(0, 1));
    const rows: [number, string, string, string, number, string | null][] = [
      [1, 'known', 'simple5', state(5, 5), 14, at], // every stage and review: learned
      [2, 'known', 'simple5', state(1, 0), 0, at], // swiped from the dictionary
      [3, 'known', 'simple5', state(3, 0), 2, at], // swiped while learning
      [4, 'known', 'simple5', state(5, 2), 7, at], // swiped half way through the reviews
      [5, 'learning', 'simple5', state(5, 3), 8, null],
      [6, 'known', 'simple5', state(5, 5), 0, at], // a finished state without answers: by hand
      [7, 'known', 'simple5', 'not json', 3, at], // damaged: never counted as learned
    ];
    for (const [id, status, scheduler, schedulerState, correct, knownAt] of rows) {
      await db.run(ROW, [id, status, scheduler, schedulerState, correct, at, knownAt, at]);
    }
    await db.run('INSERT INTO daily_activity VALUES (?, 4, 2, 1)', ['2026-12-01']);
    await db.run("INSERT INTO settings VALUES ('userName', '\"Оля\"')");
    return db;
  }

  test('keeps every row and tells learned words from marked ones by their history', async () => {
    const db = await version1();
    expect(await migrate(db, NOW)).toBe(2);
    expect(await db.all('SELECT word_id AS id, known_via AS via FROM word_progress ORDER BY word_id')).toEqual([
      { id: 1, via: 'learned' },
      { id: 2, via: 'marked' },
      { id: 3, via: 'marked' },
      { id: 4, via: 'marked' },
      { id: 5, via: null },
      { id: 6, via: 'marked' },
      { id: 7, via: 'marked' },
    ]);
    expect(await db.all('SELECT * FROM daily_activity')).toEqual([
      { date: '2026-12-01', words_progressed: 4, new_words_started: 2, sessions_completed: 1, perfect_sessions: 0 },
    ]);
    expect(await db.all('SELECT * FROM settings')).toEqual([{ key: 'userName', value: '"Оля"' }]);
    expect(await db.all('SELECT * FROM achievements')).toEqual([]);
  });

  test('refuses a source that is not one of the two', async () => {
    const db = openNodeDatabase();
    await migrate(db, NOW);
    await expect(
      db.run("INSERT INTO word_progress (word_id, status, scheduler, scheduler_state, added_at, updated_at, known_via) VALUES (1, 'known', 'simple5', '{}', ?, ?, 'swipe')", [at, at]),
    ).rejects.toThrow();
  });

  test('the rule for old backup files gives the same answer as the migration', async () => {
    const db = await version1();
    const before = await db.all<{ id: number; status: string; scheduler: string; state: string; correct: number }>(
      'SELECT word_id AS id, status, scheduler, scheduler_state AS state, correct_count AS correct FROM word_progress ORDER BY word_id',
    );
    await migrate(db, NOW);
    const after = await db.all<{ via: string | null }>('SELECT known_via AS via FROM word_progress ORDER BY word_id');
    const parse = (text: string) => {
      try {
        return JSON.parse(text);
      } catch {
        return text;
      }
    };
    expect(
      before.map((row) =>
        legacyKnownVia({
          status: row.status as 'known' | 'learning',
          scheduler: row.scheduler,
          schedulerState: parse(row.state),
          correctCount: row.correct,
        }),
      ),
    ).toEqual(after.map((row) => row.via));
  });
});
