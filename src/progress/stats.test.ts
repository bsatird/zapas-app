import { progress, word } from '../db/testing/fixtures';
import { percentKnown, progressStats } from './stats';

const words = [
  word(1, 'A1', 'noun'),
  word(2, 'A1', 'verb'),
  word(3, 'A1', 'noun'),
  word(4, 'B2', 'verb'),
  word(5, 'B2', 'noun'),
  word(6, 'C1', 'adverb'),
];

const rows = [
  progress(1, { status: 'known' }),
  progress(2, { status: 'learning' }),
  progress(4, { status: 'known' }),
  progress(99, { status: 'known' }), // left words.db: not counted anywhere
];

describe('progressStats', () => {
  const stats = progressStats(words, rows);

  it('counts the whole base by status', () => {
    expect(stats.overall).toEqual({ known: 2, learning: 1, new: 3, total: 6 });
  });

  it('lists levels A1 to C1 and leaves out the ones without words', () => {
    expect(stats.levels).toEqual([
      { level: 'A1', known: 1, learning: 1, new: 1, total: 3 },
      { level: 'B2', known: 1, learning: 0, new: 1, total: 2 },
      { level: 'C1', known: 0, learning: 0, new: 1, total: 1 },
    ]);
  });

  it('lists the parts of speech that exist, biggest first', () => {
    expect(stats.parts).toEqual([
      { pos: 'noun', known: 1, learning: 0, new: 2, total: 3 },
      { pos: 'verb', known: 1, learning: 1, new: 0, total: 2 },
      { pos: 'adverb', known: 0, learning: 0, new: 1, total: 1 },
    ]);
  });

  it('is empty for an empty base', () => {
    expect(progressStats([], rows)).toEqual({
      overall: { known: 0, learning: 0, new: 0, total: 0 },
      levels: [],
      parts: [],
    });
  });
});

describe('percentKnown', () => {
  it('rounds down, so 100 means every word', () => {
    expect(percentKnown({ known: 8, total: 382 })).toBe(2);
    expect(percentKnown({ known: 199, total: 200 })).toBe(99);
    expect(percentKnown({ known: 200, total: 200 })).toBe(100);
    expect(percentKnown({ known: 0, total: 200 })).toBe(0);
    expect(percentKnown({ known: 0, total: 0 })).toBe(0);
  });

  it('says when some words are known but less than one percent', () => {
    expect(percentKnown({ known: 1, total: 973 })).toBe('under1');
  });
});
