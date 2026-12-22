// The upper half of every exercise. VoiceOver starts here on each new exercise.
import { useEffect, useRef, type ReactNode } from 'react';
import { AccessibilityInfo, StyleSheet, Text, View } from 'react-native';

import { spacing } from '../../theme';
import { AppText } from '../AppText';

export function Question({ prompt, children }: { prompt: string; children: ReactNode }) {
  const caption = useRef<React.ComponentRef<typeof Text>>(null);

  useEffect(() => {
    if (caption.current) AccessibilityInfo.sendAccessibilityEvent?.(caption.current, 'focus');
  }, []);

  return (
    <View style={styles.root}>
      <AppText ref={caption} variant="caption" color="textMuted">
        {prompt}
      </AppText>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md },
});
