import { LEVELS, type Level, type WordProgress } from '../db/types';
import { progress, word } from '../db/testing/fixtures';
import { gridCell, gridLayout } from './grid';
import { progressStats } from './stats';

const CELL = { cell: 10, gap: 2, radius: 2 };
const STYLES = { large: CELL, small: { cell: 5, gap: 1, radius: 1 }, largeUpTo: 1000 };

const cells = (path: string) => path.split('M').length - 1;
// The starting point of every square in a path, as [x, y] of its top left corner.
const corners = (path: string) =>
  [...path.matchAll(/M([\d.]+) ([\d.]+)/g)].map(([, x, y]) => [Number(x) - CELL.radius, Number(y)]);

describe('gridCell', () => {
  it('takes large squares for a small base and small ones for the full one', () => {
    expect(gridCell(300, STYLES)).toBe(STYLES.large);
    expect(gridCell(1000, STYLES)).toBe(STYLES.large);
    expect(gridCell(1001, STYLES)).toBe(STYLES.small);
    expect(gridCell(5000, STYLES)).toBe(STYLES.small);
  });
});

describe('gridLayout', () => {
  it('draws one square per word, known first, then learning, then new, row by row', () => {
    // 34 pt hold 3 squares of 10 with 2 between them.
    const layout = gridLayout({ known: 2, learning: 2, new: 3 }, 34, CELL);
    expect(layout).toMatchObject({ columns: 3, rows: 3, width: 34, height: 34 });
    expect(corners(layout.paths.known)).toEqual([[0, 0], [12, 0]]);
    expect(corners(layout.paths.learning)).toEqual([[24, 0], [0, 12]]);
    expect(corners(layout.paths.new)).toEqual([[12, 12], [24, 12], [0, 24]]);
  });

  it('rounds the square inside its own box', () => {
    const { paths } = gridLayout({ known: 1, learning: 0, new: 0 }, 34, CELL);
    expect(paths.known).toBe('M2 0h6a2 2 0 0 1 2 2v6a2 2 0 0 1 -2 2h-6a2 2 0 0 1 -2 -2v-6a2 2 0 0 1 2 -2z');
    expect(paths.learning).toBe('');
  });

  it('draws plain squares without a radius', () => {
    const { paths } = gridLayout({ known: 2, learning: 0, new: 0 }, 34, { cell: 10, gap: 2, radius: 0 });
    expect(paths.known).toBe('M0 0h10v10h-10zM12 0h10v10h-10z');
  });

  it('keeps the path of a full level small', () => {
    const plain = gridLayout({ known: 0, learning: 0, new: 2000 }, 360, { cell: 7, gap: 2, radius: 0 });
    const rounded = gridLayout({ known: 0, learning: 0, new: 2000 }, 360, { cell: 7, gap: 2, radius: 1.5 });
    expect(plain.paths.new.length).toBeLessThan(rounded.paths.new.length / 3);
    expect(plain.paths.new.length).toBeLessThan(40_000);
  });

  it('draws nothing before the width is known or for no words', () => {
    const empty = { columns: 0, rows: 0, height: 0, paths: { known: '', learning: '', new: '' } };
    expect(gridLayout({ known: 1, learning: 1, new: 1 }, 0, CELL)).toMatchObject(empty);
    expect(gridLayout({ known: 0, learning: 0, new: 0 }, 300, CELL)).toMatchObject({ rows: 0, height: 0 });
  });

  it('keeps at least one column in a very narrow box', () => {
    expect(gridLayout({ known: 0, learning: 0, new: 2 }, 4, CELL)).toMatchObject({ columns: 1, rows: 2 });
  });
});

describe('a base of 5000 words', () => {
  const words = Array.from({ length: 5000 }, (_, i) => word(i + 1, LEVELS[i % LEVELS.length]));
  const rows: WordProgress[] = words
    .filter((w) => w.id % 3 !== 0)
    .map((w) => progress(w.id, { status: w.id % 3 === 1 ? 'known' : 'learning' }));

  it('is counted and drawn quickly, with three paths per level', () => {
    const started = performance.now();
    const stats = progressStats(words, rows);
    const layouts = stats.levels.map((level) => gridLayout(level, 326, STYLES.small));
    const elapsed = performance.now() - started;

    expect(stats.overall.total).toBe(5000);
    expect(layouts).toHaveLength(5);
    const drawn = layouts.flatMap((layout) => Object.values(layout.paths));
    expect(drawn).toHaveLength(15);
    expect(drawn.reduce((sum, path) => sum + cells(path), 0)).toBe(5000);
    for (const level of stats.levels) expect(level.total).toBe(1000);
    // A generous ceiling for a slow machine: this catches quadratic work, not frame time.
    expect(elapsed).toBeLessThan(500);
  });

  it('stays within the height the plan promised', () => {
    const b2: Level = 'B2';
    const stats = progressStats(words.map((w) => ({ ...w, level: w.id <= 1670 ? b2 : 'A1' })), []);
    const layout = gridLayout(stats.levels[1], 326, { cell: 7, gap: 2, radius: 1.5 });
    expect(layout.columns).toBe(36);
    expect(layout.height).toBeLessThanOrEqual(425);
  });
});
