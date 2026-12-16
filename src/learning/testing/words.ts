// Test words whose spellings share no root: syllables start with distinct letters,
// so two words share at most a 4-letter prefix and never contain one another.
import type { Level, PartOfSpeech, Word } from '../../db/types';

const SYLLABLES = ['ka', 'lo', 'mi', 'ne', 'pu', 'ri', 'so', 'tu', 've', 'zo'];

export function spelling(id: number): string {
  return String(id).padStart(3, '0').split('').map((d) => SYLLABLES[Number(d)]).join('');
}

export function testWord(id: number, patch: Partial<Word> = {}): Word {
  const word = spelling(id);
  return {
    id,
    word,
    ipa: `/${word}/`,
    pos: 'noun' as PartOfSpeech,
    level: 'A1' as Level,
    translation: `переклад${id}`,
    translationAlt: null,
    register: 'none',
    altRegister: 'none',
    exampleEn: `A ${word}.`,
    exampleUk: 'Приклад.',
    freqRank: id,
    ...patch,
  };
}

export function testWords(count: number, patch: Partial<Word> = {}): Word[] {
  return Array.from({ length: count }, (_, i) => testWord(i + 1, patch));
}
