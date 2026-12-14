// The state behind ./reducedMotion.ts, without Reanimated so that it runs in tests.
import { createStore } from 'zustand/vanilla';

export type ReducedMotionSource = {
  isReduceMotionEnabled(): Promise<boolean>;
  addEventListener(event: 'reduceMotionChanged', listener: (on: boolean) => void): unknown;
};

/** null until the system has answered; then the current setting. */
export function createReducedMotion(source: ReducedMotionSource) {
  const store = createStore<{ reduced: boolean | null }>()(() => ({ reduced: null }));
  const set = (reduced: boolean) => store.setState({ reduced });
  source.addEventListener('reduceMotionChanged', set);
  source.isReduceMotionEnabled().then(
    // An event that came first is newer than this answer.
    (reduced) => store.getState().reduced === null && set(reduced),
    () => undefined,
  );
  return store;
}

/** Reanimated's ReduceMotion values: until the system answers, its own launch-time reading. */
export function modeFor(reduced: boolean | null): 'system' | 'always' | 'never' {
  if (reduced === null) return 'system';
  return reduced ? 'always' : 'never';
}
