// The bottom bar: four tabs and a soft pill behind the icon of the open one (docs/16-stage-12.md).
// The pill stays off the label: `primary` text needs the plain surface for its contrast.
import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { useEffect } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { fontScale, rounded, sizes, spacing, typography } from '../../theme';
import { pageSpring, settlePage } from '../../theme/motion';
import { themed, useTheme } from '../../theme/useTheme';

export type TabItem = {
  name: string; // of the route
  label: string;
  icon: SymbolViewProps['name'];
};

type Props = {
  tabs: readonly TabItem[];
  active: number;
  onSelect: (page: number) => void;
};

export function TabBar({ tabs, active, onSelect }: Props) {
  const styles = useStyles();
  const { colors } = useTheme();
  const { bottom } = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const tabWidth = width / tabs.length;

  // Where the pill stands, in tabs. It starts in place; only a change of the tab slides it.
  const thumb = useSharedValue(active);
  useEffect(() => {
    thumb.value = settlePage(active, 0, pageSpring());
  }, [active, thumb]);
  const slide = useAnimatedStyle(() => ({ transform: [{ translateX: thumb.value * tabWidth }] }));

  return (
    <View
      accessibilityRole="tablist"
      style={[styles.bar, { height: sizes.tabBar + bottom, paddingBottom: bottom }]}>
      <Animated.View pointerEvents="none" style={[styles.slot, { width: tabWidth }, slide]}>
        <View style={styles.pill} />
      </Animated.View>
      {tabs.map(({ name, label, icon }, page) => {
        const selected = page === active;
        const color = selected ? colors.primary : colors.textMuted;
        return (
          <Pressable
            key={name}
            // VoiceOver on iOS has no trait for a tab: a button that is "selected", as the system bar.
            accessibilityRole="button"
            accessibilityState={{ selected }}
            accessibilityLabel={label}
            // The bar keeps its height, so a long press shows the tab large, as in the system bar.
            accessibilityShowsLargeContentViewer
            accessibilityLargeContentTitle={label}
            onPress={() => {
              if (!selected) onSelect(page);
            }}
            style={styles.tab}>
            <View style={styles.icon}>
              <SymbolView name={icon} tintColor={color} size={sizes.tabIcon} />
            </View>
            {/* Labels grow with Dynamic Type, but only so far (not switched off). */}
            <Text
              style={[typography.tab, { color }]}
              maxFontSizeMultiplier={fontScale.compactMax}
              numberOfLines={1}>
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const useStyles = themed(({ colors }) =>
  StyleSheet.create({
    bar: {
      flexDirection: 'row',
      backgroundColor: colors.surface,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
    },
    tab: { flex: 1, alignItems: 'center', paddingTop: spacing.xxs },
    icon: { height: spacing.xl, justifyContent: 'center' },
    // As wide as a tab, with the pill in its middle, level with the icons.
    slot: { position: 'absolute', left: 0, top: spacing.xxs, alignItems: 'center' },
    pill: {
      width: sizes.tabPill,
      height: spacing.xl,
      ...rounded('pill'),
      backgroundColor: colors.primarySoft,
    },
  }),
);
