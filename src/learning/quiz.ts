// The "Test" tab: which words are asked and what the history says (docs/03-learning.md,
// "Тест"). The code calls it a quiz, because Jest takes a file named test.ts for a test.
// Pure functions; the questions themselves are the stage 4 "choose the translation" exercise.
import type { LevelFilter, TestAttempt, Word } from '../db/types';
import { shuffle, type Rng } from '../srs/random';
import { normalizeAnswer } from './answers';

export const QUIZ_SIZE = 20;
export const CHART_SIZE = 20;

/** Random words of the level with any status; one spelling is asked once. */
export function pickQuizWords(words: readonly Word[], level: LevelFilter, rng: Rng, size = QUIZ_SIZE): Word[] {
  const pool = words.filter((w) => level === 'all' || w.level === level).sort((a, b) => a.id - b.id);
  const spellings = new Set<string>();
  const picked: Word[] = [];
  for (const word of shuffle(rng, pool)) {
    if (picked.length === size) break;
    const spelling = normalizeAnswer(word.word);
    if (spellings.has(spelling)) continue;
    spellings.add(spelling);
    picked.push(word);
  }
  return picked;
}

// Shares, not points: a level with fewer than 20 words gives a shorter test.
const share = (a: TestAttempt) => (a.total > 0 ? a.score / a.total : 0);

const bestOf = (attempts: readonly TestAttempt[]) =>
  attempts.reduce<TestAttempt | null>((best, a) => (!best || share(a) > share(best) ? a : best), null);

export type QuizStats = {
  best: TestAttempt | null;
  last: TestAttempt | null;
  count: number;
  series: TestAttempt[]; // oldest first
};

/** `attempts` come newest first. Every filter, "all" included, has its own history. */
export function quizStats(attempts: readonly TestAttempt[], level: LevelFilter): QuizStats {
  const own = attempts.filter((a) => a.levelFilter === level);
  return {
    best: bestOf(own),
    last: own[0] ?? null,
    count: own.length,
    series: own.slice(0, CHART_SIZE).reverse(),
  };
}

export type Outcome = { kind: 'first' | 'new' | 'equal' | 'below'; record: TestAttempt | null };

/** `earlier`: the history before this attempt. `record` is what it was compared with. */
export function compareWithRecord(
  earlier: readonly TestAttempt[],
  attempt: Pick<TestAttempt, 'levelFilter' | 'score' | 'total'>,
): Outcome {
  const record = bestOf(earlier.filter((a) => a.levelFilter === attempt.levelFilter));
  if (!record) return { kind: 'first', record };
  const difference = attempt.score / attempt.total - share(record);
  return { kind: difference > 0 ? 'new' : difference < 0 ? 'below' : 'equal', record };
}
