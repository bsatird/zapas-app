import { contrastRatio, luminance, MIN_RATIO } from './contrast';
import { uk } from '../i18n/uk';
import { DEFAULT_PALETTE, PALETTE_IDS, palette, palettes, type Scheme } from './index';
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

// Every palette the user can pick, in both schemes, meets every pair (docs/07-palettes.md).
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

describe('palettes', () => {
  test('the default is the first one, «М’ята і корал», unchanged', () => {
    expect(DEFAULT_PALETTE).toBe('mint');
    expect(PALETTE_IDS[0]).toBe(DEFAULT_PALETTE);
    expect(palettes.mint).toBe(palette);
  });

  test('ids and names are unique, every palette is named', () => {
    expect(new Set(PALETTE_IDS).size).toBe(PALETTE_IDS.length);
    expect(Object.keys(uk.palettes).sort()).toEqual([...PALETTE_IDS].sort());
    const names = PALETTE_IDS.map((id) => uk.palettes[id]);
    expect(new Set(names).size).toBe(names.length);
  });

  test('no two palettes share their main colours', () => {
    const keys = PALETTE_IDS.flatMap((id) => SCHEMES.map((scheme) => palettes[id][scheme].primary + palettes[id][scheme].accent));
    expect(new Set(keys).size).toBe(keys.length);
  });

  test.each(VARIANTS)('%s, %s: every token, each a valid colour', (id, scheme) => {
    const colors = palettes[id][scheme];
    expect(Object.keys(colors).sort()).toEqual(Object.keys(palette.light).sort());
    for (const [name, value] of Object.entries(colors)) {
      if (name === 'shadow') expect(value).toMatch(/^\d{1,3}, \d{1,3}, \d{1,3}$/);
      else expect(() => luminance(value)).not.toThrow();
    }
  });

  test('every palette has tokens', () => {
    expect(Object.keys(palettes).sort()).toEqual([...PALETTE_IDS].sort());
  });
});
