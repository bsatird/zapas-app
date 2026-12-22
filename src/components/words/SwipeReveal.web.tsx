// The web version of ./SwipeReveal.tsx. A swipe action always lies under its row, and a browser lets
// its colour through at the rounded edges: thin green and coral lines on every card. An action is
// seen only while the row is moved off it.
import { StyleSheet } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';

import type { SwipeRevealProps } from './SwipeReveal';

export function SwipeReveal({ translation, side, children }: SwipeRevealProps) {
  const shown = useAnimatedStyle(() => ({
    opacity: (side === 'left' ? translation.value > 0 : translation.value < 0) ? 1 : 0,
  }));
  return <Animated.View style={[styles.action, shown]}>{children}</Animated.View>;
}

// A row, so that the action inside is stretched to the height of the card.
const styles = StyleSheet.create({ action: { flexDirection: 'row' } });
