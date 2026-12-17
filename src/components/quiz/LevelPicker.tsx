// «Усі · A1 … C1»: one choice. With large Dynamic Type the chips wrap instead of shrinking.
import { StyleSheet } from 'react-native';

import { LEVELS, type LevelFilter } from '../../db/types';
import { uk } from '../../i18n/uk';
import { rounded, sizes, spacing } from '../../theme';
import { themed } from '../../theme/useTheme';
import { AppText } from '../AppText';
import { PressZone } from '../navigation/PressZone';
import { PressableScale } from '../PressableScale';

const CHOICES: readonly LevelFilter[] = ['all', ...LEVELS];

export const levelName = (level: LevelFilter) => (level === 'all' ? uk.quiz.all : level);

export function LevelPicker({ level, onSelect }: { level: LevelFilter; onSelect: (level: LevelFilter) => void }) {
  const styles = useStyles();
  return (
    <PressZone style={styles.track} accessibilityRole="tablist">
      {CHOICES.map((choice) => {
        const selected = choice === level;
        return (
          <PressableScale
            key={choice}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={uk.quiz.levelLabel(levelName(choice))}
            onPress={() => onSelect(choice)}
            style={[styles.chip, selected && styles.selected]}>
            <AppText variant="button" color={selected ? 'primary' : 'textMuted'}>
              {levelName(choice)}
            </AppText>
          </PressableScale>
        );
      })}
    </PressZone>
  );
}

const useStyles = themed(({ colors, elevation }) =>
  StyleSheet.create({
    track: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      padding: spacing.xs,
      gap: spacing.xs,
      ...rounded('lg'),
      backgroundColor: colors.surfaceSunken,
    },
    chip: {
      flexGrow: 1,
      minWidth: sizes.touch,
      minHeight: sizes.touch,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: spacing.xs,
      ...rounded('md'),
    },
    selected: { backgroundColor: colors.surface, ...elevation.card },
  }),
);
