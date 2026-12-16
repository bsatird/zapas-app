// Geometry of the word grid: one square per word, drawn as one SVG path per status, so a
// level costs three shapes whatever its size. Sizes come from the caller (theme tokens).
export type GridCell = { cell: number; gap: number; radius: number };
export type GridStyles = { large: GridCell; small: GridCell; largeUpTo: number };

type Squares = { known: number; learning: number; new: number };

export type GridLayout = {
  columns: number;
  rows: number;
  width: number;
  height: number;
  paths: { known: string; learning: string; new: string };
};

/** One size for every level, so that levels stay comparable. */
export const gridCell = (totalWords: number, styles: GridStyles) =>
  totalWords <= styles.largeUpTo ? styles.large : styles.small;

const short = (value: number) => Math.round(value * 100) / 100;

/** Known squares first, then learning, then the rest, left to right and top to bottom. */
export function gridLayout(counts: Squares, width: number, { cell, gap, radius }: GridCell): GridLayout {
  const total = counts.known + counts.learning + counts.new;
  const columns = width > 0 && total > 0 ? Math.max(1, Math.floor((width + gap) / (cell + gap))) : 0;
  const rows = columns ? Math.ceil(total / columns) : 0;
  const step = cell + gap;

  const side = short(cell - 2 * radius);
  const corner = (dx: number, dy: number) => `a${radius} ${radius} 0 0 1 ${dx} ${dy}`;
  // Everything after the starting point is relative, so it is the same for every square.
  // Without a radius, a plain square: about a fifth of the text, which matters for 5000 words.
  const outline =
    radius > 0
      ? `h${side}${corner(radius, radius)}v${side}${corner(-radius, radius)}` +
        `h${-side}${corner(-radius, -radius)}v${-side}${corner(radius, -radius)}z`
      : `h${side}v${side}h${-side}z`;

  let index = 0;
  const path = (count: number) => {
    if (!columns) return '';
    const squares: string[] = [];
    for (let end = index + count; index < end; index += 1) {
      const x = short((index % columns) * step + radius);
      const y = short(Math.floor(index / columns) * step);
      squares.push(`M${x} ${y}${outline}`);
    }
    return squares.join('');
  };

  return {
    columns,
    rows,
    width: columns ? columns * step - gap : 0,
    height: rows ? rows * step - gap : 0,
    // The order of these calls is the order of the squares.
    paths: { known: path(counts.known), learning: path(counts.learning), new: path(counts.new) },
  };
}
