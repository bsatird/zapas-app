// Words with the same main translation (big and large: «великий»), docs/03-learning.md.
import type { Word } from '../db/types';
import { normalizeAnswer } from './answers';

const NOTE_AT_END = /\s*\([^()]*\)$/;

// A translation without the notes in brackets at its end: «дитина (розм.)» → «дитина».
export function meaningKey(text: string): string {
  let key = normalizeAnswer(text);
  for (let shorter = key.replace(NOTE_AT_END, ''); shorter !== key && shorter !== ''; ) {
    key = shorter;
    shorter = key.replace(NOTE_AT_END, '');
  }
  return key;
}

// The pool is the same word objects for a whole session: each translation is normalized once.
const normalized = new WeakMap<Word, string>();
function translationOf(word: Word): string {
  let text = normalized.get(word);
  if (text === undefined) {
    text = normalizeAnswer(word.translation);
    normalized.set(word, text);
  }
  return text;
}

// English words of the pool that the translation prompt of `word` could also mean: the same
// main translation, notes included («ключ (від замка)» and «ключ (джерело)» read differently).
// An extra meaning does not count: it is not what the prompt shows.
export function synonymsOf(word: Word, pool: readonly Word[]): string[] {
  const text = translationOf(word);
  if (text === '') return [];
  const own = normalizeAnswer(word.word);
  const same = pool.filter((other) => other.id !== word.id && translationOf(other) === text);
  const found = new Set<string>();
  for (const other of same.sort((a, b) => a.id - b.id)) {
    const spelling = normalizeAnswer(other.word);
    if (spelling !== own) found.add(spelling);
  }
  return [...found];
}
