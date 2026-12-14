// WCAG 2.x contrast of two colours (docs/10-accessibility.md). Pure: no React Native.

/** Relative luminance of `#rrggbb`. */
export function luminance(hex: string): number {
  const match = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!match) throw new Error(`Not a #rrggbb colour: ${hex}`);
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = parseInt(match[1].slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Contrast ratio, 1…21, the same whichever colour is in front. */
export function contrastRatio(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

/**
 * text: body text, ≥ 4.5. large: ≥ 18 pt bold or 24 pt, ≥ 3. ui: icons, lines, fills and the
 * edges of controls that must be seen, ≥ 3 (WCAG AA 1.4.3 and 1.4.11).
 */
export type PairKind = 'text' | 'large' | 'ui';

export const MIN_RATIO: Record<PairKind, number> = { text: 4.5, large: 3, ui: 3 };
