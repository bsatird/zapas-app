import { createRng } from '../srs/random';
import { buildExercise, evaluate, type Exercise } from './exercises';
import { testWord, testWords } from './testing/words';

const pool = testWords(20);
const target = pool[4];
const build = (type: Exercise['type'], seed = 1) => buildExercise(type, target, pool, createRng(seed));

describe('buildExercise', () => {
  it('type 1: EN word → 4 UK options with exactly one correct', () => {
    const ex = build('chooseTranslation');
    if (ex.type !== 'chooseTranslation') throw new Error();
    expect(ex.prompt).toBe(target.word);
    expect(ex.options).toHaveLength(4);
    expect(ex.options.filter((o) => o.wordId === target.id)).toEqual([
      { wordId: target.id, text: target.translation },
    ]);
    expect(new Set(ex.options.map((o) => o.text)).size).toBe(4);
  });

  it('type 2: UK translation → 4 EN options', () => {
    const ex = build('chooseWord');
    if (ex.type !== 'chooseWord') throw new Error();
    expect(ex.prompt).toBe(target.translation);
    expect(ex.options.find((o) => o.wordId === target.id)?.text).toBe(target.word);
    expect(ex.options).toHaveLength(4);
  });

  it('type 3: sound only → 4 UK options, no written prompt', () => {
    const ex = build('listen');
    expect(ex).not.toHaveProperty('prompt');
    if (ex.type !== 'listen') throw new Error();
    expect(ex.options.find((o) => o.wordId === target.id)?.text).toBe(target.translation);
  });

  it('type 4: UK translation → shuffled letter tiles', () => {
    const ex = build('assemble');
    if (ex.type !== 'assemble') throw new Error();
    expect(ex.prompt).toBe(target.translation);
    expect(ex.tiles.map((t) => t.text).sort()).toEqual([...target.word].sort());
  });

  it('type 5: UK translation → typing', () => {
    expect(build('spell')).toEqual({
      type: 'spell',
      word: target,
      prompt: target.translation,
      synonyms: [],
    });
  });

  it('type 5 knows the words of the pool with the same translation', () => {
    const big = testWord(101, { word: 'big', translation: 'великий' });
    const large = testWord(102, { word: 'large', translation: 'великий' });
    const ex = buildExercise('spell', big, [...pool, big, large], createRng(1));
    expect(ex).toMatchObject({ type: 'spell', synonyms: ['large'] });
  });

  it('places the correct option deterministically by seed, not always first', () => {
    const position = (seed: number) => {
      const ex = build('chooseTranslation', seed);
      if (ex.type !== 'chooseTranslation') throw new Error();
      return ex.options.findIndex((o) => o.wordId === target.id);
    };
    expect(position(3)).toBe(position(3));
    expect(new Set([1, 2, 3, 4, 5, 6, 7, 8].map(position)).size).toBeGreaterThan(1);
  });
});

describe('evaluate', () => {
  it('choice: the chosen option must be the word itself', () => {
    const ex = build('chooseWord');
    expect(evaluate(ex, { kind: 'choice', wordId: target.id }, 1)).toBe('correct');
    expect(evaluate(ex, { kind: 'choice', wordId: target.id + 1 }, 1)).toBe('wrong');
  });

  it('tiles: compares the assembled word', () => {
    const ex = build('assemble');
    if (ex.type !== 'assemble') throw new Error();
    const used = new Set<number>();
    const tileIds = [...target.word].map((ch) => {
      const tile = ex.tiles.find((t) => t.text === ch && !used.has(t.id))!;
      used.add(tile.id);
      return tile.id;
    });
    expect(evaluate(ex, { kind: 'tiles', tileIds }, 1)).toBe('correct');
    expect(evaluate(ex, { kind: 'tiles', tileIds: [...tileIds].reverse() }, 1)).toBe('wrong');
  });

  it('spelling: one slip gives "almost" only on the first try', () => {
    const ex = buildExercise('spell', testWord(1, { word: 'receive' }), pool, createRng(1));
    expect(evaluate(ex, { kind: 'text', text: 'recieve' }, 1)).toBe('almost');
    expect(evaluate(ex, { kind: 'text', text: 'recieve' }, 2)).toBe('wrong');
    expect(evaluate(ex, { kind: 'text', text: 'Receive' }, 2)).toBe('correct');
  });

  it('spelling: a synonym from the pool asks for the other word', () => {
    const big = testWord(101, { word: 'big', translation: 'великий' });
    const large = testWord(102, { word: 'large', translation: 'великий' });
    const ex = buildExercise('spell', big, [...pool, big, large], createRng(1));
    expect(evaluate(ex, { kind: 'text', text: 'large' }, 1)).toBe('synonym');
    expect(evaluate(ex, { kind: 'text', text: 'large' }, 2)).toBe('synonym');
    expect(evaluate(ex, { kind: 'text', text: 'big' }, 1)).toBe('correct');
  });

  it('rejects an answer of the wrong kind', () => {
    expect(() => evaluate(build('spell'), { kind: 'choice', wordId: 1 }, 1)).toThrow();
    expect(() => evaluate(build('listen'), { kind: 'text', text: 'x' }, 1)).toThrow();
  });
});
