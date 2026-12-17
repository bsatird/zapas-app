import type { StoredStatus, Word, WordProgress } from '../db/types';
import { testWord } from '../learning/testing/words';
import { countByStatus, indexWords, selectWords, type Filters } from './select';

const words: Word[] = [
  testWord(1, { word: 'book', translation: 'книга', translationAlt: 'бронювати', level: 'A1', pos: 'noun' }),
  testWord(2, { word: 'run', translation: 'бігти', level: 'A2', pos: 'verb' }),
  testWord(3, { word: 'notebook', translation: 'зошит', level: 'B1', pos: 'noun' }),
  testWord(4, { word: "o'clock", translation: 'година', level: 'A1', pos: 'adverb' }),
  testWord(5, { word: 'family', translation: 'сім’я', level: 'B1', pos: 'noun' }),
];
const index = indexWords(words);

const row = (wordId: number, status: StoredStatus, stamp = '2026-12-01T00:00:00.000Z'): WordProgress => ({
  wordId,
  status,
  dueDate: null,
  scheduler: 'simple5',
  schedulerState: {},
  correctCount: 0,
  wrongCount: 0,
  firstSeenDate: null,
  lastProgressedDate: null,
  addedAt: stamp,
  knownAt: status === 'known' ? stamp : null,
  knownVia: status === 'known' ? 'marked' : null,
  updatedAt: stamp,
});
const rowsOf = (...rows: WordProgress[]) => new Map(rows.map((r) => [r.wordId, r]));

const none: Filters = { query: '', levels: [], pos: [] };
const ids = (filters: Partial<Filters>, rows = rowsOf()) =>
  selectWords(index, rows, 'new', { ...none, ...filters }).map((w) => w.id);

describe('filters', () => {
  it('shows everything without filters, most frequent first', () => {
    expect(ids({})).toEqual([1, 2, 3, 4, 5]);
  });

  it('combines several levels', () => {
    expect(ids({ levels: ['A1', 'B1'] })).toEqual([1, 3, 4, 5]);
  });

  it('combines several parts of speech', () => {
    expect(ids({ pos: ['verb', 'adverb'] })).toEqual([2, 4]);
  });

  it('requires both the level and the part of speech to match', () => {
    expect(ids({ levels: ['A1'], pos: ['noun'] })).toEqual([1]);
  });

  it('applies the search together with the filters', () => {
    expect(ids({ query: 'book', levels: ['B1'] })).toEqual([3]);
  });
});

describe('search', () => {
  it('ignores case and surrounding spaces', () => {
    expect(ids({ query: '  RUN ' })).toEqual([2]);
  });

  it('finds by the translation and by its alternative', () => {
    expect(ids({ query: 'Книг' })).toEqual([1]);
    expect(ids({ query: 'бронюв' })).toEqual([1]);
  });

  it('treats every apostrophe as the same one', () => {
    expect(ids({ query: 'o’clock' })).toEqual([4]);
    expect(ids({ query: "сім'я" })).toEqual([5]);
    expect(ids({ query: 'сімʼя' })).toEqual([5]);
  });

  it('puts words starting with the query first', () => {
    const list = indexWords([words[2], words[0]].map((w, i) => ({ ...w, freqRank: i })));
    expect(selectWords(list, rowsOf(), 'new', { ...none, query: 'book' }).map((w) => w.word)).toEqual([
      'book',
      'notebook',
    ]);
  });

  it('returns nothing for a query nothing matches', () => {
    expect(ids({ query: 'zzz' })).toEqual([]);
  });
});

describe('tabs', () => {
  const rows = rowsOf(
    row(1, 'learning', '2026-12-01T00:00:00.000Z'),
    row(3, 'learning', '2026-12-05T00:00:00.000Z'),
    row(2, 'known', '2026-12-02T00:00:00.000Z'),
    row(4, 'known', '2026-12-07T00:00:00.000Z'),
    row(99, 'known'), // left words.db
  );
  const tab = (name: 'new' | 'learning' | 'known') => selectWords(index, rows, name, none).map((w) => w.id);

  it('keeps each word in the tab of its status', () => {
    expect(tab('new')).toEqual([5]);
  });

  it('orders learning and known words newest first', () => {
    expect(tab('learning')).toEqual([3, 1]);
    expect(tab('known')).toEqual([4, 2]);
  });

  it('counts only words present in words.db', () => {
    expect(countByStatus(index, rows)).toEqual({ new: 1, learning: 2, known: 2 });
  });
});

// The copy of a neighbouring segment (docs/16-stage-12.md, step 5) shows the start of its list.
describe('the first words of a tab', () => {
  const many = Array.from({ length: 60 }, (_, i) =>
    testWord(i + 1, {
      word: `${['book', 'run', 'note'][i % 3]}${i}`,
      translation: i % 4 === 0 ? `книга${i}` : `слово${i}`,
      level: (['A1', 'A2', 'B1'] as const)[i % 3],
    }),
  );
  const bigIndex = indexWords(many);
  const stamp = (i: number) => `2026-12-${String((i % 28) + 1).padStart(2, '0')}T00:00:00.000Z`;
  const bigRows = rowsOf(
    ...many.filter((_, i) => i % 5 === 1).map((w, i) => row(w.id, 'learning', stamp(i * 7))),
    ...many.filter((_, i) => i % 5 === 2).map((w, i) => row(w.id, 'known', stamp(i * 3))),
  );

  const cases: [string, Partial<Filters>][] = [
    ['no search', {}],
    ['a search', { query: 'book' }],
    ['a search that starts some words and is inside others', { query: 'ok' }],
    ['a Ukrainian search', { query: 'книга' }],
    ['a level', { levels: ['A2'] }],
    ['no match', { query: 'zzz' }],
  ];
  describe.each(['new', 'learning', 'known'] as const)('%s', (tab) => {
    test.each(cases)('%s: the same start as the whole list', (_, filters) => {
      const whole = selectWords(bigIndex, bigRows, tab, { ...none, ...filters });
      for (const limit of [0, 1, 7, 100]) {
        expect(selectWords(bigIndex, bigRows, tab, { ...none, ...filters }, limit)).toEqual(whole.slice(0, limit));
      }
    });
  });
});
