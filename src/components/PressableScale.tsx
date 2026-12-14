// A Pressable that answers touch: it sinks a little on a spring and comes back.
// With "Reduce Motion" on it only dims, so nothing changes size. Opacity belongs to this
// component (an animated style wins over a static one): pass `dimmed` instead of styling it.
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { motion, opacity } from '../theme';
import { spring, useReducedMotion } from '../theme/motion';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

type Props = Omit<PressableProps, 'style' | 'accessibilityRole' | 'accessibilityLabel'> & {
  // Required: VoiceOver must say what every pressable thing is and does (docs/10-accessibility.md).
  accessibilityRole: NonNullable<PressableProps['accessibilityRole']>;
  accessibilityLabel: string;
  style?: StyleProp<ViewStyle>;
  dimmed?: boolean;
  /** Off for a part of a larger card: shrinking only the inside looks broken, so it only dims. */
  scale?: boolean;
};

export function PressableScale({ style, onPressIn, onPressOut, dimmed = false, scale = true, ...rest }: Props) {
  const reduced = useReducedMotion();
  const pressed = useSharedValue(0);

  const animated = useAnimatedStyle(() => ({
    opacity: (dimmed ? opacity.disabled : 1) * (1 - (1 - opacity.pressedSoft) * pressed.value),
    transform: [{ scale: reduced || !scale ? 1 : 1 - (1 - motion.pressScale) * pressed.value }],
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
      style={[style, animated]}
    />
  );
}
