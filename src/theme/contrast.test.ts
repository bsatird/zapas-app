import { contrastRatio, luminance, MIN_RATIO } from './contrast';
import { palette, type Scheme } from './index';
import { PAIRS } from './pairs';

describe('contrastRatio', () => {
  it('matches WCAG reference values', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 5);
    expect(contrastRatio('#FFFFFF', '#FFFFFF')).toBe(1);
    expect(contrastRatio('#767676', '#FFFFFF')).toBeCloseTo(4.54, 2); // the lightest AA grey
    expect(contrastRatio('#FFFFFF', '#767676')).toBeCloseTo(contrastRatio('#767676', '#FFFFFF'), 10);
  });

  it('rejects anything but #rrggbb', () => {
    expect(() => luminance('#fff')).toThrow();
    expect(() => luminance('rgb(0,0,0)')).toThrow();
  });
});

const SCHEMES: Scheme[] = ['light', 'dark'];

test('both themes have the same colours', () => {
  expect(Object.keys(palette.dark).sort()).toEqual(Object.keys(palette.light).sort());
});

describe.each(SCHEMES)('%s theme', (scheme) => {
  const colors = palette[scheme];
  it.each(PAIRS.map((p) => [`${p.fg} on ${p.bg} (${p.kind}: ${p.where})`, p] as const))('%s', (_, p) => {
    const ratio = contrastRatio(colors[p.fg], colors[p.bg]);
    // On failure the message names the pair and how far it is from the threshold.
    expect({ pair: `${p.fg}/${p.bg}`, ok: ratio >= MIN_RATIO[p.kind], ratio: Number(ratio.toFixed(2)) }).toEqual({
      pair: `${p.fg}/${p.bg}`,
      ok: true,
      ratio: Number(ratio.toFixed(2)),
    });
  });
});
