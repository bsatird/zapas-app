// How a known word got there, for data written before stage 11c (an old backup file). The same
// rule as migration 2 in SQL: in those days only simple5 existed, and only its last review makes
// a word known with reviewStep 5 and right answers behind it. One case is told wrong: a word
// waiting for that last review and then marked by hand counts as learned (it passed every stage
// and four of five reviews).
import type { KnownVia, WordProgress } from './types';

type Legacy = Pick<WordProgress, 'status' | 'scheduler' | 'schedulerState' | 'correctCount'>;

export function legacyKnownVia(row: Legacy): KnownVia | null {
  if (row.status !== 'known') return null;
  const state = row.schedulerState as { reviewStep?: unknown } | null;
  const finished = row.scheduler === 'simple5' && typeof state === 'object' && state !== null && state.reviewStep === 5;
  return finished && row.correctCount > 0 ? 'learned' : 'marked';
}
