import { buildExercise } from './exercises';
import { hasTwin, sharedSpellings } from './homographs';
import { createRng } from '../srs/random';
import { testWord, testWords } from './testing/words';

describe('homographs', () => {
  const words = [...testWords(5), testWord(6, { word: 'Record', pos: 'verb' }), testWord(7, { word: 'record' })];

  it('finds spellings that more than one word has, whatever the case', () => {
    expect([...sharedSpellings(words)]).toEqual(['record']);
    expect(words.map((w) => hasTwin(w, words))).toEqual([false, false, false, false, false, true, true]);
  });

  it('marks the translation prompt of such a word', () => {
    const rng = createRng(3);
    const twin = buildExercise('chooseTranslation', words[6], words, rng);
    const plain = buildExercise('chooseTranslation', words[0], words, rng);
    expect(twin.type === 'chooseTranslation' && twin.twin).toBe(true);
    expect(plain.type === 'chooseTranslation' && plain.twin).toBe(false);
  });

  it('never offers the twin as a wrong option', () => {
    for (let seed = 1; seed < 30; seed += 1) {
      const ex = buildExercise('chooseTranslation', words[6], words, createRng(seed));
      if (ex.type !== 'chooseTranslation') throw new Error();
      expect(ex.options.map((o) => o.wordId)).not.toContain(6);
    }
  });
});
