import { openNodeDatabase } from './testing/nodeDriver';

async function setup() {
  const db = openNodeDatabase();
  await db.exec('CREATE TABLE t (x INTEGER)');
  const values = async () => (await db.all<{ x: number }>('SELECT x FROM t')).map((r) => r.x);
  return { db, values };
}

test('commits a successful transaction and returns its result', async () => {
  const { db, values } = await setup();
  const result = await db.transaction(async (tx) => {
    await tx.run('INSERT INTO t VALUES (?)', [1]);
    return 'done';
  });
  expect(result).toBe('done');
  expect(await values()).toEqual([1]);
});

test('rolls back everything when the task throws', async () => {
  const { db, values } = await setup();
  await expect(
    db.transaction(async (tx) => {
      await tx.run('INSERT INTO t VALUES (?)', [1]);
      throw new Error('boom');
    }),
  ).rejects.toThrow('boom');
  expect(await values()).toEqual([]);
});

test('a write made while a transaction runs is not part of it', async () => {
  const { db, values } = await setup();
  const failing = db.transaction(async (tx) => {
    await tx.run('INSERT INTO t VALUES (?)', [1]);
    await new Promise((resolve) => setTimeout(resolve, 10));
    throw new Error('boom');
  });
  const outside = db.run('INSERT INTO t VALUES (?)', [2]);
  await expect(failing).rejects.toThrow('boom');
  await outside;
  expect(await values()).toEqual([2]);
});
