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
    useSharedValue: (value: number) => useState(() => ({ value }))[0],
    useAnimatedStyle: (style: () => object) => style(),
    withSpring: (value: number) => value,
  };
});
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
const start = createStore(() => ({ settled: false }));
const settle = (settled: boolean) => start.setState({ settled });
function Layout() {
  const settled = useStore(start, (s) => s.settled);
  return createElement(PagerTabs, { tabs: TABS, settled });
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

const buttons = () => find(root.container, (p) => p.accessibilityLargeContentTitle !== undefined);

beforeEach(() => {
  jest.useFakeTimers();
  log = [];
  idle = [];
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
