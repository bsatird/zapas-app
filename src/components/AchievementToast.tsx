// New achievements found on the tabs (on start, on return to the app, after import): one toast at
// the top, gone by a touch or after a while. With VoiceOver it is announced and stays until closed,
// like the undo toast: 5 s is too short to reach it.
import { useEffect } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useStore } from 'zustand';

import { isScreenReaderOn } from '../feedback/support';
import { uk } from '../i18n/uk';
import { rounded, sizes, spacing } from '../theme';
import { enter, exit } from '../theme/motion';
import { themed, useTheme } from '../theme/useTheme';
import { AppIcon } from './AppIcon';
import { AppText } from './AppText';
import { useMotivation } from './MotivationProvider';
import { PressableScale } from './PressableScale';

const SHOWN_MS = 5000;

export function AchievementToast() {
  const styles = useStyles();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { toast: store } = useMotivation();
  const toast = useStore(store, (s) => s.toast);

  useEffect(() => {
    if (!toast) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let cancelled = false;
    const close = () => {
      if (store.getState().toast?.key === toast.key) store.setState({ toast: null });
    };
    AccessibilityInfo.announceForAccessibility(`${toast.title}. ${toast.body}`);
    isScreenReaderOn().then((reader) => {
      if (!cancelled && !reader) timer = setTimeout(close, SHOWN_MS);
    });
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [toast, store]);

  if (!toast) return null;
  return (
    <View pointerEvents="box-none" style={[styles.place, { top: insets.top + spacing.sm }]}>
      <Animated.View key={toast.key} entering={enter.pop()} exiting={exit.fade()}>
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={`${toast.title}. ${toast.body}`}
          accessibilityHint={uk.achievements.close}
          onPress={() => store.setState({ toast: null })}
          style={styles.toast}>
          <View style={styles.medal}>
            <AppIcon name="medal.fill" tintColor={colors.primary} size={sizes.icon} />
          </View>
          <View style={styles.texts}>
            <AppText variant="button">{toast.title}</AppText>
            <AppText variant="caption" color="textMuted">
              {toast.body}
            </AppText>
          </View>
        </PressableScale>
      </Animated.View>
    </View>
  );
}

const useStyles = themed(({ colors, elevation }) =>
  StyleSheet.create({
    place: { position: 'absolute', left: spacing.md, right: spacing.md },
    toast: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      minHeight: sizes.touch,
      padding: spacing.md,
      ...rounded('lg'),
      backgroundColor: colors.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
      ...elevation.float,
    },
    medal: {
      width: sizes.iconTile,
      height: sizes.iconTile,
      alignItems: 'center',
      justifyContent: 'center',
      ...rounded('pill'),
      backgroundColor: colors.primarySoft,
    },
    texts: { flex: 1, gap: spacing.xxs },
  }),
);
