// Answer checking (docs/03-learning.md, "Перевірка відповідей").
import { shuffle, type Rng } from '../srs/random';

// 'almost': a one-letter slip, one more try. 'synonym': another word with the same
// translation; the same exercise again, and the try is not used up.
export type Verdict = 'correct' | 'almost' | 'synonym' | 'wrong';
export type Tile = { id: number; text: string };

export function normalizeAnswer(text: string): string {
  return text
    .replace(/[‘’ʼ`´]/g, "'")
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

// Optimal string alignment: insert, delete, replace or swap two neighbours = 1 edit each.
export function editDistance(a: string, b: string): number {
  const x = [...a];
  const y = [...b];
  const d = Array.from({ length: x.length + 1 }, (_, i) =>
    Array.from({ length: y.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)),
  );
  for (let i = 1; i <= x.length; i += 1) {
    for (let j = 1; j <= y.length; j += 1) {
      const cost = x[i - 1] === y[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && x[i - 1] === y[j - 2] && x[i - 2] === y[j - 1]) {
        d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      }
    }
  }
  return d[x.length][y.length];
}

// Strict: only an exact match counts. One slip on the first try earns a second try.
// `synonyms`: other words with the same translation, which ask for this word instead.
export function checkSpelling(
  input: string,
  target: string,
  attempt: 1 | 2,
  synonyms: readonly string[] = [],
): Verdict {
  const given = normalizeAnswer(input);
  const expected = normalizeAnswer(target);
  if (given === expected) return 'correct';
  if (synonyms.some((s) => normalizeAnswer(s) === given)) return 'synonym';
  if (attempt === 1 && given !== '' && editDistance(given, expected) === 1) return 'almost';
  return 'wrong';
}

// One tile per character; a space and a hyphen are tiles too. When the letters allow it,
// the shuffle never shows the word already assembled.
export function makeTiles(word: string, rng: Rng): Tile[] {
  const tiles = [...word].map((text, id) => ({ id, text }));
  const canDiffer = new Set(tiles.map((t) => t.text)).size > 1;
  for (;;) {
    const out = shuffle(rng, tiles);
    if (!canDiffer || out.map((t) => t.text).join('') !== word) return out;
  }
}

// Tiles are compared by text, so identical letters are interchangeable.
export function checkAssembly(tiles: readonly Tile[], tileIds: readonly number[], word: string): boolean {
  if (tileIds.length !== tiles.length || new Set(tileIds).size !== tileIds.length) return false;
  const byId = new Map(tiles.map((t) => [t.id, t.text]));
  if (tileIds.some((id) => !byId.has(id))) return false;
  return tileIds.map((id) => byId.get(id)).join('') === word;
}
