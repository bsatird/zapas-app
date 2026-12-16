// A Pressable that answers touch: it sinks a little on a spring and comes back.
// With "Reduce Motion" on it only dims, so nothing changes size. Opacity belongs to this
// component (an animated style wins over a static one): pass `dimmed` instead of styling it.
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, type SharedValue } from 'react-native-reanimated';

import { motion, opacity } from '../theme';
import { spring, useReducedMotion } from '../theme/motion';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

type Props = Omit<PressableProps, 'style' | 'children' | 'accessibilityRole' | 'accessibilityLabel'> & {
  // Required: VoiceOver must say what every pressable thing is and does (docs/10-accessibility.md).
  accessibilityRole: NonNullable<PressableProps['accessibilityRole']>;
  accessibilityLabel: string;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
  dimmed?: boolean;
  /** Off for a part of a larger card: shrinking only the inside looks broken, so it only dims. */
  scale?: boolean;
  /** The card under the content. It sinks instead of the whole: scaled text loses its sharpness. */
  surface?: ReactNode;
};

// A component of its own: list rows have no surface and must not pay for its animated style.
function Surface({ pressed, still, children }: { pressed: SharedValue<number>; still: boolean; children: ReactNode }) {
  const sunk = useAnimatedStyle(() => ({
    transform: [{ scale: still ? 1 : 1 - (1 - motion.pressScale) * pressed.value }],
  }));
  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, sunk]}>
      {children}
    </Animated.View>
  );
}

export function PressableScale({
  style,
  children,
  onPressIn,
  onPressOut,
  dimmed = false,
  scale = true,
  surface,
  ...rest
}: Props) {
  const reduced = useReducedMotion();
  const pressed = useSharedValue(0);
  const still = reduced || !scale;
  const layered = surface !== undefined;

  const animated = useAnimatedStyle(() => ({
    opacity: (dimmed ? opacity.disabled : 1) * (1 - (1 - opacity.pressedSoft) * pressed.value),
    transform: [{ scale: still || layered ? 1 : 1 - (1 - motion.pressScale) * pressed.value }],
  }));

  return (
    <AnimatedPressable
      {...rest}
      onPressIn={(event) => {
        pressed.value = withSpring(1, spring('press'));
        onPressIn?.(event);
      }}
      onPressOut={(event) => {
        pressed.value = withSpring(0, spring('press'));
        onPressOut?.(event);
      }}
      style={[style, animated]}>
      {layered && (
        <Surface pressed={pressed} still={still}>
          {surface}
        </Surface>
      )}
      {children}
    </AnimatedPressable>
  );
}
