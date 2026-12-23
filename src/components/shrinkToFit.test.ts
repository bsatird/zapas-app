/// <reference types="node" />
// react-native-web ignores adjustsFontSizeToFit and cuts the text with three dots («10/…» in the goal
// ring), so every text that asks to shrink needs a web version that does it (./fit.ts).
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { act, createElement } from 'react';
import { createRoot, type TestInstance } from 'test-renderer'; // comes with jest-expo

import { GoalCard } from './progress/GoalCard';

const mockFit = jest.fn((..._: unknown[]) => ({ current: null }));
jest.mock('./useFit.web', () => ({ useFit: (...args: unknown[]) => mockFit(...args) }));
// The web values stand in for the native ones.
jest.mock('./LineText', () => jest.requireActual('./LineText.web'));
jest.mock('react-native-reanimated', () => {
  const { View } = jest.requireActual('react-native');
  return {
    __esModule: true,
    default: { View, createAnimatedComponent: () => View },
    useAnimatedProps: () => ({}),
    useSharedValue: () => ({ value: 0 }),
    withSpring: (to: number) => to,
  };
});
jest.mock('react-native-svg', () => ({ __esModule: true, default: 'Svg', Circle: 'Circle' }));
jest.mock('../theme/motion', () => ({ spring: () => ({}) }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const root = join(__dirname, '../..');

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
  });
}

const code = (path: string) => readFileSync(path, 'utf-8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');

test('every text that asks to shrink has a web version', () => {
  const all = [...sources(join(root, 'src')), ...sources(join(root, 'app'))];
  const found = all
    .filter((path) => /\badjustsFontSizeToFit\b/.test(code(path)))
    .filter((path) => !all.includes(path.replace(/\.tsx$/, '.web.tsx')))
    .map((path) => relative(root, path));
  expect(found).toEqual([]);
});

const elements = (node: TestInstance): TestInstance[] =>
  node.children.filter((child): child is TestInstance => typeof child !== 'string');
const all = (node: TestInstance): TestInstance[] => [node, ...elements(node).flatMap(all)];

test('on the web the number of the goal ring is fitted to one line', () => {
  const screen = createRoot();
  act(() => screen.render(createElement(GoalCard, { goal: { done: 10, goal: 10, reached: true } })));
  expect(mockFit).toHaveBeenCalledWith('10/10', 'title', 1);
  act(() => screen.unmount());
});

test('the iOS app shrinks it as before', () => {
  const { LineText } = jest.requireActual<typeof import('./LineText')>('./LineText');
  const screen = createRoot();
  act(() => screen.render(createElement(LineText, { variant: 'title' } as React.ComponentProps<typeof LineText>, '10/10')));
  const text = all(screen.container).find((node) => node.props.numberOfLines !== undefined)!;
  expect(text.props).toMatchObject({ numberOfLines: 1, adjustsFontSizeToFit: true });
  act(() => screen.unmount());
});
