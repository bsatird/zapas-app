// The end of a page drag, checked without Reanimated's native part.
import type { WithSpringConfig } from 'react-native-reanimated';

import { motion } from './index';
import { pageSpring, settlePage, springTo, stableSpring } from './motion';
import { reducedMotion } from './reducedMotion';

jest.mock('react-native-reanimated', () => ({
  ReduceMotion: { System: 'system', Always: 'always', Never: 'never' },
  withSpring: (value: number, config: WithSpringConfig, done?: () => void) => ({ value, config, done }),
}));

const setReduced = (reduced: boolean) => reducedMotion.setState({ reduced });
afterEach(() => setReduced(false));

test('the page spring is the gentle one and never passes its target', () => {
  setReduced(false);
  expect(pageSpring()).toEqual({ ...motion.spring.gentle, overshootClamping: true, reduceMotion: 'never' });
});

test('it is one object until "Reduce Motion" changes, and then ends at once', () => {
  setReduced(false);
  const moving = pageSpring();
  expect(pageSpring()).toBe(moving);
  setReduced(true);
  const still = pageSpring();
  expect(still.reduceMotion).toBe('always');
  expect(pageSpring()).toBe(still);
  setReduced(false);
  expect(pageSpring()).toBe(moving);
});

test('settlePage goes to the page with the speed of the drag and leaves the config as it was', () => {
  const config = pageSpring();
  expect(settlePage(2, 1.5, config)).toEqual({ value: 2, config: { ...config, velocity: 1.5 } });
  expect(config).not.toHaveProperty('velocity');
});

test('settlePage tells when the page has come to rest', () => {
  const done = jest.fn();
  expect(settlePage(1, 0, pageSpring(), done)).toMatchObject({ value: 1, done });
});

test('springTo moves any other value of a gesture with a spring taken in JS', () => {
  const config = stableSpring('press');
  expect(springTo(1, config)).toEqual({ value: 1, config });
});
