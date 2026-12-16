// The five exercise types (docs/03-learning.md, "Цикл слова").
import type { Word } from '../db/types';
import { shuffle, type Rng } from '../srs/random';
import type { ExerciseType } from '../srs/types';
import { checkAssembly, checkSpelling, makeTiles, type Tile, type Verdict } from './answers';
import { pickDistractors, type DistractorMode } from './distractors';
import { hasTwin } from './homographs';
import { synonymsOf } from './synonyms';

export type Option = { wordId: number; text: string };

export type Exercise =
  // twin: another word is spelt the same (record: verb and noun), so the prompt names the part of speech.
  | { type: 'chooseTranslation'; word: Word; prompt: string; options: Option[]; twin: boolean }
  | { type: 'chooseWord'; word: Word; prompt: string; options: Option[] }
  | { type: 'listen'; word: Word; options: Option[] }
  | { type: 'assemble'; word: Word; prompt: string; tiles: Tile[] }
  | { type: 'spell'; word: Word; prompt: string; synonyms: string[] };

export type Answer =
  | { kind: 'choice'; wordId: number }
  | { kind: 'tiles'; tileIds: number[] }
  | { kind: 'text'; text: string };

function options(word: Word, pool: readonly Word[], mode: DistractorMode, rng: Rng): Option[] {
  const text = (w: Word) => (mode === 'word' ? w.word : w.translation);
  const all = [word, ...pickDistractors(word, pool, mode, rng)];
  return shuffle(rng, all).map((w) => ({ wordId: w.id, text: text(w) }));
}

export function buildExercise(type: ExerciseType, word: Word, pool: readonly Word[], rng: Rng): Exercise {
  switch (type) {
    case 'chooseTranslation':
      return {
        type,
        word,
        prompt: word.word,
        options: options(word, pool, 'translation', rng),
        twin: hasTwin(word, pool),
      };
    case 'chooseWord':
      return { type, word, prompt: word.translation, options: options(word, pool, 'word', rng) };
    case 'listen':
      return { type, word, options: options(word, pool, 'audio', rng) };
    // No synonyms here: the tiles hold only this word's letters.
    case 'assemble':
      return { type, word, prompt: word.translation, tiles: makeTiles(word.word, rng) };
    case 'spell':
      return { type, word, prompt: word.translation, synonyms: synonymsOf(word, pool) };
  }
}

export function evaluate(exercise: Exercise, answer: Answer, attempt: 1 | 2): Verdict {
  const mismatch = () => new Error(`A ${answer.kind} answer to a ${exercise.type} exercise`);
  switch (exercise.type) {
    case 'chooseTranslation':
    case 'chooseWord':
    case 'listen':
      if (answer.kind !== 'choice') throw mismatch();
      return answer.wordId === exercise.word.id ? 'correct' : 'wrong';
    case 'assemble':
      if (answer.kind !== 'tiles') throw mismatch();
      return checkAssembly(exercise.tiles, answer.tileIds, exercise.word.word) ? 'correct' : 'wrong';
    case 'spell':
      if (answer.kind !== 'text') throw mismatch();
      return checkSpelling(answer.text, exercise.word.word, attempt, exercise.synonyms);
  }
}
