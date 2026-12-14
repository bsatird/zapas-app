import { meaningKey, synonymsOf } from './synonyms';
import { testWord } from './testing/words';

describe('meaningKey', () => {
  it('drops trailing notes in brackets, case and extra spaces', () => {
    expect(meaningKey('дитина (розм.)')).toBe('дитина');
    expect(meaningKey(' Запис  (вимова інша) ')).toBe('запис');
    expect(meaningKey('клятий (груб., брит.)')).toBe('клятий');
    expect(meaningKey('великий')).toBe('великий');
  });

  it('keeps brackets that are not at the end', () => {
    expect(meaningKey('(не) знати')).toBe('(не) знати');
  });
});

describe('synonymsOf', () => {
  const big = testWord(1, { word: 'big', translation: 'великий' });
  const large = testWord(2, { word: 'large', translation: 'великий' });
  const child = testWord(3, { word: 'child', translation: 'дитина' });
  // The style mark is a separate field since stage 11a: the translation is the same text.
  const kid = testWord(4, { word: 'kid', translation: 'дитина', register: 'colloq' });
  const fast = testWord(5, { word: 'fast', translation: 'швидкий' });
  const quick = testWord(6, { word: 'quick', translation: 'швидкий' });
  const swift = testWord(7, { word: 'swift', translation: 'Швидкий' });
  const huge = testWord(8, { word: 'huge', translation: 'величезний', translationAlt: 'великий' });
  const key = testWord(9, { word: 'key', translation: 'ключ (від замка)' });
  const spring = testWord(10, { word: 'spring', translation: 'ключ (джерело)' });
  const blank = testWord(11, { word: 'blank', translation: ' ' });
  const empty = testWord(12, { word: 'empty', translation: '' });
  const pool = [big, large, child, kid, fast, quick, swift, huge, key, spring, blank, empty];

  it('finds the other words with the same main translation', () => {
    expect(synonymsOf(big, pool)).toEqual(['large']);
    expect(synonymsOf(large, pool)).toEqual(['big']);
  });

  it('a word with a style badge is still a synonym', () => {
    expect(synonymsOf(child, pool)).toEqual(['kid']);
    expect(synonymsOf(kid, pool)).toEqual(['child']);
  });

  it('returns every member of a larger group, never the word itself', () => {
    expect(synonymsOf(fast, pool)).toEqual(['quick', 'swift']);
  });

  it('a note in brackets tells two meanings apart: the prompts differ, nothing to confuse', () => {
    expect(synonymsOf(key, pool)).toEqual([]);
    expect(synonymsOf(spring, pool)).toEqual([]);
  });

  it('an empty translation has no synonyms', () => {
    expect(synonymsOf(blank, pool)).toEqual([]);
  });

  it('a match in the extra translations only is not a synonym', () => {
    expect(synonymsOf(huge, pool)).toEqual([]);
    expect(synonymsOf(big, pool)).not.toContain('huge');
  });

  it('a word missing from the pool still gets its synonyms', () => {
    expect(synonymsOf(big, [large])).toEqual(['large']);
  });
});
