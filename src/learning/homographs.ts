// Homographs said differently by part of speech: record (verb) and record (noun) are two words
// of the base with one spelling (decision 104). Pure.
import type { Word } from '../db/types';
import { normalizeAnswer } from './answers';

// The pool is the same frozen list for a whole session or screen: counted once.
const cache = new WeakMap<readonly Word[], ReadonlySet<string>>();

/** Spellings that more than one word of the pool has. */
export function sharedSpellings(pool: readonly Word[]): ReadonlySet<string> {
  let shared = cache.get(pool);
  if (!shared) {
    const seen = new Set<string>();
    const twice = new Set<string>();
    for (const word of pool) {
      const spelling = normalizeAnswer(word.word);
      if (seen.has(spelling)) twice.add(spelling);
      seen.add(spelling);
    }
    shared = twice;
    cache.set(pool, shared);
  }
  return shared;
}

/** Another word of the pool is spelt the same: the word alone does not say which one is meant,
 * and the system voice has one pronunciation for both. */
export function hasTwin(word: Word, pool: readonly Word[]): boolean {
  return sharedSpellings(pool).has(normalizeAnswer(word.word));
}

/** Speech (the "Слухай" exercise, the speaker button on a word card) is off for a word with a twin:
 * the IPA shows the pronunciation instead. */
export function canSpeakWord(word: Word, pool: readonly Word[]): boolean {
  return !hasTwin(word, pool);
}
