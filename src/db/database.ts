// A thin SQL boundary: repositories see only `Database`, so they run on expo-sqlite in the app
// and on Node's SQLite in tests.

export type SqlValue = string | number | null;

export type SqlExecutor = {
  exec(sql: string): Promise<void>;
  run(sql: string, params?: readonly SqlValue[]): Promise<void>;
  all<T>(sql: string, params?: readonly SqlValue[]): Promise<T[]>;
};

export type SqlDriver = SqlExecutor & { close(): Promise<void> };

export type Database = SqlDriver & {
  // Inside `task` use only `tx`: a call on the database itself would wait for the transaction.
  transaction<T>(task: (tx: SqlExecutor) => Promise<T>): Promise<T>;
};

export function createDatabase(driver: SqlDriver): Database {
  // One connection, one operation at a time: nothing can slip into an open transaction.
  let tail: Promise<unknown> = Promise.resolve();
  const enqueue = <T>(operation: () => Promise<T>): Promise<T> => {
    const result = tail.then(operation);
    tail = result.catch(() => undefined);
    return result;
  };

  return {
    exec: (sql) => enqueue(() => driver.exec(sql)),
    run: (sql, params) => enqueue(() => driver.run(sql, params)),
    all: <T>(sql: string, params?: readonly SqlValue[]) => enqueue(() => driver.all<T>(sql, params)),
    close: () => enqueue(() => driver.close()),
    transaction: (task) =>
      enqueue(async () => {
        await driver.exec('BEGIN');
        try {
          const result = await task(driver);
          await driver.exec('COMMIT');
          return result;
        } catch (error) {
          // SQLite may have rolled back already; the original error is the one that matters.
          await driver.exec('ROLLBACK').catch(() => undefined);
          throw error;
        }
      }),
  };
}
