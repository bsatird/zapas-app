import type { ReactNode } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { spacing } from '../theme';
import { themed } from '../theme/useTheme';
import { AppText } from './AppText';

export function Screen({ title, children }: { title: string; children: ReactNode }) {
  const styles = useStyles();
  return (
    <SafeAreaView edges={['top']} style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content}>
        <AppText variant="title" accessibilityRole="header">
          {title}
        </AppText>
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

const useStyles = themed(({ colors }) =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.bg },
    content: { padding: spacing.md, paddingTop: spacing.lg, paddingBottom: spacing.xxl, gap: spacing.lg },
  }),
);
