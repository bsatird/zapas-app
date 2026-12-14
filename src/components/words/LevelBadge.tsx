import { StyleSheet, View } from 'react-native';

import type { Level } from '../../db/types';
import { rounded, spacing } from '../../theme';
import { themed } from '../../theme/useTheme';
import { AppText } from '../AppText';

export function LevelBadge({ level }: { level: Level }) {
  const styles = useStyles();
  return (
    <View style={styles.badge}>
      <AppText variant="label" color="text">
        {level}
      </AppText>
    </View>
  );
}

const useStyles = themed(({ colors }) =>
  StyleSheet.create({
    badge: {
      paddingHorizontal: spacing.sm + spacing.xxs,
      paddingVertical: spacing.xs,
      ...rounded('xs'),
      backgroundColor: colors.primarySoft,
    },
  }),
);
