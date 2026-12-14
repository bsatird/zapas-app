// The facts achievements are made of, read from the repositories. Words count only if learned in
// the app (`knownVia: 'learned'`) and still in words.db.
import { emptyLevelCounts } from '../db/contentRepo';
import type { ContentRepo, ProgressRepo, StatsRepo } from '../db/types';
import { longestRun, type Facts } from './evaluate';

export const TEST_MIN_QUESTIONS = 10;

export type FactsDeps = { content: ContentRepo; progress: ProgressRepo; stats: StatsRepo };

export async function collectFacts({ content, progress, stats }: FactsDeps): Promise<Facts> {
  const [words, known, days, attempts] = await Promise.all([
    content.list(),
    progress.listByStatus('known'),
    stats.listDays('0000-01-01', '9999-12-31'),
    stats.listTestAttempts(),
  ]);
  const levelOf = new Map(words.map((w) => [w.id, w.level]));
  const levelSizes = emptyLevelCounts();
  for (const word of words) levelSizes[word.level] += 1;
  const learnedByLevel = emptyLevelCounts();
  let learned = 0;
  for (const row of known) {
    const level = levelOf.get(row.wordId);
    if (row.knownVia !== 'learned' || !level) continue;
    learned += 1;
    learnedByLevel[level] += 1;
  }
  const long = attempts.filter((a) => a.total >= TEST_MIN_QUESTIONS);
  return {
    learned,
    learnedByLevel,
    levelSizes,
    bestStreak: longestRun(days.filter((d) => d.sessionsCompleted > 0).map((d) => d.date)),
    sessions: days.reduce((sum, d) => sum + d.sessionsCompleted, 0),
    perfectSessions: days.reduce((sum, d) => sum + d.perfectSessions, 0),
    tests: attempts.length,
    tests90: long.filter((a) => a.score * 10 >= a.total * 9).length,
    tests100: long.filter((a) => a.score === a.total).length,
  };
}
