import { createRng, randomInt, randomOrder, shuffle } from './random';

describe('seeded random', () => {
  it('repeats for the same seed and differs for another', () => {
    const a = createRng(42);
    const b = createRng(42);
    const c = createRng(43);
    const seqA = Array.from({ length: 5 }, a);
    expect(seqA).toEqual(Array.from({ length: 5 }, b));
    expect(seqA).not.toEqual(Array.from({ length: 5 }, c));
    for (const x of seqA) expect(x >= 0 && x < 1).toBe(true);
  });

  it('draws integers in range', () => {
    const rng = createRng(1);
    const seen = new Set(Array.from({ length: 100 }, () => randomInt(rng, 3)));
    expect(seen).toEqual(new Set([0, 1, 2]));
  });

  it('shuffles without mutating and keeps every item', () => {
    const items = [1, 2, 3, 4, 5, 6];
    const out = shuffle(createRng(3), items);
    expect(items).toEqual([1, 2, 3, 4, 5, 6]);
    expect([...out].sort()).toEqual(items);
    expect(shuffle(createRng(3), items)).toEqual(out);
  });

  it('draws in random order: every item once, the same for a seed, input untouched', () => {
    const items = [1, 2, 3, 4, 5, 6, 7, 8];
    const out = [...randomOrder(createRng(4), items)];
    expect(items).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect([...out].sort()).toEqual(items);
    expect([...randomOrder(createRng(4), items)]).toEqual(out);
    expect(out).not.toEqual(items);
  });

  it('draws only as many random numbers as items taken', () => {
    let calls = 0;
    const base = createRng(2);
    const rng = () => ((calls += 1), base());
    const order = randomOrder(rng, Array.from({ length: 5000 }, (_, i) => i));
    order.next();
    order.next();
    expect(calls).toBe(2);
  });
});
