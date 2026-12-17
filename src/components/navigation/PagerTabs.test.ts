// PagerTabs in the real expo-router, with stub screens: the order of mounting, what is hidden, when
// a tab reads its data. This is what breaks first if an SDK update changes the router inside.
import { router, Stack, type Href } from 'expo-router';
import { ExpoRoot } from 'expo-router/build/ExpoRoot';
import { inMemoryContext } from 'expo-router/build/testing-library/context-stubs';
import { act, createElement, Fragment, useEffect } from 'react';
import { Dimensions, Keyboard, StyleSheet, Text } from 'react-native';
import { createRoot, type Root, type TestInstance } from 'test-renderer'; // comes with jest-expo
import { useStore } from 'zustand';
import { createStore } from 'zustand/vanilla';

import { motion, sizes, spacing } from '../../theme';
import { PagerTabs } from './PagerTabs';
import { PressZone } from './PressZone';
import type { TabItem } from './TabBar';
import { useDrags } from './usePillDrag';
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
    useAnimatedRef: () =>
      useState(() => {
        const ref = (view: unknown) => void (ref.current = view);
        ref.current = null as unknown;
        return ref;
      })[0],
    // There is no layout here: a test says where a view stands, by its testID; the row has none.
    measure: ({ current }: { current: { props?: { testID?: string } } | null }) =>
      current && (mockBoxes[current.props?.testID ?? 'row'] ?? null),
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
  usePanGesture: (config: Pan | Screen) => {
    mockPan.renders += 1;
    return 'onTouchesDown' in config ? (mockScreen.current = config) : (mockPan.current = config);
  },
  GestureStateManager: { fail: (tag: number) => void mockFailed.push(tag) },
  GestureDetector: ({ children }: { children: unknown }) => children,
}));
type Finger = { x: number; velocityX: number; canceled: boolean };
type Pan = Record<'onActivate' | 'onUpdate' | 'onDeactivate', (event: Finger) => void>;
const mockPan: { current: Pan | null; renders: number } = { current: null, renders: 0 };
type Swipe = { translationX: number; velocityX: number; canceled: boolean };
type Touch = { handlerTag: number; numberOfTouches: number; changedTouches: { x: number; y: number }[] };
type Screen = Record<'onActivate' | 'onUpdate' | 'onDeactivate', (event: Swipe) => void> & {
  onTouchesDown: (event: Touch) => void;
  activeOffsetX: [number, number];
  failOffsetY: [number, number];
  hitSlop: unknown;
};
const mockScreen: { current: Screen | null } = { current: null };
let mockFailed: number[] = [];
let mockBoxes: Record<string, { pageX: number; pageY: number; width: number; height: number }> = {};
let mockResting: ((finished: boolean) => void)[] = [];
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const TABS: readonly TabItem[] = [
  { name: 'words', label: 'W', icon: 'book', dragFromEdge: true },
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
    inner[name] = useDrags();
    const withZone = useStore(start, (s) => s.zones);
    return createElement(
      Fragment,
      null,
      createElement(Text, null, `screen ${name}`),
      withZone && createElement(PressZone, { testID: `zone ${name}` }),
    );
  };
const tick = { grab: () => void log.push('grab'), cross: () => void log.push('cross') };
/** What a drag inside each page (the switch of «Слова») is given. */
const inner: Record<string, ReturnType<typeof useDrags>> = {};
const start = createStore(() => ({ settled: false, zones: true }));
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
  mockFailed = [];
  mockBoxes = {};
  start.setState({ settled: false, zones: true });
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

describe('a drag of the screen', () => {
  /** The finger is `pages` to the right of where the drag began; to the left is negative. */
  const swipe = (pages = 0, velocityX = 0, canceled = false): Swipe => ({
    translationX: pages * WIDTH,
    velocityX,
    canceled,
  });
  const take = () => during(() => mockScreen.current?.onActivate(swipe()));
  const move = (pages: number) => during(() => mockScreen.current?.onUpdate(swipe(pages)));
  const letGo = (pages: number, velocityX = 0, canceled = false) =>
    during(() => mockScreen.current?.onDeactivate(swipe(pages, velocityX, canceled)));
  /** A finger comes down on the screen; tells whether the gesture may go on. */
  const touch = (x: number, y: number, numberOfTouches = 1) => {
    mockFailed = [];
    during(() => mockScreen.current?.onTouchesDown({ handlerTag: 7, numberOfTouches, changedTouches: [{ x, y }] }));
    return mockFailed.length === 0;
  };
  const at = (position: number) => [-position * WIDTH, (position * WIDTH) / TABS.length];
  /** The open tab with both its neighbours mounted and everything at rest. */
  const on = (page: number) => {
    press(page);
    freeMoment();
    freeMoment();
    rest();
  };

  beforeEach(() => {
    during(() => settle(true));
    freeMoment();
  });

  test('moves the pages and the pill together, with no render and nothing opened on the way', () => {
    on(1);
    const before = mockPan.renders;
    expect(take()).toEqual(['grab']);
    expect(move(-0.25)).toEqual([]);
    expect(shifts()).toEqual(at(1)); // the styles of this mock are computed when React renders
    expect(mockPan.renders).toBe(before);
    during(() => start.setState({ settled: false }));
    expect(shifts()).toEqual(at(1.25));
    expect(selected()).toEqual([false, true, false, false]);
  });

  test('mounts nothing more and attaches no far page: it goes to a neighbour at most', () => {
    take();
    move(-0.4);
    expect(freeMoment()).toEqual([]);
    expect(pages()).toEqual([open(0), near(1)]);
  });

  test('to the left is the next tab, opened at the moment of the release', () => {
    on(1);
    take();
    expect(move(-0.6)).toEqual(['cross']);
    expect(letGo(-0.6)).toEqual(['read progress']);
    expect(selected()).toEqual([false, false, true, false]);
    expect(shifts()).toEqual(at(2));
  });

  test('to the right is the previous tab', () => {
    on(1);
    take();
    expect(move(0.6)).toEqual(['cross']);
    expect(letGo(0.6)).toEqual(['read words']);
    expect(selected()).toEqual([true, false, false, false]);
  });

  test('less than half of the way goes back, and nothing is read', () => {
    on(1);
    take();
    move(-0.4);
    expect(letGo(-0.4)).toEqual([]);
    expect(shifts()).toEqual(at(1));
    expect(selected()).toEqual([false, true, false, false]);
  });

  test('one drag opens one tab, however far and fast the finger went', () => {
    on(1);
    take();
    move(-3);
    expect(letGo(-3, -4 * motion.fling)).toEqual(['read progress']);
    expect(selected()).toEqual([false, false, true, false]);
  });

  test('a fling opens the neighbour after a short way and is felt', () => {
    on(1);
    take();
    move(-0.1);
    expect(letGo(-0.1, -motion.fling)).toEqual(['cross', 'read progress']);
  });

  test.each([
    ['first', 0, 0.8, motion.fling],
    ['last', 3, -0.8, -motion.fling],
  ])('the %s page has nothing beyond it: it stays in place', (_, page, pages, velocity) => {
    on(page);
    take();
    expect(move(pages)).toEqual([]);
    during(() => start.setState({ settled: false }));
    expect(shifts()).toEqual(at(page).map((x) => expect.closeTo(x)));
    expect(letGo(pages, velocity)).toEqual([]);
    expect(selected()[page]).toBe(true);
  });

  test('a gesture the system has cancelled leaves the open tab open', () => {
    on(1);
    take();
    move(-0.9);
    expect(letGo(-0.9, 0, true)).toEqual([]);
    expect(selected()).toEqual([false, true, false, false]);
    expect(shifts()).toEqual(at(1));
  });

  test('puts the keyboard away', () => {
    const dismiss = jest.spyOn(Keyboard, 'dismiss');
    take();
    expect(dismiss).toHaveBeenCalledTimes(1);
    dismiss.mockRestore();
  });

  test('waits for a clear way to the side and gives up on a vertical one', () => {
    expect(mockScreen.current).toMatchObject({
      activeOffsetX: [-sizes.swipeStart, sizes.swipeStart],
      failOffsetY: [-spacing.md, spacing.md],
    });
  });

  test('«Слова» gives only the strip at its right edge, the other tabs the whole page', () => {
    expect(mockScreen.current?.hitSlop).toEqual({ right: 0, width: sizes.edgeDrag });
    for (const page of [1, 2, 3]) {
      press(page);
      expect(mockScreen.current?.hitSlop).toBeNull();
    }
    press(0);
    expect(mockScreen.current?.hitSlop).toEqual({ right: 0, width: sizes.edgeDrag });
  });

  describe('on a control', () => {
    beforeEach(() => {
      on(1);
      mockBoxes = {
        row: { pageX: -WIDTH, pageY: 0, width: 4 * WIDTH, height: 600 },
        'zone test': { pageX: 200, pageY: 100, width: 50, height: 30 },
        'zone words': { pageX: -WIDTH, pageY: 0, width: 3 * WIDTH, height: 600 },
      };
    });

    test('does not begin, so the control keeps its touch; beside it, it does', () => {
      expect(touch(210, 110)).toBe(false);
      expect(touch(100, 110)).toBe(true);
    });

    test('a control that has gone is no obstacle', () => {
      during(() => start.setState({ zones: false }));
      expect(touch(210, 110)).toBe(true);
    });

    test('a second finger there does not stop a drag', () => {
      touch(100, 110);
      take();
      expect(touch(210, 110, 2)).toBe(true);
    });
  });

  describe('with another finger on the pill', () => {
    test('does not begin', () => {
      grab(0);
      expect(touch(100, 100)).toBe(false);
    });

    test('whoever was first moves the pages, the other is not heard', () => {
      on(1);
      take();
      move(-0.6);
      expect(grab(3)).toEqual([]);
      expect(drag(3)).toEqual([]);
      expect(release(3)).toEqual([]);
      expect(letGo(-0.6)).toEqual(['read progress']);
    });
  });

  describe('with a finger on a pill inside the page (the switch of «Слова»)', () => {
    test('every page has the lock and the tap of the tabs', () => {
      freeMoment();
      expect(inner.words.tick).toBe(tick);
      expect(inner.test.lock).toBe(inner.words.lock);
    });

    test('the screen and the pill of the bar do not begin while it holds the lock', () => {
      inner.words.lock.set(true);
      expect(touch(100, 100)).toBe(false);
      expect(take()).toEqual([]);
      expect(grab(1)).toEqual([]);
      expect(release(1)).toEqual([]);
      inner.words.lock.set(false);
      expect(grab(1)).toContain('grab');
    });

    test('a drag of the screen holds the lock, so that pill does not begin', () => {
      take();
      expect(inner.words.lock.get()).toBe(true);
      letGo(0);
      expect(inner.words.lock.get()).toBe(false);
      grab(1);
      expect(inner.words.lock.get()).toBe(true);
    });
  });

  test('the pill and presses work as before after it', () => {
    on(1);
    take();
    move(-0.6);
    letGo(-0.6);
    rest();
    expect(grab(2)).toEqual(['grab']);
    drag(3);
    expect(release(3)).toContain('read profile');
    expect(press(0)).toEqual(['read words']);
    expect(shifts()).toEqual([-0, 0]);
  });
});
