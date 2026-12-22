import type { ReactNode } from 'react';
import type { SharedValue } from 'react-native-reanimated';

export type SwipeRevealProps = {
  translation: SharedValue<number>; // of the row
  side: 'left' | 'right'; // where the action lies under the row
  children: ReactNode;
};

/** On iOS the row covers its swipe actions to the pixel; the web needs help (./SwipeReveal.web.tsx). */
export function SwipeReveal({ children }: SwipeRevealProps) {
  return children;
}
