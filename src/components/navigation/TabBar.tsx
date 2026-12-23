// The bottom bar: four tabs and a pill behind the icon of the open one (docs/16-stage-12.md). The
// pill may be dragged along the bar (./usePillDrag.ts). It stays off the labels: `primary` text
// needs the plain surface for its contrast.
import { GlassView } from 'expo-glass-effect';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';

import { tabWeight, thumbScale } from '../../navigation/pager';
import { fontScale, motion, rounded, sizes, spacing, typography } from '../../theme';
import { useGlass } from '../../theme/glass';
import { themed, useTheme } from '../../theme/useTheme';
import { AppIcon, type IconName } from '../AppIcon';
import { useBarSpace } from './useBarSpace';
import type { Pill } from './usePillDrag';

export type TabItem = {
  name: string; // of the route
  label: string;
  icon: IconName;
  /** The page has swipes of its own: it is dragged only by the strip at its right edge. */
  dragFromEdge?: boolean;
};

type Props = {
  tabs: readonly TabItem[];
  active: number;
  pill: Pill;
  onSelect: (page: number) => void;
};

/** The background only: icons and labels lie above it and are never scaled, so they stay sharp. */
function PillView({ pill: { position, slide, held, reduced }, tabWidth, top }: { pill: Pill; tabWidth: number; top: number }) {
  const styles = useStyles();
  const { scheme, colors } = useTheme();
  const glass = useGlass();
  const place = useAnimatedStyle(() => ({
    transform: [{ translateX: (position.value + slide.value) * tabWidth }],
  }));
  const size = useAnimatedStyle(() => ({ transform: [{ scale: thumbScale(held.value, motion.lift, reduced) }] }));
  // The shadow is a view of its own: glass must not be inside anything transparent.
  const shadow = useAnimatedStyle(() => ({ opacity: held.value }));
  return (
    <Animated.View pointerEvents="none" style={[styles.slot, { top, width: tabWidth }, place]}>
      <Animated.View style={[styles.pill, size]}>
        <Animated.View style={[styles.fill, styles.shadow, shadow]} />
        {glass ? (
          <GlassView
            glassEffectStyle="regular"
            tintColor={colors.primarySoft}
            colorScheme={scheme}
            style={[styles.fill, styles.glass]}
          />
        ) : (
          <View style={[styles.fill, styles.plain]} />
        )}
      </Animated.View>
    </Animated.View>
  );
}

type FaceProps = { tab: TabItem; page: number; count: number; lit: Pill['lit']; on: boolean; top: number };

/**
 * An icon and a label in one colour. Every tab has two, lit and not, and shows one of them: the
 * change is made on the UI thread, under the finger, and never half way.
 */
function Face({ tab: { label, icon }, page, count, lit, on, top }: FaceProps) {
  const styles = useStyles();
  const { colors } = useTheme();
  const color = on ? colors.primary : colors.textMuted;
  const visible = useAnimatedStyle(() => {
    const weight = tabWeight(page, lit.value, count);
    return { opacity: on ? weight : 1 - weight };
  });
  return (
    <Animated.View style={[styles.face, { paddingTop: top }, on && StyleSheet.absoluteFill, visible]}>
      <View style={styles.icon}>
        <AppIcon name={icon} tintColor={color} size={sizes.tabIcon} />
      </View>
      {/* Labels grow with Dynamic Type, but only so far (not switched off). */}
      <Text style={[typography.tab, { color }]} maxFontSizeMultiplier={fontScale.compactMax} numberOfLines={1}>
        {label}
      </Text>
    </Animated.View>
  );
}

export function TabBar({ tabs, active, pill, onSelect }: Props) {
  const styles = useStyles();
  const { above, below, track } = useBarSpace();
  const { width } = useWindowDimensions();
  const top = spacing.xxs + above; // of the icon and the pill

  return (
    <View accessibilityRole="tablist" style={[styles.bar, { paddingBottom: below }]}>
      {/* The gesture ends above the safe area: there a swipe switches between apps. */}
      <GestureDetector gesture={pill.gesture}>
        <View collapsable={false} style={[styles.track, { height: track }]}>
          <PillView pill={pill} tabWidth={width / tabs.length} top={top} />
          {tabs.map((tab, page) => {
            const selected = page === active;
            const face = { tab, page, count: tabs.length, lit: pill.lit, top };
            return (
              <Pressable
                key={tab.name}
                // VoiceOver on iOS has no trait for a tab: a button that is "selected", as the system
                // bar. It changes when a tab opens, and not while the pill passes by.
                accessibilityRole="button"
                accessibilityState={{ selected }}
                accessibilityLabel={tab.label}
                // The bar keeps its height, so a long press shows the tab large, as in the system bar.
                accessibilityShowsLargeContentViewer
                accessibilityLargeContentTitle={tab.label}
                onPress={() => {
                  if (!selected) onSelect(page);
                }}
                style={styles.tab}>
                <Face {...face} on={false} />
                <Face {...face} on />
              </Pressable>
            );
          })}
        </View>
      </GestureDetector>
    </View>
  );
}

const useStyles = themed(({ colors, elevation }) =>
  StyleSheet.create({
    bar: {
      backgroundColor: colors.surface,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
    },
    track: { flexDirection: 'row' },
    tab: { flex: 1 },
    face: { alignItems: 'center' },
    icon: { height: spacing.xl, justifyContent: 'center' },
    // As wide as a tab, with the pill in its middle, level with the icons.
    slot: { position: 'absolute', left: 0, alignItems: 'center' },
    // It grows upwards: the lower edge, next to the label, stays.
    pill: { width: sizes.tabPill, height: spacing.xl, transformOrigin: 'bottom' },
    fill: { ...StyleSheet.absoluteFill, ...rounded('pill') },
    plain: { backgroundColor: colors.primarySoft },
    // The native glass takes its corner as it is, without fitting it to the height.
    glass: { borderRadius: spacing.xl / 2 },
    shadow: elevation.card,
  }),
);
