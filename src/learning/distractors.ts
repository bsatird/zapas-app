// Wrong options (docs/03-learning.md, "Дистрактори").
import { LEVELS, type Word } from '../db/types';
import { randomOrder, type Rng } from '../srs/random';
import { normalizeAnswer } from './answers';
import { meaningKey } from './synonyms';

// translation / audio: options show translations; word: options show English words.
export type DistractorMode = 'translation' | 'word' | 'audio';

// Without style marks and notes: «дитина (розм.)» and «дитина» are one meaning. Cached: the
// pool is the same word objects for a whole session, and every exercise scans all of it.
const cache = new WeakMap<Word, readonly string[]>();
export function meanings(word: Word): readonly string[] {
  let found = cache.get(word);
  if (!found) {
    found = [word.translation, ...(word.translationAlt ?? '').split(';')]
      .map(meaningKey)
      .filter((m) => m !== '');
    cache.set(word, found);
  }
  return found;
}

const MIN_CONTAINED = 3;
const MIN_PREFIX = 5;

export function sameRoot(a: string, b: string): boolean {
  return sameNormalizedRoot(normalizeAnswer(a), normalizeAnswer(b));
}

function sameNormalizedRoot(x: string, y: string): boolean {
  if (x === y) return true;
  const [short, long] = x.length <= y.length ? [x, y] : [y, x];
  if (short.length >= MIN_CONTAINED && long.includes(short)) return true;
  let prefix = 0;
  while (prefix < short.length && x[prefix] === y[prefix]) prefix += 1;
  return prefix >= MIN_PREFIX;
}

const LEVEL_INDEX = new Map(LEVELS.map((level, i) => [level, i]));
const levelGap = (a: Word, b: Word) => Math.abs(LEVEL_INDEX.get(a.level)! - LEVEL_INDEX.get(b.level)!);

// Slashes, stress marks and spacing do not change how a word sounds.
const sound = (ipa: string) => ipa.replace(/[/[\]ˈˌ.\s]/g, '');

// Every exercise compares its word with the whole pool (5000 words): each word's texts are
// normalized once, not once per exercise (docs/09-performance.md).
type Keys = { word: string; translation: string; sound: string };
const keys = new WeakMap<Word, Keys>();
function keysOf(word: Word): Keys {
  let found = keys.get(word);
  if (!found) {
    found = { word: normalizeAnswer(word.word), translation: normalizeAnswer(word.translation), sound: sound(word.ipa) };
    keys.set(word, found);
  }
  return found;
}

const optionText = (word: Word, mode: DistractorMode) =>
  mode === 'word' ? keysOf(word).word : keysOf(word).translation;

// Candidates of a pool by part of speech and level, in id order (so the result does not depend
// on how the pool is ordered). The pool is split by part of speech once; a kind of target then
// filters only its own part of speech. Pools are never changed after use (the word list is frozen).
type Tiers = readonly (readonly Word[])[];
type PoolIndex = { byPos: Map<string, readonly Word[]>; others: Map<string, readonly Word[]>; byKind: Map<string, Tiers> };
const tierCache = new WeakMap<readonly Word[], PoolIndex>();
function indexPool(pool: readonly Word[]): PoolIndex {
  const byPos = new Map<string, Word[]>();
  for (const word of [...pool].sort((a, b) => a.id - b.id)) {
    const bucket = byPos.get(word.pos);
    if (bucket) bucket.push(word);
    else byPos.set(word.pos, [word]);
  }
  return { byPos, others: new Map(), byKind: new Map() };
}
function tiersFor(pool: readonly Word[], target: Word): Tiers {
  let index = tierCache.get(pool);
  if (!index) {
    index = indexPool(pool);
    tierCache.set(pool, index);
  }
  const kind = `${target.pos}|${target.level}`;
  let tiers = index.byKind.get(kind);
  if (!tiers) {
    const samePos = index.byPos.get(target.pos) ?? [];
    let others = index.others.get(target.pos);
    if (!others) {
      // Other parts of speech, merged back into id order.
      others = [...index.byPos].flatMap(([pos, words]) => (pos === target.pos ? [] : words)).sort((a, b) => a.id - b.id);
      index.others.set(target.pos, others);
    }
    tiers = [samePos.filter((w) => levelGap(w, target) <= 1), samePos.filter((w) => levelGap(w, target) > 1), others];
    index.byKind.set(kind, tiers);
  }
  return tiers;
}

// Vulgar and offensive words come only as themselves, never as a stray wrong option (decision 105).
const COARSE = new Set(['vulgar', 'offensive']);

// Could this word also be a right answer, or look like one?
function excluded(target: Word, targetMeanings: Set<string>, candidate: Word, mode: DistractorMode): boolean {
  if (candidate.id === target.id) return true;
  if (COARSE.has(candidate.register)) return true;
  if (meanings(candidate).some((m) => targetMeanings.has(m))) return true;
  const own = keysOf(target);
  const other = keysOf(candidate);
  if (sameNormalizedRoot(own.word, other.word)) return true;
  return mode === 'audio' && own.sound !== '' && own.sound === other.sound;
}

export function pickDistractors(
  target: Word,
  pool: readonly Word[],
  mode: DistractorMode,
  rng: Rng,
  count = 3,
): Word[] {
  const targetMeanings = new Set(meanings(target));
  const texts = new Set([optionText(target, mode)]);
  const picked: Word[] = [];
  // Words come in random order within a tier and are checked only when drawn: an exercise
  // looks at a handful of words, not the whole pool.
  for (const tier of tiersFor(pool, target)) {
    for (const word of randomOrder(rng, tier)) {
      if (picked.length === count) return picked;
      if (excluded(target, targetMeanings, word, mode)) continue;
      const text = optionText(word, mode);
      if (texts.has(text)) continue;
      texts.add(text);
      picked.push(word);
    }
  }
  return picked;
}
