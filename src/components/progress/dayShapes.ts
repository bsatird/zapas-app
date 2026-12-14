// How a day of the streak week is drawn (docs/10-accessibility.md): the days differ by shape,
// not only colour. Applied in this order over a transparent circle.
import type { Palette } from '../../theme';

export const dayShapes = (colors: Palette) => ({
  missed: { backgroundColor: colors.surfaceSunken },
  future: { borderColor: colors.textMuted },
  today: { borderColor: colors.accentStrong, borderStyle: 'dashed' as const },
  done: { backgroundColor: colors.primary, borderColor: colors.primary, borderStyle: 'solid' as const },
});
