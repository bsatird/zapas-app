import { SymbolView } from 'expo-symbols';
import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { uk } from '../../i18n/uk';
import { rounded, sizes, spacing } from '../../theme';
import { settle } from '../../theme/motion';
import { themed, useTheme } from '../../theme/useTheme';
import { AppText } from '../AppText';
import { PressableScale } from '../PressableScale';

type Props = {
  done: number;
  total: number;
  onClose: () => void;
  closeLabel?: string;
  counter?: string; // shown next to the bar, e.g. "3/20"
};

export function SessionHeader({ done, total, onClose, closeLabel = uk.learn.closeSession, counter }: Props) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <View style={styles.root}>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={closeLabel}
        onPress={onClose}
        style={styles.close}>
        <SymbolView name="xmark" tintColor={colors.textMuted} size={sizes.icon} />
      </PressableScale>
      <View
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={uk.learn.progress(done, total)}
        style={styles.track}>
        <Animated.View layout={settle()} style={[styles.fill, { flex: done }]} />
        <View style={{ flex: Math.max(total - done, total === 0 ? 1 : 0) }} />
      </View>
      {counter && (
        <AppText variant="counter" color="textMuted" style={styles.counter}>
          {counter}
        </AppText>
      )}
    </View>
  );
}

const useStyles = themed(({ colors }) =>
  StyleSheet.create({
    root: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.sm },
    close: {
      width: sizes.touch,
      height: sizes.touch,
      alignItems: 'center',
      justifyContent: 'center',
      ...rounded('pill'),
      backgroundColor: colors.surfaceSunken,
    },
    track: {
      flex: 1,
      flexDirection: 'row',
      height: sizes.progressBar,
      marginRight: spacing.sm,
      ...rounded('pill'),
      backgroundColor: colors.surfaceSunken,
      overflow: 'hidden',
    },
    fill: { ...rounded('pill'), backgroundColor: colors.primary },
    counter: { marginRight: spacing.sm },
  }),
);
