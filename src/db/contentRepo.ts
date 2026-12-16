// Read-only access to words.db (schema: docs/04-word-db.md).
import type { Database, SqlValue } from './database';
import { LEVELS, type ContentRepo, type Level, type Word, type WordFilter } from './types';

const COLUMNS = `id, word, ipa, pos, level, translation, translation_alt AS translationAlt, register,
  alt_register AS altRegister,
  example_en AS exampleEn, example_uk AS exampleUk, freq_rank AS freqRank`;

export function emptyLevelCounts(): Record<Level, number> {
  return Object.fromEntries(LEVELS.map((level) => [level, 0])) as Record<Level, number>;
}

export function createContentRepo(db: Database): ContentRepo {
  const select = (where: string[], params: SqlValue[]) =>
    db.all<Word>(
      `SELECT ${COLUMNS} FROM words
       ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY freq_rank, id`,
      params,
    );

  return {
    async getByIds(ids) {
      if (ids.length === 0) return [];
      return select([`id IN (${ids.map(() => '?').join(', ')})`], [...ids]);
    },

    list(filter: WordFilter = {}) {
      const where: string[] = [];
      const params: SqlValue[] = [];
      if (filter.level) {
        where.push('level = ?');
        params.push(filter.level);
      }
      if (filter.pos) {
        where.push('pos = ?');
        params.push(filter.pos);
      }
      return select(where, params);
    },

    async countByLevel() {
      const rows = await db.all<{ level: Level; count: number }>(
        'SELECT level, COUNT(*) AS count FROM words GROUP BY level',
      );
      const counts = emptyLevelCounts();
      for (const row of rows) counts[row.level] = row.count;
      return counts;
    },

    async getMeta() {
      const rows = await db.all<{ key: string; value: string }>('SELECT key, value FROM meta');
      const meta = new Map(rows.map((row) => [row.key, row.value]));
      return {
        contentVersion: meta.get('content_version') ?? '',
        builtAt: meta.get('built_at') ?? '',
        sourceAttribution: meta.get('source_attribution') ?? '',
      };
    },
  };
}
