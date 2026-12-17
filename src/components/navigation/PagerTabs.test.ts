// PagerTabs in the real expo-router, with stub screens: the order of mounting, what is hidden, when
// a tab reads its data. This is what breaks first if an SDK update changes the router inside.
import { router, Stack, type Href } from 'expo-router';
import { ExpoRoot } from 'expo-router/build/ExpoRoot';
import { inMemoryContext } from 'expo-router/build/testing-library/context-stubs';
import { act, createElement, useEffect } from 'react';
import { Dimensions, StyleSheet, Text } from 'react-native';
import { createRoot, type Root, type TestInstance } from 'test-renderer'; // comes with jest-expo
import { useStore } from 'zustand';
import { createStore } from 'zustand/vanilla';

import { motion } from '../../theme';
import { PagerTabs } from './PagerTabs';
import type { TabItem } from './TabBar';
import { useReadOnShow } from './useReadOnShow';

jest.mock('react-native-reanimated', () => {
  const { useState } = jest.requireActual('react');
  const { View } = jest.requireActual('react-native');
  return {
    __esModule: true,
    default: { View },
    ReduceMotion: { System: 'system', Always: 'always', Never: 'never' },
    useReducedMotion: () => false,
    useSharedValue: (initial: unknown) =>
      useState(() => {
        const shared = { value: initial, get: () => shared.value, set: (next: unknown) => void (shared.value = next) };
        return shared;
      })[0],
    useAnimatedStyle: (style: () => object) => style(),
    useAnimatedReaction: () => undefined,
    // An animation is at its end at once; that it has come to rest is told by rest().
    withSpring: (value: number, _: object, done?: (finished: boolean) => void) => {
      if (done) mockResting.push(done);
      return value;
    },
  };
});
// One thread: what is sent to the other one runs here and now.
jest.mock('react-native-worklets', () => ({
  scheduleOnRN: (task: (...args: unknown[]) => void, ...args: unknown[]) => task(...args),
  scheduleOnUI: (task: (...args: unknown[]) => void, ...args: unknown[]) => task(...args),
}));
// The gesture is what the bar asks for; the tests below move the finger by calling it.
jest.mock('react-native-gesture-handler', () => ({
  usePanGesture: (config: Pan) => {
    mockPan.renders += 1;
    return (mockPan.current = config);
  },
  GestureDetector: ({ children }: { children: unknown }) => children,
}));
type Finger = { x: number; velocityX: number; canceled: boolean };
type Pan = Record<'onActivate' | 'onUpdate' | 'onDeactivate', (event: Finger) => void>;
const mockPan: { current: Pan | null; renders: number } = { current: null, renders: 0 };
let mockResting: ((finished: boolean) => void)[] = [];
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const TABS: readonly TabItem[] = [
  { name: 'words', label: 'W', icon: 'book' },
  { name: 'test', label: 'T', icon: 'book' },
  { name: 'progress', label: 'P', icon: 'book' },
  { name: 'profile', label: 'U', icon: 'book' },
];

const WIDTH = Dimensions.get('window').width;

let log: string[] = [];
const read: Record<string, () => void> = Object.fromEntries(
  TABS.map(({ name }) => [name, () => void log.push(`read ${name}`)]),
);
const screen = (name: string) =>
  function Stub() {
    useEffect(() => {
      log.push(`mount ${name}`);
      return () => void log.push(`unmount ${name}`);
    }, []);
    useReadOnShow(read[name]);
    return createElement(Text, null, `screen ${name}`);
  };
const tick = { grab: () => void log.push('grab'), cross: () => void log.push('cross') };
const start = createStore(() => ({ settled: false }));
const settle = (settled: boolean) => start.setState({ settled });
function Layout() {
  const settled = useStore(start, (s) => s.settled);
  return createElement(PagerTabs, { tabs: TABS, settled, tick });
}

const context = inMemoryContext({
  _layout: () => createElement(Stack, { screenOptions: { headerShown: false } }),
  '(tabs)/_layout': Layout,
  ...Object.fromEntries(TABS.map(({ name }) => [`(tabs)/${name}`, screen(name)])),
  modal: () => null,
});

let root: Root;
let idle: (() => void)[] = [];
const flush = () => act(() => void jest.advanceTimersByTime(100));
/** One free moment of JS; returns what happened in it. */
const freeMoment = () => {
  const from = log.length;
  const tasks = idle;
  idle = [];
  act(() => tasks.forEach((task) => task()));
  flush();
  return log.slice(from);
};
const during = (task: () => void) => {
  const from = log.length;
  act(task);
  flush();
  return log.slice(from);
};

const find = (node: TestInstance, test: (props: Record<string, any>) => boolean): TestInstance[] => [
  ...(test(node.props) ? [node] : []),
  ...node.children.flatMap((child) => (typeof child === 'string' ? [] : find(child, test))),
];
/** What each mounted page is told: its place in the row, VoiceOver, touches, the native screen. */
const pages = () =>
  // The screens of the root Stack are hidden in the same way but always take touches.
  find(root.container, (p) => p['aria-hidden'] !== undefined && p.pointerEvents !== undefined).map((page) => {
    const [native] = find(page, (p) => p.activityState !== undefined);
    return {
      left: StyleSheet.flatten(page.props.style).left / WIDTH,
      hidden: page.props['aria-hidden'],
      touches: page.props.pointerEvents,
      screen: native.props.activityState,
    };
  });
/** Where the row of pages and the pill stand, in pages. */
const shifts = () =>
  find(root.container, (p) => StyleSheet.flatten(p.style)?.transform?.[0]?.translateX !== undefined).map(
    (view) => StyleSheet.flatten(view.props.style).transform[0].translateX,
  );
const open = (left: number) => ({ left, hidden: false, touches: 'auto', screen: 2 });
const near = (left: number) => ({ left, hidden: true, touches: 'none', screen: 1 });
const away = (left: number) => ({ left, hidden: true, touches: 'none', screen: 0 });
const selected = () => buttons().map((button) => button.props.accessibilityState.selected);
const press = (page: number) => during(() => buttons()[page].props.onClick({ preventDefault: () => undefined }));

/** The finger on the bar at the middle of a tab, or at a fraction between two. */
const finger = (page: number, velocityX = 0, canceled = false): Finger => ({
  x: ((page + 0.5) * WIDTH) / TABS.length,
  velocityX,
  canceled,
});
const grab = (page: number) => during(() => mockPan.current?.onActivate(finger(page)));
const drag = (page: number) => during(() => mockPan.current?.onUpdate(finger(page)));
const release = (page: number, velocityX = 0, canceled = false) =>
  during(() => mockPan.current?.onDeactivate(finger(page, velocityX, canceled)));
/** The pages and the pill have come to rest. */
const rest = () => {
  const done = mockResting;
  mockResting = [];
  return during(() => done.forEach((tell) => tell(true)));
};

const buttons = () => find(root.container, (p) => p.accessibilityLargeContentTitle !== undefined);

beforeEach(() => {
  jest.useFakeTimers();
  log = [];
  idle = [];
  mockResting = [];
  settle(false);
  Object.assign(globalThis, {
    requestIdleCallback: (task: () => void) => idle.push(task),
    cancelIdleCallback: () => undefined,
  });
  root = createRoot();
  act(() => root.render(createElement(ExpoRoot, { context, location: '/words' })));
  flush();
});
afterEach(() => {
  act(() => root.unmount());
  jest.useRealTimers();
});

test('only the open tab is mounted until its first screen is there, whatever free time JS has', () => {
  expect(log).toEqual(['mount words', 'read words']);
  expect(idle).toHaveLength(0);
  expect(pages()).toEqual([open(0)]);
});

test('then its neighbour is mounted in a free moment, reads its data and stays hidden', () => {
  expect(during(() => settle(true))).toEqual([]);
  expect(freeMoment()).toEqual(['mount test', 'read test']);
  expect(freeMoment()).toEqual([]); // «Слова» has one neighbour
  expect(pages()).toEqual([open(0), near(1)]);
  expect(selected()).toEqual([true, false, false, false]);
});

test('a press opens a tab, mounted or not, and it reads once; neighbours follow one at a time', () => {
  during(() => settle(true));
  freeMoment();
  expect(press(1)).toEqual(['read test']);
  expect(freeMoment()).toEqual(['mount progress', 'read progress']);
  expect(press(3)).toEqual(['mount profile', 'read profile']);
  expect(freeMoment()).toEqual([]);
  expect(selected()).toEqual([false, false, false, true]);
  expect(pages()).toEqual([away(0), away(1), near(2), open(3)]);
  expect(shifts()).toEqual([-3 * WIDTH, (3 * WIDTH) / TABS.length]);
});

test('visited tabs are never unmounted, and a return reads again', () => {
  during(() => settle(true));
  for (const page of [3, 0, 2, 1]) {
    press(page);
    freeMoment();
    freeMoment();
  }
  expect(press(0)).toEqual(['read words']);
  expect(log.filter((line) => line.startsWith('mount'))).toHaveLength(TABS.length);
  expect(log.filter((line) => line.startsWith('unmount'))).toEqual([]);
});

test('the page that is left stays on the screen until the row has moved', () => {
  during(() => settle(true));
  act(() => router.navigate('/profile' as Href));
  expect(pages()).toEqual([near(0), open(3)]);
  flush();
  expect(pages()).toEqual([away(0), open(3)]);
});

test('a press on the open tab does nothing', () => {
  expect(press(0)).toEqual([]);
  expect(selected()).toEqual([true, false, false, false]);
});

test('router.navigate opens a tab from code', () => {
  press(2);
  expect(during(() => router.navigate('/words' as Href))).toEqual(['read words']);
  expect(selected()).toEqual([true, false, false, false]);
  expect(shifts()).toEqual([-0, 0]);
});

test('closing a modal reads the open tab again and no other', () => {
  during(() => settle(true));
  press(1);
  freeMoment();
  freeMoment();
  expect(during(() => router.push('/modal' as Href))).toEqual([]);
  expect(during(() => router.back())).toEqual(['read test']);
});

describe('a drag of the pill', () => {
  beforeEach(() => {
    during(() => settle(true));
    freeMoment();
  });

  test('puts every page on the screen, mounts the missing ones, and opens nothing on the way', () => {
    expect(grab(0)).toEqual(['grab']);
    expect(freeMoment()).toEqual(['mount progress', 'read progress']);
    expect(freeMoment()).toEqual(['mount profile', 'read profile']);
    expect(drag(2)).toEqual(['cross']);
    expect(pages()).toEqual([open(0), near(1), near(2), near(3)]);
    expect(selected()).toEqual([true, false, false, false]);
  });

  test('renders nothing while the finger moves: pages and pill follow the same shared position', () => {
    grab(0);
    freeMoment();
    freeMoment();
    const before = mockPan.renders;
    drag(0.3);
    drag(0.45);
    drag(1);
    expect(mockPan.renders).toBe(before);
  });

  test('opens the tab at the moment of the release; pages are put away when the row is at rest', () => {
    grab(0);
    freeMoment();
    freeMoment();
    drag(2.8);
    expect(release(2.8)).toEqual(['read profile']);
    expect(selected()).toEqual([false, false, false, true]);
    expect(shifts()).toEqual([-3 * WIDTH, (3 * WIDTH) / TABS.length]);
    expect(pages()).toEqual([near(0), near(1), near(2), open(3)]);
    expect(rest()).toEqual([]);
    expect(pages()).toEqual([away(0), away(1), near(2), open(3)]);
  });

  test('a fling opens the next tab and is felt, though the finger has not reached it', () => {
    grab(0);
    expect(drag(0.2)).toEqual([]);
    expect(release(0.2, motion.fling)).toEqual(['cross', 'read test']);
  });

  test('back to the open tab: nothing is opened or read again', () => {
    grab(0);
    drag(0.3);
    expect(release(0.3)).toEqual([]);
    expect(shifts()).toEqual([-0, 0]);
    rest();
    expect(selected()).toEqual([true, false, false, false]);
    expect(pages()).toEqual([open(0), near(1)]);
  });

  test('a gesture the system has cancelled leaves the open tab open', () => {
    grab(0);
    freeMoment();
    drag(2);
    expect(release(2, 0, true)).toEqual([]);
    expect(selected()).toEqual([true, false, false, false]);
    expect(shifts()).toEqual([-0, 0]);
  });

  test('a press while the pages still come to rest opens its tab and puts the others away', () => {
    grab(0);
    freeMoment();
    freeMoment();
    drag(1);
    release(1);
    expect(press(3)).toEqual(['read profile']);
    expect(shifts()).toEqual([-3 * WIDTH, (3 * WIDTH) / TABS.length]);
    expect(pages()).toEqual([away(0), away(1), near(2), open(3)]);
  });

  test('a press after a drag jumps as before', () => {
    grab(0);
    drag(1);
    release(1);
    rest();
    expect(press(0)).toEqual(['read words']);
    expect(shifts()).toEqual([-0, 0]);
    expect(press(1)).toEqual(['read test']);
    expect(shifts()).toEqual([-WIDTH, WIDTH / TABS.length]);
  });
});
