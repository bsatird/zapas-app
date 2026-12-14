// A titled card of rows divided by hairlines.
import { Children, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { rounded, sizes, spacing } from '../../theme';
import { themed } from '../../theme/useTheme';
import { AppText } from '../AppText';

export function Section({ title, children }: { title?: string; children: ReactNode }) {
  const styles = useStyles();
  return (
    <View style={styles.root}>
      {title && (
        <AppText variant="label" color="textMuted" accessibilityRole="header" style={styles.title}>
          {title}
        </AppText>
      )}
      <View style={styles.card}>
        {Children.toArray(children).map((child, index) => (
          <View key={index} style={index > 0 && styles.divided}>
            {child}
          </View>
        ))}
      </View>
    </View>
  );
}

const useStyles = themed(({ colors, elevation }) =>
  StyleSheet.create({
    root: { gap: spacing.sm },
    title: { paddingHorizontal: spacing.md },
    card: {
      paddingHorizontal: spacing.md,
      ...rounded('lg'),
      borderWidth: sizes.hairline,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      ...elevation.card,
    },
    divided: { borderTopWidth: sizes.hairline, borderTopColor: colors.border },
  }),
);
