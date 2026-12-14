import type { SqlExecutor } from './database';
import type { DailyActivity, StatsRepo, TestAttempt } from './types';

const DAY = `SELECT date, words_progressed AS wordsProgressed,
  new_words_started AS newWordsStarted, sessions_completed AS sessionsCompleted,
  perfect_sessions AS perfectSessions
  FROM daily_activity`;

const ATTEMPT = 'id, level_filter AS levelFilter, score, total, taken_at AS takenAt';

export function emptyDay(date: string): DailyActivity {
  return { date, wordsProgressed: 0, newWordsStarted: 0, sessionsCompleted: 0, perfectSessions: 0 };
}

export function createStatsRepo(db: SqlExecutor): StatsRepo {
  return {
    async getDay(date) {
      const [row] = await db.all<DailyActivity>(`${DAY} WHERE date = ?`, [date]);
      return row ?? emptyDay(date);
    },

    listDays: (from, to) =>
      db.all<DailyActivity>(`${DAY} WHERE date BETWEEN ? AND ? ORDER BY date`, [from, to]),

    addToDay: (date, delta) =>
      db.run(
        `INSERT INTO daily_activity (date, words_progressed, new_words_started, sessions_completed, perfect_sessions)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(date) DO UPDATE SET
           words_progressed = words_progressed + excluded.words_progressed,
           new_words_started = new_words_started + excluded.new_words_started,
           sessions_completed = sessions_completed + excluded.sessions_completed,
           perfect_sessions = perfect_sessions + excluded.perfect_sessions`,
        [
          date,
          delta.wordsProgressed ?? 0,
          delta.newWordsStarted ?? 0,
          delta.sessionsCompleted ?? 0,
          delta.perfectSessions ?? 0,
        ],
      ),

    async addTestAttempt(attempt) {
      const [row] = await db.all<TestAttempt>(
        `INSERT INTO test_attempts (level_filter, score, total, taken_at) VALUES (?, ?, ?, ?)
         RETURNING ${ATTEMPT}`,
        [attempt.levelFilter, attempt.score, attempt.total, attempt.takenAt],
      );
      return row;
    },

    listTestAttempts: (levelFilter) =>
      db.all<TestAttempt>(
        `SELECT ${ATTEMPT} FROM test_attempts ${levelFilter ? 'WHERE level_filter = ?' : ''}
         ORDER BY taken_at DESC, id DESC`,
        levelFilter ? [levelFilter] : [],
      ),
  };
}
