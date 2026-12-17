// Reanimated side of the motion tokens. Every animation in the app is built here, at the moment
// it is needed, with the current "Reduce Motion" mode (./reducedMotion.ts): with the setting on,
// it ends at its final value at once, also after a change made while the app runs. Components
// that move without Reanimated check useReducedMotion() themselves.
import {
  FadeIn,
  FadeInDown,
  FadeInRight,
  FadeOut,
  FadeOutDown,
  FadeOutLeft,
  LinearTransition,
  SlideInDown,
  withSpring,
  ZoomIn,
  type WithSpringConfig,
  type WithTimingConfig,
} from 'react-native-reanimated';

import { motion } from './index';
import { reduceMotionMode } from './reducedMotion';

export { useReducedMotion } from './reducedMotion';

type SpringName = keyof typeof motion.spring;

export const spring = (name: SpringName): WithSpringConfig => ({
  ...motion.spring[name],
  reduceMotion: reduceMotionMode(),
});

const kept = new Map<string, WithSpringConfig>();

/** The same object until "Reduce Motion" changes, for a prop that rebuilds things when it is new. */
export const stableSpring = (name: SpringName): WithSpringConfig => {
  const key = `${name} ${reduceMotionMode()}`;
  const config = kept.get(key) ?? spring(name);
  kept.set(key, config);
  return config;
};

/**
 * Pages and the tab thumb coming to rest after a drag: never past the target, where the edge of
 * another page would show. One object until "Reduce Motion" changes, so gestures are not rebuilt.
 */
export const pageSpring = (): WithSpringConfig => {
  const key = `page ${reduceMotionMode()}`;
  const config = kept.get(key) ?? { ...spring('gentle'), overshootClamping: true };
  kept.set(key, config);
  return config;
};

/**
 * For a gesture on the UI thread, where the functions above cannot run: take `pageSpring()` while
 * rendering and pass it in. `velocity` is in pages per second (pageVelocity); `done` is a worklet
 * called at the end, with false when something else has moved the page meanwhile.
 */
export function settlePage(
  page: number,
  velocity: number,
  config: WithSpringConfig,
  done?: (finished?: boolean) => void,
) {
  'worklet';
  return withSpring(page, { ...config, velocity }, done);
}

/** The same for any other value of a gesture: the config is taken in JS with stableSpring(). */
export function springTo(value: number, config: WithSpringConfig) {
  'worklet';
  return withSpring(value, config);
}

export const timing = (duration: number): WithTimingConfig => ({ duration, reduceMotion: reduceMotionMode() });

const sp = (name: SpringName) => motion.spring[name];

// Factories, not shared instances: Reanimated builders change in place when chained.
export const enter = {
  /** A new exercise comes in from the right. */
  exercise: () =>
    FadeInRight.springify(sp('gentle').duration).dampingRatio(sp('gentle').dampingRatio).reduceMotion(reduceMotionMode()),
  /** The feedback panel rises from the bottom edge: quick, with the gentle spring's damping. */
  panel: () =>
    SlideInDown.springify(motion.duration.base).dampingRatio(sp('gentle').dampingRatio).reduceMotion(reduceMotionMode()),
  /** A mark that confirms something: the tick on a right answer, the summary medal. */
  pop: (delay = 0) =>
    ZoomIn.springify(sp('playful').duration)
      .dampingRatio(sp('playful').dampingRatio)
      .delay(delay)
      .reduceMotion(reduceMotionMode()),
  /** A summary part rising into place. */
  rise: (delay = 0) =>
    FadeInDown.springify(sp('gentle').duration)
      .dampingRatio(sp('gentle').dampingRatio)
      .delay(delay)
      .reduceMotion(reduceMotionMode()),
  fade: () => FadeIn.duration(motion.duration.fast).reduceMotion(reduceMotionMode()),
};

export const exit = {
  /** The answered exercise leaves to the left, quickly, so the new one has the stage. */
  exercise: () => FadeOutLeft.duration(motion.duration.fast).reduceMotion(reduceMotionMode()),
  panel: () => FadeOutDown.duration(motion.duration.fast).reduceMotion(reduceMotionMode()),
  fade: () => FadeOut.duration(motion.duration.fast).reduceMotion(reduceMotionMode()),
};

/** Siblings sliding to their new places: tiles, the progress fill. */
export const settle = () =>
  LinearTransition.springify(sp('gentle').duration).dampingRatio(sp('gentle').dampingRatio).reduceMotion(reduceMotionMode());
