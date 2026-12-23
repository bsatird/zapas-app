import { fitText, type FitBox } from './fit';

/** A box that lays its text out as a browser does: `wide` is the longest word, `long` the whole text,
 * both in widths of one point of font size; without a line limit the box grows with its text. */
function box({ width, wide, long = wide, lines }: { width: number; wide: number; long?: number; lines?: number }) {
  const style = { fontSize: '', overflowWrap: '' };
  const size = () => parseFloat(style.fontSize);
  const rows = () => Math.ceil((long * size()) / width - 1e-9);
  return {
    style,
    clientWidth: width,
    get scrollWidth() {
      return style.overflowWrap === 'normal' ? Math.max(width, Math.ceil(wide * size())) : width;
    },
    get scrollHeight() {
      return rows() * 10;
    },
    get clientHeight() {
      return Math.min(rows(), lines ?? Infinity) * 10;
    },
  } as unknown as FitBox;
}

describe('fitting a text into its box', () => {
  it('leaves a text that fits at its own size', () => {
    expect(fitText(box({ width: 220, wide: 4 }), 44)).toBe(44);
  });

  it('shrinks a long word to one line, no more than needed', () => {
    const word = box({ width: 220, wide: 8, lines: 1 });
    expect(fitText(word, 44)).toBe(27); // 27 × 8 = 216; 28 would take 224
    expect(word.style.fontSize).toBe('27px');
    expect(word.style.overflowWrap).toBe('normal');
  });

  it('shrinks a phrase whose words fit but which needs more lines than it may take', () => {
    const size = fitText(box({ width: 280, wide: 3, long: 25, lines: 3 }), 40, { lines: 3 });
    expect(size).toBe(33); // 25 × 33 = 825 of 840
  });

  it('takes no notice of a font taller than its line where the lines are not limited', () => {
    const title = { ...box({ width: 220, wide: 4 }), clientWidth: 220, scrollWidth: 220, scrollHeight: 38, clientHeight: 36 };
    expect(fitText(title as FitBox, 28)).toBe(28);
  });

  it('starts from the full size again: a reused row must not keep the size of its last word', () => {
    const row = box({ width: 220, wide: 4 });
    row.style.fontSize = '20px';
    row.style.overflowWrap = 'anywhere';
    expect(fitText(row, 34)).toBe(34);
    expect(row.style.overflowWrap).toBe('normal');
  });

  it('sees a word cut off by a part of a pixel', () => {
    const word = box({ width: 220, wide: 5, lines: 1 }); // 44 × 5 = 220 in whole pixels
    expect(fitText(word, 44, { cut: () => parseFloat(word.style.fontSize) > 43 })).toBe(43);
  });

  it('does not make a field smaller than its own limit', () => {
    expect(fitText(box({ width: 100, wide: 20 }), 32, { least: 0.5 })).toBe(16);
  });

  it('stops at the smallest size and lets the word break rather than stick out', () => {
    const word = box({ width: 100, wide: 20 });
    expect(fitText(word, 40)).toBe(16);
    expect(word.style.overflowWrap).toBe('anywhere');
  });
});
