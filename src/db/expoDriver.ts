// The only module that imports expo-sqlite.
import {
  importDatabaseFromAssetAsync,
  openDatabaseAsync,
  type SQLiteDatabase,
} from 'expo-sqlite';

import { createDatabase, type Database, type SqlValue } from './database';
import type { ContentFiles } from './installContent';

const CONTENT_NAME = 'words.db';
const USER_NAME = 'user.db';

function wrap(sqlite: SQLiteDatabase): Database {
  return createDatabase({
    exec: (sql) => sqlite.execAsync(sql),
    async run(sql, params = []) {
      await sqlite.runAsync(sql, params as SqlValue[]);
    },
    all: <T>(sql: string, params: readonly SqlValue[] = []) =>
      sqlite.getAllAsync<T>(sql, params as SqlValue[]),
    close: () => sqlite.closeAsync(),
  });
}

export const contentFiles: ContentFiles = {
  import: (forceOverwrite) =>
    importDatabaseFromAssetAsync(CONTENT_NAME, {
      assetId: require('../../assets/db/words.db'),
      forceOverwrite,
    }),
  open: async () => wrap(await openDatabaseAsync(CONTENT_NAME)),
};

export async function openUserDb(): Promise<Database> {
  const db = wrap(await openDatabaseAsync(USER_NAME));
  await db.exec('PRAGMA journal_mode = WAL');
  return db;
}
