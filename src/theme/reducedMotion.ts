// iOS "Reduce Motion", followed while the app runs. Reanimated reads the setting only at
// launch (its useReducedMotion and ReduceMotion.System), so animations built in ./motion.ts ask
// here instead: a change in Settings applies to the next animation without a restart.
import { AccessibilityInfo } from 'react-native';
import { ReduceMotion, useReducedMotion as useReducedMotionAtLaunch } from 'react-native-reanimated';
import { useStore } from 'zustand';

import { createReducedMotion, modeFor } from './reducedMotionState';

export const reducedMotion = createReducedMotion(AccessibilityInfo);

const MODES = { system: ReduceMotion.System, always: ReduceMotion.Always, never: ReduceMotion.Never };

/** The mode for an animation built now. */
export const reduceMotionMode = (): ReduceMotion => MODES[modeFor(reducedMotion.getState().reduced)];

/** For movement outside Reanimated (press scale, counting numbers); re-renders on a change. */
export function useReducedMotion(): boolean {
  const reduced = useStore(reducedMotion, (s) => s.reduced);
  const atLaunch = useReducedMotionAtLaunch();
  return reduced ?? atLaunch;
}
