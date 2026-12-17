import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { tabWeight, thumbScale } from '../navigation/pager';
import { motion, rounded, sizes, spacing } from '../theme';
import { spring } from '../theme/motion';
import { themed } from '../theme/useTheme';
import { PressZone } from './navigation/PressZone';
import type { Pill } from './navigation/usePillDrag';

/** The padding of the track and the gap between its tabs. */
export const TRACK_PAD = spacing.xs;
const PAD = TRACK_PAD;

/** The thumb that a finger may drag: usePillDrag() gives its place, the track tells its width. */
export type TabsDrag = { pill: Pill; onWidth: (width: number) => void };

type Props<T extends string> = {
  tabs: readonly T[];
  active: T;
  onSelect: (tab: T) => void;
  label: (tab: T) => string; // for VoiceOver
  renderTab: (tab: T, selected: boolean) => ReactNode;
  drag?: TabsDrag;
};

/** Only presses move it: the first measurement puts it in place, a tab change slides it. */
function SpringThumb({ index, tabWidth }: { index: number; tabWidth: number }) {
  const styles = useStyles();
  const offset = useSharedValue(0);
  const placed = useRef(false);
  useEffect(() => {
    const target = index * (tabWidth + PAD);
    offset.value = placed.current ? withSpring(target, spring('gentle')) : target;
    placed.current = true;
  }, [index, tabWidth, offset]);
  const thumb = useAnimatedStyle(() => ({ width: tabWidth, transform: [{ translateX: offset.value }] }));
  return <Animated.View style={[styles.thumb, thumb]} />;
}

/** Under a finger, or sliding after a press: one position on the UI thread, as on the bottom bar. */
function DragThumb({ pill: { position, slide, held, reduced }, tabWidth }: { pill: Pill; tabWidth: number }) {
  const styles = useStyles();
  const thumb = useAnimatedStyle(() => ({
    width: tabWidth,
    transform: [
      { translateX: (position.value + slide.value) * (tabWidth + PAD) },
      { scale: thumbScale(held.value, motion.lift, reduced) },
    ],
  }));
  return <Animated.View style={[styles.thumb, thumb]} />;
}

type FaceProps = { pill: Pill; index: number; count: number; on: boolean; children: ReactNode };

/** A tab drawn lit or not; the thumb under a finger shows one of the two, never half way. */
function Face({ pill, index, count, on, children }: FaceProps) {
  const styles = useStyles();
  const { lit } = pill;
  const visible = useAnimatedStyle(() => {
    const weight = tabWeight(index, lit.value, count);
    return { opacity: on ? weight : 1 - weight };
  });
  return <Animated.View style={[styles.face, on && StyleSheet.absoluteFill, visible]}>{children}</Animated.View>;
}

/** Tabs on a sunken track; the white thumb under the active one slides, or follows a finger. */
export function SlidingTabs<T extends string>({ tabs, active, onSelect, label, renderTab, drag }: Props<T>) {
  const styles = useStyles();
  const [width, setWidth] = useState(0);
  const tabWidth = width > 0 ? (width - PAD * 2 - PAD * (tabs.length - 1)) / tabs.length : 0;
  const index = tabs.indexOf(active);

  const track = (
    <PressZone
      style={styles.track}
      accessibilityRole="tablist"
      onLayout={(event) => {
        setWidth(event.nativeEvent.layout.width);
        drag?.onWidth(event.nativeEvent.layout.width);
      }}>
      {tabWidth > 0 &&
        (drag ? <DragThumb pill={drag.pill} tabWidth={tabWidth} /> : <SpringThumb index={index} tabWidth={tabWidth} />)}
      {tabs.map((tab, page) => (
        <Pressable
          key={tab}
          accessibilityRole="tab"
          accessibilityState={{ selected: tab === active }}
          accessibilityLabel={label(tab)}
          onPress={() => onSelect(tab)}
          style={styles.tab}>
          {drag ? (
            <>
              <Face pill={drag.pill} index={page} count={tabs.length} on={false}>
                {renderTab(tab, false)}
              </Face>
              <Face pill={drag.pill} index={page} count={tabs.length} on>
                {renderTab(tab, true)}
              </Face>
            </>
          ) : (
            renderTab(tab, tab === active)
          )}
        </Pressable>
      ))}
    </PressZone>
  );
  return drag ? <GestureDetector gesture={drag.pill.gesture}>{track}</GestureDetector> : track;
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
    face: { alignItems: 'center', justifyContent: 'center' },
  }),
);
