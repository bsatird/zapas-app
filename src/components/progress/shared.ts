import { StyleSheet } from 'react-native';

import type { WordStatus } from '../../db/types';
import { rounded, sizes, spacing, type ColorName } from '../../theme';
import { themed } from '../../theme/useTheme';

/**
 * One colour per status, the same in the bars, the legend and the word grid. Learning squares
 * are small marks that must be told from known ones: the strong coral (3:1 on a card).
 */
export const STATUS_COLOR: Record<WordStatus, ColorName> = {
  known: 'primary',
  learning: 'accentStrong',
  new: 'border',
};

export const useCardStyle = themed(
  ({ colors, elevation }) =>
    StyleSheet.create({
      card: {
        gap: spacing.sm,
        padding: spacing.md,
        ...rounded('lg'),
        borderWidth: sizes.hairline,
        borderColor: colors.border,
        backgroundColor: colors.surface,
        ...elevation.card,
      },
    }).card,
);
