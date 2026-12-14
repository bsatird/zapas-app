/// <reference types="node" />
// A temporary 5000-word base for the measurements of stage 11b and the batches of 10b
// (docs/09-performance.md). The 1000 real words of assets/db/words.db are copied as they are;
// 4000 more are made from them, deterministically, so every run measures the same data.
// Files go to a temporary folder and are deleted after the run: nothing of this is committed.
import { join } from 'node:path';

import { createContentRepo } from '../../src/db/contentRepo';
import type { Database } from '../../src/db/database';
import { migrate } from '../../src/db/migrations';
import { createProgressRepo } from '../../src/db/progressRepo';
import { createStatsRepo } from '../../src/db/statsRepo';
import { seedContent } from '../../src/db/testing/fixtures';
import { openNodeDatabase } from '../../src/db/testing/nodeDriver';
import { LEVELS, type Level, type Word, type WordProgress } from '../../src/db/types';
import { addDays } from '../../src/srs/days';
import { createRng, randomInt, type Rng } from '../../src/srs/random';

export const BENCH_SIZE = 5000;
export const BENCH_TODAY = '2026-12-14';
const FIRST_ID = 1_000_000;
const SUFFIXES = ['ness', 'ful', 'ly', 'er', 'ism', 'ity', 'ous', 'ive', 'al', 'ment', 'ish', 'ence'];
const PREFIXES = ['', 're', 'un', 'over', 'pre', 'dis', 'mis', 'out'];
const UK_ENDINGS = ['ність', 'ний', 'ання', 'ник', 'ство', 'увати', 'ий', 'ок'];
// The shape a 5000-word base is expected to have: more upper levels than the first 1000.
const EXTRA_LEVELS: readonly Level[] = ['A2', 'B1', 'B1', 'B2', 'B2', 'B2', 'C1', 'C1', 'C1', 'A1'];

const repo = join(__dirname, '../..');
export const REAL_DB = join(repo, 'assets/db/words.db');

/** 5000 words: the real ones first, then their variants. About one in ten shares a translation. */
export function benchWords(real: readonly Word[], size = BENCH_SIZE, rng: Rng = createRng(11)): Word[] {
  const lastRank = Math.max(...real.map((w) => w.freqRank));
  const extra: Word[] = [];
  for (let i = 0; real.length + i < size; i += 1) {
    const base = real[i % real.length];
    const round = Math.floor(i / real.length);
    const spelling = `${PREFIXES[(i * 7 + round) % PREFIXES.length]}${base.word}${SUFFIXES[(i + round * 5) % SUFFIXES.length]}`;
    const shared = randomInt(rng, 10) === 0;
    extra.push({
      ...base,
      id: FIRST_ID + i,
      word: spelling,
      ipa: `${base.ipa}ə${i}`,
      level: EXTRA_LEVELS[i % EXTRA_LEVELS.length],
      translation: shared
        ? real[randomInt(rng, real.length)].translation
        : `${base.translation}${UK_ENDINGS[(i + round) % UK_ENDINGS.length]}${round || ''}`,
      freqRank: lastRank + i + 1,
    });
  }
  return [...real, ...extra];
}

/** Progress the way a long-time user has it: 600 learning (some due), 1500 known. */
export function benchProgress(words: readonly Word[], rng: Rng = createRng(17)): WordProgress[] {
  const rows: WordProgress[] = [];
  const order = [...words].sort(() => rng() - 0.5);
  order.slice(0, 2100).forEach((word, i) => {
    const learning = i < 600;
    const day = addDays(BENCH_TODAY, -randomInt(rng, 300));
    const stamp = `${day}T10:${String(i % 60).padStart(2, '0')}:00.000Z`;
    rows.push({
      wordId: word.id,
      status: learning ? 'learning' : 'known',
      dueDate: learning ? addDays(BENCH_TODAY, randomInt(rng, 6) - 3) : null,
      scheduler: 'simple5',
      schedulerState: learning
        ? { stage: 1 + randomInt(rng, 5), reviewStep: randomInt(rng, 6), lapses: 0 }
        : { stage: 5, reviewStep: 5, lapses: 0 },
      correctCount: randomInt(rng, 20),
      wrongCount: randomInt(rng, 5),
      firstSeenDate: day,
      lastProgressedDate: day,
      addedAt: stamp,
      knownAt: learning ? null : stamp,
      knownVia: learning ? null : i % 3 ? 'learned' : 'marked',
      updatedAt: stamp,
    });
  });
  return rows;
}

export type BenchFiles = { content: string; user: string };

/** Writes words.db and user.db of the bench base into `dir`. */
export async function buildBenchFiles(dir: string): Promise<BenchFiles> {
  const realDb = openNodeDatabase(REAL_DB);
  const real = await createContentRepo(realDb).list();
  await realDb.close();
  const words = benchWords(real);

  const files = { content: join(dir, 'words-5000.db'), user: join(dir, 'user-5000.db') };
  const content = openNodeDatabase(files.content);
  await content.transaction(async (tx) => seedContent(asDatabase(tx), words, '0.0.0-bench'));
  await content.close();

  const user = openNodeDatabase(files.user);
  await migrate(user, `${BENCH_TODAY}T09:00:00.000Z`);
  await user.transaction(async (tx) => {
    const progress = createProgressRepo(tx);
    for (const row of benchProgress(words)) await progress.save(row);
    const stats = createStatsRepo(tx);
    for (let d = 0; d < 365; d += 1) {
      if (d % 4 === 3) continue;
      await stats.addToDay(addDays(BENCH_TODAY, -d), { wordsProgressed: 12, newWordsStarted: 0, sessionsCompleted: 1 });
    }
    for (let t = 0; t < 50; t += 1) {
      await stats.addTestAttempt({
        levelFilter: t % 2 ? 'all' : LEVELS[t % LEVELS.length],
        score: 10 + (t % 11),
        total: 20,
        takenAt: `${addDays(BENCH_TODAY, -t * 5)}T12:00:00.000Z`,
      });
    }
  });
  await user.close();
  return files;
}

// seedContent takes a Database; inside a transaction only the executor may be used.
const asDatabase = (tx: Pick<Database, 'exec' | 'run' | 'all'>): Database =>
  ({ ...tx, close: async () => undefined, transaction: (task) => task(tx) }) as Database;
