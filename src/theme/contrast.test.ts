import { contrastRatio, luminance, MIN_RATIO } from './contrast';
import { PALETTE_IDS, palette, palettes, type Scheme } from './index';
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

// Every palette variant (ТИМЧАСОВО, theme-experiments) meets the same pairs as the current one.
const VARIANTS = PALETTE_IDS.flatMap((id) => SCHEMES.map((scheme) => [id, scheme] as const));

describe.each(VARIANTS)('%s palette, %s theme', (id, scheme) => {
  const colors = palettes[id][scheme];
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

describe('palette variants', () => {
  test('the first one is the current palette, unchanged', () => {
    expect(PALETTE_IDS[0]).toBe('current');
    expect(palettes.current).toBe(palette);
  });

  test.each(VARIANTS)('%s, %s: every token, each a valid colour', (id, scheme) => {
    const colors = palettes[id][scheme];
    expect(Object.keys(colors).sort()).toEqual(Object.keys(palette.light).sort());
    for (const [name, value] of Object.entries(colors)) {
      if (name === 'shadow') expect(value).toMatch(/^\d{1,3}, \d{1,3}, \d{1,3}$/);
      else expect(() => luminance(value)).not.toThrow();
    }
  });

  test('every variant has its own name', () => {
    expect(Object.keys(palettes).sort()).toEqual([...PALETTE_IDS].sort());
  });
});
