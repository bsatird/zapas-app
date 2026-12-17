// What the words screen shows: filtering, search, order and counters. Pure.
import type { Level, PartOfSpeech, Word, WordProgress, WordStatus } from '../db/types';

export type Filters = { query: string; levels: readonly Level[]; pos: readonly PartOfSpeech[] };

// Search keys are prepared once: 5000 words are matched on every keystroke.
export type IndexedWord = { word: Word; en: string; uk: readonly string[] };

export type Rows = ReadonlyMap<number, WordProgress>;

const normalize = (text: string) =>
  text
    .toLowerCase()
    .replace(/[’ʼ‘`´]/g, "'")
    .trim();

/** Keeps the order of `words` (most frequent first). */
export function indexWords(words: readonly Word[]): IndexedWord[] {
  return words.map((word) => ({
    word,
    en: normalize(word.word),
    uk: [word.translation, word.translationAlt]
      .filter((text): text is string => !!text)
      .map(normalize),
  }));
}

export const statusOf = (rows: Rows, wordId: number): WordStatus => rows.get(wordId)?.status ?? 'new';

/**
 * Words of one tab. The dictionary keeps the frequency order, the other tabs are newest first.
 * With `limit` only the first ones: the dictionary stops reading as soon as they are known.
 */
export function selectWords(
  index: readonly IndexedWord[],
  rows: Rows,
  tab: WordStatus,
  { query, levels, pos }: Filters,
  limit = Infinity,
): Word[] {
  const needle = normalize(query);
  const first: Word[] = []; // words starting with the query
  const rest: Word[] = [];
  for (const { word, en, uk } of index) {
    // Words starting with the query come first, so the next ones cannot change the start.
    if (tab === 'new' && (first.length >= limit || (!needle && rest.length >= limit))) break;
    if (statusOf(rows, word.id) !== tab) continue;
    if (levels.length > 0 && !levels.includes(word.level)) continue;
    if (pos.length > 0 && !pos.includes(word.pos)) continue;
    if (!needle) rest.push(word);
    else if (en.startsWith(needle) || uk.some((t) => t.startsWith(needle))) first.push(word);
    else if (en.includes(needle) || uk.some((t) => t.includes(needle))) rest.push(word);
  }
  if (tab !== 'new') {
    const stamp = (word: Word) => {
      const row = rows.get(word.id)!;
      return (tab === 'known' ? row.knownAt : row.addedAt) ?? '';
    };
    const newest = (a: Word, b: Word) => (stamp(a) < stamp(b) ? 1 : stamp(a) > stamp(b) ? -1 : 0);
    first.sort(newest);
    rest.sort(newest);
  }
  const all = first.concat(rest);
  return limit < all.length ? all.slice(0, limit) : all;
}

/** How many rows the copy of a segment shows while the switch is dragged: more than a screen holds. */
export const COPY_ROWS = 7;

export function countByStatus(index: readonly IndexedWord[], rows: Rows): Record<WordStatus, number> {
  const counts: Record<WordStatus, number> = { new: 0, learning: 0, known: 0 };
  for (const { word } of index) counts[statusOf(rows, word.id)] += 1;
  return counts;
}

export type ListView = {
  words: Word[]; // what the list shows
  total: number; // words of the tab without search and filters
  filtering: boolean; // the search or a filter is set: the list may be hiding words
};

export function listView(index: readonly IndexedWord[], rows: Rows, tab: WordStatus, filters: Filters): ListView {
  const filtering = normalize(filters.query) !== '' || filters.levels.length > 0 || filters.pos.length > 0;
  return {
    words: selectWords(index, rows, tab, filters),
    total: countByStatus(index, rows)[tab],
    filtering,
  };
}
