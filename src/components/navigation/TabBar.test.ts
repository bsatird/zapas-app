// The bar of the web version around the safe area (docs/18-pwa.md): the pill is dragged only above
// it, so the swipe of iOS between apps stays the system's.
import { act, createElement } from 'react';
import { StyleSheet } from 'react-native';
import { createRoot, type TestInstance } from 'test-renderer'; // comes with jest-expo

import { sizes, spacing } from '../../theme';
import { barExtras as web } from './barExtras.web';
import { TabBar } from './TabBar';
import type { Pill } from './usePillDrag';

let mockInset = 0;
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, left: 0, right: 0, bottom: mockInset }),
}));
// The web values stand in for the native ones.
jest.mock('./barExtras', () => ({ barExtras: { ...jest.requireActual('./barExtras.web').barExtras } }));
jest.mock('react-native-reanimated', () => {
  const { View } = jest.requireActual('react-native');
  return { __esModule: true, default: { View }, useAnimatedStyle: (style: () => object) => style() };
});
jest.mock('react-native-gesture-handler', () => ({
  GestureDetector: ({ children }: { children: unknown }) =>
    jest.requireActual('react').createElement('GestureArea', null, children),
}));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const shared = { get: () => 0 };
const pill = { position: shared, slide: shared, lit: shared, held: shared, reduced: false } as unknown as Pill;
const tabs = [{ name: 'words', label: 'W', icon: 'book' } as const];

const elements = (node: TestInstance): TestInstance[] =>
  node.children.filter((child): child is TestInstance => typeof child !== 'string');
const all = (node: TestInstance): TestInstance[] => [node, ...elements(node).flatMap(all)];
const style = (node: TestInstance) => StyleSheet.flatten(node.props.style) ?? {};

function draw(inset: number) {
  mockInset = inset;
  const root = createRoot();
  act(() => root.render(createElement(TabBar, { tabs, active: 0, pill, onSelect: () => undefined })));
  const nodes = all(root.container);
  const area = nodes.find((node) => node.type === 'GestureArea')!;
  const [track] = elements(area);
  const bar = nodes.find((node) => style(node).paddingBottom !== undefined)!;
  const drawn = {
    bar: style(bar),
    barHoldsArea: elements(bar).includes(area),
    track: style(track),
    slotTop: nodes.map(style).find((s) => s.position === 'absolute' && s.left === 0)!.top,
    faces: nodes.map(style).filter((s) => s.alignItems === 'center' && s.paddingTop !== undefined),
  };
  act(() => root.unmount());
  return drawn;
}

test('the web adds the two tokens, the iOS app none', () => {
  expect(web).toEqual({ gap: sizes.tabBarGap, grab: sizes.tabGrab });
  expect(jest.requireActual('./barExtras').barExtras).toEqual({ gap: 0, grab: 0 });
});

test('with a safe area the drag ends above it, and the gap; it reaches higher than the icons', () => {
  const { bar, barHoldsArea, track, slotTop, faces } = draw(34);
  expect(bar.paddingBottom).toBe(34 + sizes.tabBarGap);
  expect(barHoldsArea).toBe(true); // the padding is outside the gesture
  expect(track).toMatchObject({ height: sizes.tabBar + sizes.tabGrab });
  expect(track.paddingBottom).toBeUndefined();
  expect(slotTop).toBe(spacing.xxs + sizes.tabGrab);
  expect(faces.map((face) => face.paddingTop)).toEqual([spacing.xxs + sizes.tabGrab, spacing.xxs + sizes.tabGrab]);
});

test('without a safe area the bar is as it was', () => {
  const { bar, track, slotTop } = draw(0);
  expect(bar.paddingBottom).toBe(0);
  expect(track).toMatchObject({ height: sizes.tabBar });
  expect(slotTop).toBe(spacing.xxs);
});
