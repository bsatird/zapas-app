// The streak week tells its days apart by shape, not only colour: a day to come is a ring,
// a missed day a filled disc, today a dashed ring, a day with activity a disc with a checkmark.
import { palette } from '../../theme';
import { contrastRatio } from '../../theme/contrast';
import { dayShapes } from './dayShapes';

describe.each(['light', 'dark'] as const)('%s theme', (scheme) => {
  const colors = palette[scheme];
  const shapes = dayShapes(colors);

  test('a day to come is an outline without a fill, seen against the card', () => {
    expect(shapes.future).not.toHaveProperty('backgroundColor');
    expect(contrastRatio(shapes.future.borderColor, colors.surface)).toBeGreaterThanOrEqual(3);
  });

  test('a missed day is a muted disc without an outline', () => {
    expect(shapes.missed).toEqual({ backgroundColor: colors.surfaceSunken });
  });

  test('today stays dashed and an active day stays filled', () => {
    expect(shapes.today).toEqual({ borderColor: colors.accentStrong, borderStyle: 'dashed' });
    expect(shapes.done).toEqual({ backgroundColor: colors.primary, borderColor: colors.primary, borderStyle: 'solid' });
  });
});
