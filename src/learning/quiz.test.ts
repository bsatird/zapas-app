// The "Test" tab rules (docs/03-learning.md, "Тест").
import type { TestAttempt } from '../db/types';
import { createRng } from '../srs/random';
import { compareWithRecord, pickQuizWords, QUIZ_SIZE, quizStats } from './quiz';
import { testWord, testWords } from './testing/words';

const attempt = (id: number, score: number, patch: Partial<TestAttempt> = {}): TestAttempt => ({
  id,
  levelFilter: 'all',
  score,
  total: 20,
  takenAt: `2026-12-${String(id).padStart(2, '0')}T10:00:00.000Z`,
  ...patch,
});

describe('pickQuizWords', () => {
  const words = [...testWords(30), ...testWords(25, { level: 'B1' }).map((w) => ({ ...testWord(w.id + 100), level: 'B1' as const }))];

  it('takes 20 different words from the whole level', () => {
    const picked = pickQuizWords(words, 'B1', createRng(1));
    expect(picked).toHaveLength(QUIZ_SIZE);
    expect(new Set(picked.map((w) => w.id)).size).toBe(20);
    expect(picked.every((w) => w.level === 'B1')).toBe(true);
  });

  it('draws "all" from every level', () => {
    const levels = new Set(pickQuizWords(words, 'all', createRng(1)).map((w) => w.level));
    expect(levels).toEqual(new Set(['A1', 'B1']));
  });

  it('is repeatable with the same seed and differs with another', () => {
    const ids = (seed: number) => pickQuizWords(words, 'all', createRng(seed)).map((w) => w.id);
    expect(ids(5)).toEqual(ids(5));
    expect(ids(5)).not.toEqual(ids(6));
  });

  it('never asks the same spelling twice', () => {
    const twice = [testWord(1), testWord(2, { word: testWord(1).word, pos: 'verb' }), testWord(3)];
    expect(pickQuizWords(twice, 'all', createRng(1))).toHaveLength(2);
  });

  it('takes every word of a level with fewer than 20, and none of an empty one', () => {
    expect(pickQuizWords(testWords(7), 'A1', createRng(1))).toHaveLength(7);
    expect(pickQuizWords(testWords(7), 'C1', createRng(1))).toEqual([]);
  });
});

describe('quizStats', () => {
  it('is empty without attempts', () => {
    expect(quizStats([], 'all')).toEqual({ best: null, last: null, count: 0, series: [] });
  });

  it('counts only the chosen level: "all" is its own list, not a sum', () => {
    const attempts = [attempt(3, 9, { levelFilter: 'A1' }), attempt(2, 15), attempt(1, 11)];
    const all = quizStats(attempts, 'all');
    expect(all.count).toBe(2);
    expect(all.best).toMatchObject({ id: 2 });
    expect(all.last).toMatchObject({ id: 2 });
    expect(all.series.map((a) => a.id)).toEqual([1, 2]); // oldest first, for the chart
    expect(quizStats(attempts, 'A1').count).toBe(1);
  });

  it('compares shares when tests had different lengths', () => {
    const attempts = [attempt(2, 15), attempt(1, 6, { total: 7 })];
    expect(quizStats(attempts, 'all').best).toMatchObject({ id: 1 }); // 86 % beats 75 %
  });

  it('charts at most the last 20 attempts', () => {
    const attempts = Array.from({ length: 25 }, (_, i) => attempt(25 - i, 10));
    const { series, count } = quizStats(attempts, 'all');
    expect(count).toBe(25);
    expect(series).toHaveLength(20);
    expect(series[0].id).toBe(6);
    expect(series[19].id).toBe(25);
  });
});

describe('compareWithRecord', () => {
  const earlier = [attempt(2, 12), attempt(1, 15), attempt(3, 20, { levelFilter: 'C1' })];

  it.each([
    [16, 'new'],
    [15, 'equal'],
    [14, 'below'],
  ])('%i against a record of 15 is %s', (score, kind) => {
    expect(compareWithRecord(earlier, attempt(4, score))).toMatchObject({ kind, record: { id: 1 } });
  });

  it('says it is the first result of the level', () => {
    expect(compareWithRecord(earlier, attempt(4, 3, { levelFilter: 'B2' }))).toEqual({ kind: 'first', record: null });
  });
});
