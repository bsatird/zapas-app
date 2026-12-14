import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { ContentFiles } from './installContent';
import { openData, shareWordList } from './openData';
import { progress, seedContent, word } from './testing/fixtures';
import { openNodeDatabase } from './testing/nodeDriver';
import type { Word } from './types';

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'zapas-'));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

function contentFiles(words: Word[], version: string): ContentFiles {
  return {
    async import() {},
    async open() {
      const db = openNodeDatabase();
      await seedContent(db, words, version);
      return db;
    },
  };
}

const launch = (words: Word[], version: string) =>
  openData({
    content: contentFiles(words, version),
    expectedVersion: version,
    openUserDb: async () => openNodeDatabase(join(dir, 'user.db')),
    now: '2026-12-13T10:00:00.000Z',
  });

test('progress survives a restart and an update of the word database', async () => {
  const first = await launch([word(1), word(2)], 'v1');
  await first.progress.save(progress(2, { correctCount: 4 }));
  await first.close();

  // New release: a word is added before the learned one and word 1 is gone.
  const second = await launch([word(3), word(2)], 'v2');
  expect(await second.vocabulary.list({ status: 'learning' })).toEqual([
    { word: word(2), status: 'learning', progress: progress(2, { correctCount: 4 }) },
  ]);
  expect(await second.vocabulary.counts()).toEqual({ new: 1, learning: 1, known: 0 });
  expect(second.schemaVersion).toBe(2);
  await second.close();
});

test('every screen gets one shared list of words, read once (docs/09-performance.md)', async () => {
  const data = await launch([word(1), word(2)], 'v1');
  const first = await data.content.list();
  const second = await data.content.list();
  expect(second).toBe(first);
  expect(Object.isFrozen(first)).toBe(true); // no screen can reorder it for the others
  expect(await data.content.list({ level: word(1).level })).not.toBe(first);
  await data.close();
});

test('a failed read of the shared word list is tried again, not kept', async () => {
  let reads = 0;
  const repo = {
    async list() {
      reads += 1;
      if (reads === 1) throw new Error('busy');
      return [word(1)];
    },
  } as unknown as Parameters<typeof shareWordList>[0];
  const shared = shareWordList(repo);
  await expect(shared.list()).rejects.toThrow('busy');
  expect(await shared.list()).toEqual([word(1)]);
  expect(reads).toBe(2);
});
