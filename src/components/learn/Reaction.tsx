// A right answer swells a little and springs back; a wrong one gets a nudge that settles in a
// fading shake. With "Reduce Motion" on, both stay still (see src/theme/motion.ts); colour,
// icon and text carry the meaning anyway.
import { useEffect, type ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';

import { motion } from '../../theme';
import { spring, timing } from '../../theme/motion';

// `again`: a new value repeats the same reaction (the same synonym typed twice).
type Props = { kind: 'right' | 'wrong' | null; again?: number; children?: ReactNode; style?: StyleProp<ViewStyle> };

export function Reaction({ kind, again, children, style }: Props) {
  const scale = useSharedValue(1);
  const shift = useSharedValue(0);

  useEffect(() => {
    if (kind === 'right') {
      scale.value = withSequence(withTiming(motion.pulse, timing(motion.duration.fast)), withSpring(1, spring('playful')));
    } else if (kind === 'wrong') {
      shift.value = withSequence(withTiming(motion.shake, timing(motion.duration.fast / 2)), withSpring(0, spring('shake')));
    }
  }, [kind, again, scale, shift]);

  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }, { translateX: shift.value }] }));
  return <Animated.View style={[style, animated]}>{children}</Animated.View>;
}
