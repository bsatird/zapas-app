import type { SqlExecutor } from './database';
import type { ProgressRepo, WordProgress } from './types';

// [property, column] — one list drives both reading and writing.
const FIELDS = [
  ['wordId', 'word_id'],
  ['status', 'status'],
  ['dueDate', 'due_date'],
  ['scheduler', 'scheduler'],
  ['schedulerState', 'scheduler_state'],
  ['correctCount', 'correct_count'],
  ['wrongCount', 'wrong_count'],
  ['firstSeenDate', 'first_seen_date'],
  ['lastProgressedDate', 'last_progressed_date'],
  ['addedAt', 'added_at'],
  ['knownAt', 'known_at'],
  ['knownVia', 'known_via'],
  ['updatedAt', 'updated_at'],
] as const satisfies readonly (readonly [keyof WordProgress, string])[];

const SELECT = `SELECT ${FIELDS.map(([key, column]) => `${column} AS ${key}`).join(', ')}
  FROM word_progress`;

const UPSERT = `INSERT INTO word_progress (${FIELDS.map(([, column]) => column).join(', ')})
  VALUES (${FIELDS.map(() => '?').join(', ')})
  ON CONFLICT(word_id) DO UPDATE SET
  ${FIELDS.slice(1).map(([, column]) => `${column} = excluded.${column}`).join(', ')}`;

type Row = Omit<WordProgress, 'schedulerState'> & { schedulerState: string };

export function createProgressRepo(db: SqlExecutor): ProgressRepo {
  const select = async (tail: string, params: (string | number)[] = []) => {
    const rows = await db.all<Row>(`${SELECT} ${tail}`, params);
    return rows.map((row): WordProgress => ({
      ...row,
      schedulerState: JSON.parse(row.schedulerState),
    }));
  };

  return {
    async get(wordId) {
      const [found] = await select('WHERE word_id = ?', [wordId]);
      return found ?? null;
    },
    listAll: () => select('ORDER BY word_id'),
    listByStatus: (status) => select('WHERE status = ? ORDER BY word_id', [status]),
    save: (progress) =>
      db.run(
        UPSERT,
        FIELDS.map(([key]) =>
          key === 'schedulerState' ? JSON.stringify(progress.schedulerState) : progress[key],
        ),
      ),
    remove: (wordId) => db.run('DELETE FROM word_progress WHERE word_id = ?', [wordId]),
  };
}
