/// <reference types="node" />
// Test-only driver: the real SQL engine of Node, so repositories are tested without a phone.
import { DatabaseSync } from 'node:sqlite';

import { createDatabase, type Database } from '../database';

export function openNodeDatabase(path = ':memory:'): Database {
  const sqlite = new DatabaseSync(path);
  return createDatabase({
    async exec(sql) {
      sqlite.exec(sql);
    },
    async run(sql, params = []) {
      sqlite.prepare(sql).run(...params);
    },
    async all<T>(sql: string, params: readonly (string | number | null)[] = []) {
      return sqlite
        .prepare(sql)
        .all(...params)
        .map((row) => ({ ...row }) as T);
    },
    async close() {
      sqlite.close();
    },
  });
}
