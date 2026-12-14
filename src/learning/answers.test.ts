import { createRng } from '../srs/random';
import {
  checkAssembly,
  checkSpelling,
  editDistance,
  makeTiles,
  normalizeAnswer,
} from './answers';

describe('normalizeAnswer', () => {
  it('trims, lowercases, unifies apostrophes and collapses spaces', () => {
    expect(normalizeAnswer('  Don’t   STOP \t')).toBe("don't stop");
    expect(normalizeAnswer('rock‘n’roll')).toBe("rock'n'roll");
    expect(normalizeAnswer('ʼtis')).toBe("'tis");
    expect(normalizeAnswer('`a`')).toBe("'a'");
  });
});

describe('editDistance (one edit = one letter)', () => {
  it.each([
    ['receive', 'receive', 0],
    ['recieve', 'receive', 1], // adjacent swap
    ['recive', 'receive', 1], // missing
    ['receivve', 'receive', 1], // extra
    ['reseive', 'receive', 1], // replaced
    ['reciev', 'receive', 2],
    ['', 'go', 2],
    ['ab', 'ba', 1],
  ])('%s → %s = %i', (a, b, d) => {
    expect(editDistance(a, b)).toBe(d);
  });
});

describe('checkSpelling', () => {
  it('accepts an exact match after normalization', () => {
    expect(checkSpelling(' Receive ', 'receive', 1)).toBe('correct');
    expect(checkSpelling('ice  cream', 'ice cream', 1)).toBe('correct');
    expect(checkSpelling('don’t', "don't", 1)).toBe('correct');
  });

  it.each(['recieve', 'recive', 'receivve', 'reseive'])(
    'a one-letter slip %s gives a second try',
    (input) => {
      expect(checkSpelling(input, 'receive', 1)).toBe('almost');
    },
  );

  it('two or more slips are wrong', () => {
    expect(checkSpelling('reciev', 'receive', 1)).toBe('wrong');
    expect(checkSpelling('take', 'receive', 1)).toBe('wrong');
  });

  it('the second try is strict', () => {
    expect(checkSpelling('recieve', 'receive', 2)).toBe('wrong');
    expect(checkSpelling('receive', 'receive', 2)).toBe('correct');
  });

  it('an empty answer is wrong, even for a one-letter word', () => {
    expect(checkSpelling('   ', 'a', 1)).toBe('wrong');
  });
});

describe('checkSpelling with synonyms (the same translation, another word)', () => {
  const synonyms = ['large'];

  it('a synonym asks for the other word instead of being a mistake', () => {
    // Before stage 11a 'large' for «великий» (big) was 'wrong'.
    expect(checkSpelling('large', 'big', 1)).toBe('wrong');
    expect(checkSpelling('large', 'big', 1, synonyms)).toBe('synonym');
    expect(checkSpelling(' Large ', 'big', 1, synonyms)).toBe('synonym');
  });

  it('also on the second try', () => {
    expect(checkSpelling('large', 'big', 2, synonyms)).toBe('synonym');
  });

  it('the word itself is still correct and a slip in it is still "almost"', () => {
    expect(checkSpelling('big', 'big', 1, synonyms)).toBe('correct');
    expect(checkSpelling('bgi', 'big', 1, synonyms)).toBe('almost');
  });

  it('a slip in the synonym is a slip against the word asked', () => {
    expect(checkSpelling('larg', 'big', 1, synonyms)).toBe('wrong');
  });
});

describe('letter tiles', () => {
  it('makes one tile per character, with space and hyphen as tiles', () => {
    const tiles = makeTiles('ice-cream bar', createRng(1));
    expect(tiles).toHaveLength(13);
    expect(tiles.map((t) => t.text).sort()).toEqual([...'ice-cream bar'].sort());
    expect(new Set(tiles.map((t) => t.id)).size).toBe(13);
  });

  it('shuffles deterministically and never shows the word already assembled', () => {
    for (let seed = 0; seed < 50; seed += 1) {
      const tiles = makeTiles('go', createRng(seed));
      expect(tiles.map((t) => t.text).join('')).toBe('og');
    }
    expect(makeTiles('letter', createRng(5))).toEqual(makeTiles('letter', createRng(5)));
    expect(makeTiles('aaa', createRng(5)).map((t) => t.text).join('')).toBe('aaa');
  });

  it('treats duplicate letters as interchangeable', () => {
    const tiles = makeTiles('letter', createRng(2));
    const ids = (letter: string) => tiles.filter((t) => t.text === letter).map((t) => t.id);
    const [e1, e2] = ids('e');
    const [t1, t2] = ids('t');
    const [l] = ids('l');
    const [r] = ids('r');
    expect(checkAssembly(tiles, [l, e1, t1, t2, e2, r], 'letter')).toBe(true);
    expect(checkAssembly(tiles, [l, e2, t2, t1, e1, r], 'letter')).toBe(true);
    expect(checkAssembly(tiles, [l, e2, t2, t1, r, e1], 'letter')).toBe(false);
  });

  it('rejects incomplete, repeated or unknown tiles', () => {
    const tiles = makeTiles('cat', createRng(1));
    const byText = (s: string) => tiles.find((t) => t.text === s)!.id;
    const [c, a, t] = [byText('c'), byText('a'), byText('t')];
    expect(checkAssembly(tiles, [c, a, t], 'cat')).toBe(true);
    expect(checkAssembly(tiles, [c, a], 'cat')).toBe(false);
    expect(checkAssembly(tiles, [c, a, t, t], 'cat')).toBe(false);
    expect(checkAssembly(tiles, [c, a, 99], 'cat')).toBe(false);
  });
});

test('a capitalised word (June) is accepted in any case', () => {
  expect(checkSpelling('june', 'June', 1)).toBe('correct');
  expect(checkSpelling('JUNE', 'June', 2)).toBe('correct');
});
