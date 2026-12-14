// Seeded randomness (mulberry32): the same seed gives the same exercises in tests.
export type Rng = () => number; // [0, 1)

export function createRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function randomInt(rng: Rng, n: number): number {
  return Math.floor(rng() * n);
}

export function pick<T>(rng: Rng, items: readonly T[]): T {
  if (items.length === 0) throw new Error('pick from an empty list');
  return items[randomInt(rng, items.length)];
}

export function shuffle<T>(rng: Rng, items: readonly T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = randomInt(rng, i + 1);
    // A plain swap: Jest's Babel preset turns `[a, b] = [b, a]` into array helpers, much slower
    // on 5000 words (the iOS build keeps destructuring native).
    const kept = out[i];
    out[i] = out[j];
    out[j] = kept;
  }
  return out;
}

/**
 * The items in random order, drawn one at a time (Fisher–Yates from the end): taking the first
 * few of 5000 costs a few random numbers, not a shuffle of all of them.
 */
export function* randomOrder<T>(rng: Rng, items: readonly T[]): Generator<T, void, undefined> {
  const rest = [...items];
  for (let end = rest.length; end > 0; end -= 1) {
    const j = randomInt(rng, end);
    const item = rest[j];
    rest[j] = rest[end - 1];
    rest[end - 1] = item;
    yield item;
  }
}
