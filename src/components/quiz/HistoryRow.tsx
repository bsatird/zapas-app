import { StyleSheet, View } from 'react-native';

import type { TestAttempt } from '../../db/types';
import { formatMoment, uk } from '../../i18n/uk';
import { rounded, sizes, spacing } from '../../theme';
import { themed } from '../../theme/useTheme';
import { AppText } from '../AppText';
import { levelName } from './LevelPicker';

export function HistoryRow({ attempt }: { attempt: TestAttempt }) {
  const styles = useStyles();
  const when = formatMoment(new Date(attempt.takenAt));
  const level = levelName(attempt.levelFilter);
  return (
    <View
      accessible
      accessibilityLabel={uk.quiz.historyRow(level, when, attempt.score, attempt.total)}
      style={styles.row}>
      <View style={styles.badge}>
        <AppText variant="label" color="text">
          {level}
        </AppText>
      </View>
      <AppText color="textMuted" style={styles.when}>
        {when}
      </AppText>
      <AppText variant="counter">{uk.quiz.score(attempt.score, attempt.total)}</AppText>
    </View>
  );
}

const useStyles = themed(({ colors }) =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      padding: spacing.md,
      ...rounded('lg'),
      borderWidth: sizes.hairline,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    badge: {
      minWidth: sizes.touch,
      alignItems: 'center',
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.xs,
      ...rounded('xs'),
      backgroundColor: colors.primarySoft,
    },
    when: { flex: 1 },
  }),
);
