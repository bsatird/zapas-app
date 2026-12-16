import type { Word } from '../db/types';
import { createRng } from '../srs/random';
import { meanings, pickDistractors, sameRoot } from './distractors';
import { testWord, testWords } from './testing/words';

const ids = (words: Word[]) => words.map((w) => w.id);

describe('sameRoot', () => {
  it.each([
    ['teach', 'teacher'],
    ['happy', 'unhappy'],
    ['education', 'educate'],
    ['Run', 'run'],
  ])('%s ~ %s', (a, b) => {
    expect(sameRoot(a, b)).toBe(true);
  });

  it.each([
    ['go', 'good'], // containment needs 3+ letters
    ['house', 'horse'],
    ['table', 'cable'],
    ['happiness', 'happy'], // known limit of the heuristic: prefix of 4, no containment
  ])('%s ≁ %s', (a, b) => {
    expect(sameRoot(a, b)).toBe(false);
  });
});

describe('meanings', () => {
  it('splits and normalizes the main and extra translations', () => {
    expect(meanings(testWord(1, { translation: ' Дім ', translationAlt: 'оселя;  хата' }))).toEqual([
      'дім',
      'оселя',
      'хата',
    ]);
  });

  it('drops style marks and notes in brackets', () => {
    expect(
      meanings(testWord(1, { translation: 'дитина (розм.)', translationAlt: 'малюк; запис (вимова інша)' })),
    ).toEqual(['дитина', 'малюк', 'запис']);
  });
});

describe('pickDistractors', () => {
  const target = testWord(1, { level: 'B1', pos: 'verb' });

  it('picks 3 unique words of the same part of speech, level ±1', () => {
    const pool = [
      target,
      ...testWords(30).slice(1).map((w, i) => ({
        ...w,
        pos: i % 2 ? 'verb' : 'noun',
        level: (['A1', 'A2', 'B1', 'B2', 'C1'] as const)[i % 5],
      })) as Word[],
    ];
    const out = pickDistractors(target, pool, 'translation', createRng(1));
    expect(out).toHaveLength(3);
    expect(new Set(ids(out)).size).toBe(3);
    expect(ids(out)).not.toContain(target.id);
    for (const w of out) {
      expect(w.pos).toBe('verb');
      expect(['A2', 'B1', 'B2']).toContain(w.level);
    }
  });

  it('is deterministic for a seed and independent of pool order', () => {
    const pool = testWords(40);
    const a = pickDistractors(pool[0], pool, 'word', createRng(9));
    const b = pickDistractors(pool[0], [...pool].reverse(), 'word', createRng(9));
    expect(ids(a)).toEqual(ids(b));
    const others = [1, 2, 3, 4, 5].map((s) => ids(pickDistractors(pool[0], pool, 'word', createRng(s))));
    expect(new Set(others.map(String)).size).toBeGreaterThan(1);
  });

  it('gives the same options from a pool used before as from a fresh copy', () => {
    const pool = testWords(60);
    for (const target of pool.slice(0, 10)) pickDistractors(target, pool, 'translation', createRng(1));
    for (const target of pool.slice(0, 10)) {
      expect(ids(pickDistractors(target, pool, 'audio', createRng(6)))).toEqual(
        ids(pickDistractors(target, [...pool], 'audio', createRng(6))),
      );
    }
  });

  it('never offers a word that shares a translation either way (synonyms)', () => {
    const t = testWord(1, { translation: 'великий', translationAlt: 'значний' });
    const pool = [
      t,
      testWord(2, { translation: 'значний' }), // its main = target alt
      testWord(3, { translation: 'гігантський', translationAlt: 'Великий' }), // alt = target main
      testWord(4, { translation: 'значний', translationAlt: 'вагомий' }),
      ...testWords(9).slice(4),
    ];
    for (const mode of ['translation', 'word', 'audio'] as const) {
      for (let seed = 0; seed < 20; seed += 1) {
        const picked = ids(pickDistractors(t, pool, mode, createRng(seed)));
        expect(picked.filter((id) => id <= 4)).toEqual([]);
      }
    }
  });

  it('a style mark or a note in brackets does not hide a shared translation', () => {
    // Before stage 11a kid «дитина (розм.)» could be offered for child «дитина».
    const child = testWord(1, { word: 'child', translation: 'дитина' });
    const kid = testWord(2, { word: 'kid', translation: 'дитина (розм.)' });
    const record = testWord(3, { word: 'record', translation: 'рекорд', translationAlt: 'запис (вимова інша)' });
    const entry = testWord(4, { word: 'entry', translation: 'запис' });
    const pool = [child, kid, record, entry, ...testWords(12).slice(4)];
    for (let seed = 0; seed < 100; seed += 1) {
      for (const mode of ['translation', 'word', 'audio'] as const) {
        expect(ids(pickDistractors(child, pool, mode, createRng(seed)))).not.toContain(2);
        expect(ids(pickDistractors(kid, pool, mode, createRng(seed)))).not.toContain(1);
        expect(ids(pickDistractors(entry, pool, mode, createRng(seed)))).not.toContain(3);
      }
    }
  });

  it('never offers another entry of the same English word (homographs)', () => {
    const verb = testWord(1, { word: 'record', pos: 'verb', translation: 'записувати' });
    // Same part of speech on purpose: otherwise the first tier alone would keep it out.
    const other = testWord(2, { word: 'Record', pos: 'verb', translation: 'рекорд' });
    const pool = [verb, other, ...testWords(8).slice(2).map((w) => ({ ...w, pos: 'verb' as const }))];
    for (let seed = 0; seed < 50; seed += 1) {
      expect(ids(pickDistractors(verb, pool, 'translation', createRng(seed)))).not.toContain(2);
    }
  });

  it('never offers a vulgar or offensive word as a wrong option (decision 105)', () => {
    const target = testWord(1, { pos: 'noun' });
    const pool = testWords(8).map((w, i) => ({
      ...w,
      pos: 'noun' as const,
      register: (['none', 'none', 'vulgar', 'offensive', 'rude', 'colloq', 'none', 'none'] as const)[i],
    }));
    for (let seed = 0; seed < 40; seed += 1) {
      const out = pickDistractors(target, pool, 'word', createRng(seed));
      expect(ids(out)).not.toContain(3);
      expect(ids(out)).not.toContain(4);
    }
    // A coarse word still gets wrong options of its own.
    expect(pickDistractors(pool[2], pool, 'translation', createRng(1))).toHaveLength(3);
  });

  it('never offers a word with the same root', () => {
    const t = testWord(1, { word: 'teach' });
    const pool = [
      t,
      testWord(2, { word: 'teacher' }),
      testWord(3, { word: 'reteach' }),
      ...testWords(8).slice(3),
    ];
    for (let seed = 0; seed < 20; seed += 1) {
      const picked = ids(pickDistractors(t, pool, 'word', createRng(seed)));
      expect(picked).not.toContain(2);
      expect(picked).not.toContain(3);
    }
  });

  it('for listening, never offers a homophone', () => {
    const t = testWord(1, { word: 'see', ipa: '/siː/' });
    const pool = [t, testWord(2, { word: 'sea', ipa: '/siː/' }), ...testWords(6).slice(2)];
    for (let seed = 0; seed < 20; seed += 1) {
      expect(ids(pickDistractors(t, pool, 'audio', createRng(seed)))).not.toContain(2);
    }
    // a homophone is fine when the prompt is written, not heard
    const seen = new Set<number>();
    for (let seed = 0; seed < 50; seed += 1) {
      ids(pickDistractors(t, pool, 'translation', createRng(seed))).forEach((id) => seen.add(id));
    }
    expect(seen.has(2)).toBe(true);
  });

  it('keeps option texts unique', () => {
    const t = testWord(1);
    const pool = [
      t,
      testWord(2, { translation: 'кіт' }),
      testWord(3, { translation: 'Кіт ' }),
      testWord(4, { translation: 'пес' }),
      testWord(5, { translation: 'пес' }),
    ];
    for (let seed = 0; seed < 20; seed += 1) {
      const texts = pickDistractors(t, pool, 'translation', createRng(seed)).map((w) =>
        w.translation.trim().toLowerCase(),
      );
      expect(new Set(texts).size).toBe(texts.length);
      expect(texts).toHaveLength(2);
    }
  });

  it('widens the pool step by step: any level, then any part of speech', () => {
    const t = testWord(1, { pos: 'numeral', level: 'A1' });
    const pool = [
      t,
      testWord(2, { pos: 'numeral', level: 'A2' }), // tier 1
      testWord(3, { pos: 'numeral', level: 'C1' }), // tier 2
      testWord(4, { pos: 'noun', level: 'A1' }), // tier 3
      testWord(5, { pos: 'verb', level: 'C1' }), // tier 3
    ];
    for (let seed = 0; seed < 20; seed += 1) {
      const picked = ids(pickDistractors(t, pool, 'translation', createRng(seed)));
      expect(picked).toHaveLength(3);
      expect(picked).toEqual(expect.arrayContaining([2, 3]));
    }
  });

  it('returns fewer when the dictionary is too small', () => {
    const pool = testWords(2);
    expect(ids(pickDistractors(pool[0], pool, 'translation', createRng(1)))).toEqual([2]);
  });
});

describe('homophones written differently', () => {
  const rng = () => createRng(3);
  it('ignores slashes and stress marks in IPA', () => {
    const see = testWord(1, { word: 'see', ipa: '/siː/' });
    const sea = testWord(2, { word: 'sea', ipa: 'ˈsiː', translation: 'море' });
    const picked = pickDistractors(see, [see, sea, ...testWords(5).slice(2)], 'audio', rng(), 4);
    expect(picked).toHaveLength(3);
    expect(picked.map((w) => w.word)).not.toContain('sea');
  });

  it('a missing IPA is not a match', () => {
    const pool = testWords(10, { ipa: '' });
    expect(pickDistractors(pool[0], pool, 'audio', rng())).toHaveLength(3);
  });
});

describe('homographs', () => {
  it('never shows the same English word twice', () => {
    const pool = [...testWords(3), testWord(4, { word: 'bank' }), testWord(5, { word: 'bank' })];
    const picked = pickDistractors(pool[0], pool, 'word', createRng(1), 4);
    expect(picked.filter((w) => w.word === 'bank')).toHaveLength(1);
  });
});
