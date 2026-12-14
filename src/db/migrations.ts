// The only way the user.db schema changes (CLAUDE.md rule 6). Never edit a released migration:
// add the next version.
import type { Database } from './database';

export type Migration = { version: number; sql: string };

export const MIGRATIONS: readonly Migration[] = [
  {
    version: 1,
    sql: `
      CREATE TABLE word_progress (
        word_id INTEGER PRIMARY KEY,
        status TEXT NOT NULL CHECK (status IN ('learning', 'known')),
        due_date TEXT,
        scheduler TEXT NOT NULL,
        scheduler_state TEXT NOT NULL,
        correct_count INTEGER NOT NULL DEFAULT 0,
        wrong_count INTEGER NOT NULL DEFAULT 0,
        first_seen_date TEXT,
        last_progressed_date TEXT,
        added_at TEXT NOT NULL,
        known_at TEXT,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX idx_word_progress_status ON word_progress(status, due_date);
      CREATE TABLE daily_activity (
        date TEXT PRIMARY KEY,
        words_progressed INTEGER NOT NULL DEFAULT 0,
        new_words_started INTEGER NOT NULL DEFAULT 0,
        sessions_completed INTEGER NOT NULL DEFAULT 0
      );
      CREATE TABLE test_attempts (
        id INTEGER PRIMARY KEY,
        level_filter TEXT NOT NULL,
        score INTEGER NOT NULL,
        total INTEGER NOT NULL,
        taken_at TEXT NOT NULL
      );
      CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    `,
  },
  {
    // Stage 11c, achievements (docs/11-motivation.md). `known_via` tells a word learned in the
    // app from one marked «Знаю» by hand. Existing rows: in v1 only simple5 existed, and only
    // its last review makes a word known with reviewStep 5 and right answers behind it;
    // `legacyKnownVia` (knownVia.ts) is the same rule for old backup files.
    version: 2,
    sql: `
      ALTER TABLE daily_activity ADD COLUMN perfect_sessions INTEGER NOT NULL DEFAULT 0;
      CREATE TABLE achievements (id TEXT PRIMARY KEY, earned_at TEXT NOT NULL);
      ALTER TABLE word_progress ADD COLUMN known_via TEXT
        CHECK (known_via IS NULL OR known_via IN ('learned', 'marked'));
      UPDATE word_progress SET known_via = CASE
          WHEN scheduler = 'simple5'
            AND json_valid(scheduler_state)
            AND json_extract(scheduler_state, '$.reviewStep') = 5
            AND correct_count > 0
          THEN 'learned' ELSE 'marked' END
        WHERE status = 'known';
    `,
  },
];

export async function migrate(
  db: Database,
  now: string,
  migrations: readonly Migration[] = MIGRATIONS,
): Promise<number> {
  await db.exec(
    'CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL)',
  );
  const [row] = await db.all<{ version: number | null }>(
    'SELECT MAX(version) AS version FROM schema_migrations',
  );
  const current = row.version ?? 0;
  const latest = migrations[migrations.length - 1].version;
  if (current > latest) {
    throw new Error(`user.db schema ${current} is newer than this app supports (${latest})`);
  }
  for (const migration of migrations.filter((m) => m.version > current)) {
    await db.transaction(async (tx) => {
      await tx.exec(migration.sql);
      await tx.run('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)', [
        migration.version,
        now,
      ]);
    });
  }
  return latest;
}
