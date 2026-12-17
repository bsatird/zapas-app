import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { rounded, sizes, spacing } from '../theme';
import { spring } from '../theme/motion';
import { themed } from '../theme/useTheme';
import { PressZone } from './navigation/PressZone';

const PAD = spacing.xs;

type Props<T extends string> = {
  tabs: readonly T[];
  active: T;
  onSelect: (tab: T) => void;
  label: (tab: T) => string; // for VoiceOver
  renderTab: (tab: T, selected: boolean) => ReactNode;
};

/** Tabs on a sunken track; the white thumb under the active one slides on a spring. */
export function SlidingTabs<T extends string>({ tabs, active, onSelect, label, renderTab }: Props<T>) {
  const styles = useStyles();
  const [width, setWidth] = useState(0);
  const tabWidth = width > 0 ? (width - PAD * 2 - PAD * (tabs.length - 1)) / tabs.length : 0;
  const index = tabs.indexOf(active);
  const offset = useSharedValue(0);
  const placed = useRef(false);

  // The first measurement puts the thumb in place; only a tab change slides it.
  useEffect(() => {
    if (tabWidth === 0) return;
    const target = index * (tabWidth + PAD);
    offset.value = placed.current ? withSpring(target, spring('gentle')) : target;
    placed.current = true;
  }, [index, tabWidth, offset]);

  const thumb = useAnimatedStyle(() => ({ width: tabWidth, transform: [{ translateX: offset.value }] }));

  return (
    <PressZone
      style={styles.track}
      accessibilityRole="tablist"
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
      {tabWidth > 0 && <Animated.View style={[styles.thumb, thumb]} />}
      {tabs.map((tab) => (
        <Pressable
          key={tab}
          accessibilityRole="tab"
          accessibilityState={{ selected: tab === active }}
          accessibilityLabel={label(tab)}
          onPress={() => onSelect(tab)}
          style={styles.tab}>
          {renderTab(tab, tab === active)}
        </Pressable>
      ))}
    </PressZone>
  );
}

const useStyles = themed(({ colors, elevation }) =>
  StyleSheet.create({
    track: {
      flexDirection: 'row',
      padding: PAD,
      gap: PAD,
      ...rounded('lg'),
      backgroundColor: colors.surfaceSunken,
    },
    thumb: {
      position: 'absolute',
      top: PAD,
      bottom: PAD,
      left: PAD,
      ...rounded('md'),
      backgroundColor: colors.surface,
      ...elevation.card,
    },
    tab: {
      flex: 1,
      minHeight: sizes.button,
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: spacing.xs,
    },
  }),
);
