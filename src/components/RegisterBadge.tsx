// The style of a translation («розм.», «груб.»…) next to it; nothing for a neutral word.
import { StyleSheet, View } from 'react-native';

import type { Register } from '../db/types';
import { uk } from '../i18n/uk';
import { rounded, spacing } from '../theme';
import { themed } from '../theme/useTheme';
import { AppText } from './AppText';

export function RegisterBadge({ register }: { register: Register }) {
  const styles = useStyles();
  if (register === 'none') return null;
  return (
    <View accessible accessibilityLabel={uk.register.full[register]} style={styles.badge}>
      <AppText variant="label" color="textMuted">
        {uk.register.short[register]}
      </AppText>
    </View>
  );
}

const useStyles = themed(({ colors }) =>
  StyleSheet.create({
    badge: {
      alignSelf: 'center',
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.xxs,
      ...rounded('xs'),
      backgroundColor: colors.surfaceSunken,
    },
  }),
);
