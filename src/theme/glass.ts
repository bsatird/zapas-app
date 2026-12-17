// Liquid Glass of iOS 26 (expo-glass-effect, included in Expo Go). Where it is not there, or
// "Reduce Transparency" is on, components draw their plain colour instead: useGlass() says which.
import { isGlassEffectAPIAvailable, isLiquidGlassAvailable } from 'expo-glass-effect';
import { AccessibilityInfo } from 'react-native';
import { useStore } from 'zustand';

import { canUseGlass } from './glassState';
import { createReducedMotion } from './reducedMotionState';

// The same question about another setting: the first answer, then every change while the app runs.
const transparency = createReducedMotion({
  isReduceMotionEnabled: () => AccessibilityInfo.isReduceTransparencyEnabled(),
  addEventListener: (_, listener) => AccessibilityInfo.addEventListener('reduceTransparencyChanged', listener),
});

export function useGlass(): boolean {
  const reduced = useStore(transparency, (s) => s.reduced);
  return canUseGlass([isLiquidGlassAvailable, isGlassEffectAPIAvailable], reduced);
}
