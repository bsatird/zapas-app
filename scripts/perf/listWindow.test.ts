// How many rows the «Слова» list really keeps mounted on a fast fling: FlashList's own window and
// recycling code runs here, with the rows measured as on the phone (docs/15-stage-10b-log.md, крок 8).
// Then the same pass with real WordRow cells: what a recycled row costs on the native side, and
// that an open swipe never moves on to another word.
// It reads the libraries' internals, so it lives in the bench and not in `npm test`.
import { RecyclerViewManager } from '@shopify/flash-list/dist/recyclerview/RecyclerViewManager';
import type { ConsecutiveNumbers } from '@shopify/flash-list/dist/recyclerview/helpers/ConsecutiveNumbers';
import { act, createElement } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { createRoot, type Root, type TestInstance } from 'test-renderer'; // comes with jest-expo

import { SegmentCopy } from '../../src/components/words/SegmentCopy';
import { WordRow } from '../../src/components/words/WordRow';
import type { Word } from '../../src/db/types';
import { sizes, spacing } from '../../src/theme';
import { stableSpring } from '../../src/theme/motion';
import { reducedMotion } from '../../src/theme/reducedMotion';

// Counted instead of sent to the phone: a gesture configured again, a shared value written.
const mockCalls = { gestureConfigs: 0, uiWrites: 0 };
const mockPans: number[] = []; // handler tags
jest.mock('react-native-gesture-handler/lib/module/v3/NativeProxy', () => ({
  NativeProxy: {
    createGestureHandler: (type: string, tag: number) => void (type === 'PanGestureHandler' && mockPans.push(tag)),
    setGestureHandlerConfig: () => void (mockCalls.gestureConfigs += 1),
    updateGestureHandlerConfig: () => undefined,
    dropGestureHandler: () => undefined,
    configureRelations: () => undefined,
  },
}));
jest.mock('react-native-gesture-handler/lib/module/handlers/gestures/installUIRuntimeBindings', () => ({
  installUIRuntimeBindings: () => undefined,
}));
jest.mock('react-native-reanimated/lib/module/valueSetter', () => {
  const { valueSetter } = jest.requireActual('react-native-reanimated/lib/module/valueSetter');
  return {
    valueSetter: (...args: unknown[]) => {
      mockCalls.uiWrites += 1;
      return valueSetter(...args);
    },
  };
});
// The swipe measures its action views: there are none here, so the widths come from the tokens.
const mockPageX: number[] = [];
jest.mock('react-native-reanimated/lib/module/platformFunctions/measure', () => ({
  measure: () => ({ pageX: mockPageX.length > 0 ? mockPageX.shift() : 0 }),
}));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ROW = sizes.row + spacing.sm; // WordRow: the card and the margin under it
const WIDTH = 390;
const VIEWPORT = 560; // between the search bar and the tab bar
const FRAME = 16;

type Item = { id: number };

type Cell = readonly [key: string, index: number];

function openList(length: number, commit: (cells: Cell[]) => void = () => undefined) {
  const all: Item[] = Array.from({ length }, (_, i) => ({ id: i + 1 }));
  let data = all;
  const manager = new RecyclerViewManager<Item>({
    data,
    renderItem: () => null,
    keyExtractor: (item) => String(item.id),
    maintainVisibleContentPosition: { disabled: true },
  });
  manager.updateProps(manager.props);
  manager.processDataUpdate();

  const shown = new Map<string, number>(); // view → the row it shows
  const seen = { mounted: 0, rowRenders: 0, passes: 0 };

  // One render and its layout effects, in the order of RecyclerView.tsx.
  const render = () => {
    for (let pass = 1; ; pass += 1) {
      const stack = [...manager.getRenderStack()].map(([key, { index }]) => [key, index] as const);
      seen.mounted = Math.max(seen.mounted, stack.length);
      seen.passes = Math.max(seen.passes, pass);
      for (const [key, index] of stack) {
        if (shown.get(key) !== index) seen.rowRenders += 1;
        shown.set(key, index);
      }
      commit(stack);
      const measured = manager.hasLayout()
        ? stack.map(([, index]) => ({ index, dimensions: { width: WIDTH, height: ROW } }))
        : [];
      manager.updateLayoutParams({ width: WIDTH, height: VIEWPORT }, 0);
      if (!manager.modifyChildrenLayout(measured, data.length)) return;
      if (pass > 40) throw new Error('the layout does not settle');
    }
  };
  render();
  manager.isFirstPaintOnUiComplete = true;
  render();

  const scrollTo = (y: number, velocity: number) => {
    const changed: ConsecutiveNumbers | undefined = manager.updateScrollOffset(y, { x: 0, y: velocity });
    if (changed) render();
  };
  // The search or a filter changed: new rows, and the screen goes back to the top (words.tsx).
  const show = (rows: Item[]) => {
    data = rows;
    manager.updateProps({ ...manager.props, data });
    manager.processDataUpdate();
    render();
    scrollTo(0, 0);
  };
  const firstRows = () =>
    [...manager.getRenderStack().values()].map(({ index }) => index).sort((a, b) => a - b).slice(0, 3);
  const covered = (y: number) => {
    let sum = 0;
    for (const { index } of manager.getRenderStack().values()) {
      const top = manager.getLayout(index).y;
      sum += Math.max(0, Math.min(y + VIEWPORT, top + ROW) - Math.max(y, top));
    }
    return sum / VIEWPORT;
  };
  return { all, seen, scrollTo, show, firstRows, covered, height: () => manager.getChildContainerDimensions().height };
}

const lines: string[] = [];
afterAll(() => console.log(['FlashList window, «Слова»', ...lines].join('\n')));

describe.each([1000, 5104])('%i words', (length) => {
  test.each([5, 20, 60])('a fling over the whole list at %i pt/ms', (speed) => {
    const list = openList(length);
    let y = 0;
    const end = length * ROW - VIEWPORT;
    while (y < end) {
      y = Math.min(end, y + speed * FRAME);
      list.scrollTo(y, speed);
    }
    list.scrollTo(y, 0);
    lines.push(`${length} words, ${speed} pt/ms: mounted ${list.seen.mounted}, row renders ${list.seen.rowRenders}`);
    expect(list.covered(y)).toBeCloseTo(1);
    expect(list.seen.mounted).toBeLessThanOrEqual(25);
  });

  test('the scroll bar dragged straight to the bottom', () => {
    const list = openList(length);
    const opened = list.height();
    const before = list.seen.rowRenders;
    const end = length * ROW - VIEWPORT;
    list.scrollTo(opened - VIEWPORT, 0);
    list.scrollTo(end, 0); // the content shrinks to its real height and iOS clamps the offset
    lines.push(
      `${length} words, scroll bar: mounted ${list.seen.mounted}, row renders ${list.seen.rowRenders - before}, ` +
        `content height ${opened} → ${list.height()}`,
    );
    expect(list.covered(end)).toBeCloseTo(1);
    expect(list.height()).toBeCloseTo(length * ROW);
  });

  // Unmeasured rows are laid out 250 at a time, so a jump can land where there are no rows yet.
  test.each([0.1, 0.3, 0.5, 0.9])('one late scroll event to %f of the list still fills the screen', (part) => {
    const list = openList(length);
    const y = part * length * ROW;
    list.scrollTo(y, 20);
    list.scrollTo(y, 0);
    lines.push(`${length} words, jump to ${part}: layout passes in a row ${list.seen.passes}`);
    expect(list.covered(y)).toBeCloseTo(1);
  });

  test('after a fling the search, the filters and the way back up show rows from the top', () => {
    const list = openList(length);
    for (let y = 0; y < (length * ROW) / 2; y += 20 * FRAME) list.scrollTo(y, 20);
    list.show(list.all.filter((item) => item.id % 10 === 0));
    expect([list.covered(0), list.firstRows()]).toEqual([1, [0, 1, 2]]);
    expect(list.height()).toBeCloseTo((length / 10) * ROW, -3);
    list.show(list.all);
    expect([list.covered(0), list.firstRows()]).toEqual([1, [0, 1, 2]]);
    list.scrollTo((length * ROW) / 2, 20);
    list.scrollTo(0, -60);
    expect([list.covered(0), list.firstRows()]).toEqual([1, [0, 1, 2]]);
  });
});

const words = Array.from({ length: 5104 }, (_, index): Word => ({
  id: index + 1,
  word: `word${index}`,
  ipa: '',
  level: 'B1',
  pos: 'noun',
  translation: 'слово',
  translationAlt: null,
  altRegister: 'none',
  register: 'none',
  exampleEn: '',
  exampleUk: '',
  freqRank: index + 1,
}));
const onAction = jest.fn(async () => undefined);
const onOpen = () => undefined;
const draw = (root: Root, cells: Cell[]) => act(() => root.render(createElement(GestureHandlerRootView, null, cells.map(cell))));
const cell = ([key, index]: Cell) =>
  createElement(WordRow, {
    key,
    word: words[index],
    status: 'new',
    done: 0,
    total: 0,
    sessionOpen: false,
    twin: false,
    onAction,
    onOpen,
  });

test.each([1000, 5104])('%i words: a recycled row does no gesture or animation work', (length) => {
  const root = createRoot();
  const mount = { ...mockCalls };
  draw(root, [['one row', 0]]);
  mount.gestureConfigs = mockCalls.gestureConfigs - mount.gestureConfigs;
  mount.uiWrites = mockCalls.uiWrites - mount.uiWrites;
  const list = openList(length, (cells) => draw(root, cells));
  const opened = { ...mockCalls };
  const rows = list.seen.rowRenders;
  const mounted = list.seen.mounted;
  for (let y = 0; y < length * ROW - VIEWPORT; y += 20 * FRAME) list.scrollTo(y, 20);
  list.scrollTo(length * ROW - VIEWPORT, 0);
  const pass = {
    rows: list.seen.rowRenders - rows,
    gestureConfigs: mockCalls.gestureConfigs - opened.gestureConfigs,
    uiWrites: mockCalls.uiWrites - opened.uiWrites,
  };
  lines.push(`${length} words, whole pass with real rows: ${JSON.stringify(pass)}, one mount: ${JSON.stringify(mount)}`);
  act(() => root.unmount());
  expect(pass.rows).toBeGreaterThan(length * 0.9);
  // Only the few rows that are mounted on the way, not the recycled ones.
  const added = list.seen.mounted - mounted;
  expect(pass.gestureConfigs).toBeLessThanOrEqual(mount.gestureConfigs * added);
  expect(pass.uiWrites).toBeLessThanOrEqual(mount.uiWrites * added);
}, 300_000);

// The copy of a segment beside the list while the switch is dragged (docs/16-stage-12.md, step 5).
test.each(['new', 'learning', 'known'] as const)('a copy of «%s» has no gesture and no animation', (status) => {
  const root = createRoot();
  const before = { ...mockCalls, pans: mockPans.length };
  const rows = words.slice(0, 7).map((word) => ({ word, status, done: 1, total: 4, twin: false }));
  const copy = createElement(SegmentCopy, { style: null, header: null, rows, empty: null });
  act(() => root.render(createElement(GestureHandlerRootView, null, copy)));
  const made = {
    pans: mockPans.length - before.pans,
    gestureConfigs: mockCalls.gestureConfigs - before.gestureConfigs,
    uiWrites: mockCalls.uiWrites - before.uiWrites,
  };
  lines.push(`copy of «${status}», 7 rows: ${JSON.stringify(made)}`);
  act(() => root.unmount());
  expect(made).toEqual({ pans: 0, gestureConfigs: 0, uiWrites: 0 });
});

test('the swipe spring is one object until "Reduce Motion" changes', () => {
  act(() => reducedMotion.setState({ reduced: false }));
  const moving = stableSpring('gentle');
  expect(stableSpring('gentle')).toBe(moving);
  act(() => reducedMotion.setState({ reduced: true }));
  const still = stableSpring('gentle');
  expect(still.reduceMotion).not.toBe(moving.reduceMotion);
  expect(stableSpring('gentle')).toBe(still);
  act(() => reducedMotion.setState({ reduced: false }));
  expect(stableSpring('gentle')).toBe(moving);
});

describe('a cell the list reuses for another word', () => {
  const { findGesture } = jest.requireActual('react-native-gesture-handler/lib/module/handlers/handlersRegistry');
  const CARD = WIDTH - 2 * spacing.md;

  const find = (node: TestInstance, test: (props: Record<string, any>) => boolean): TestInstance[] => [
    ...(test(node.props) ? [node] : []),
    ...node.children.flatMap((child) => (typeof child === 'string' ? [] : find(child, test))),
  ];

  // One cell with word 1 in it and a finger for it.
  const openCell = () => {
    const root = createRoot();
    draw(root, [['0', 0]]);
    const pan = () => findGesture(mockPans[mockPans.length - 1]).config;
    const [card] = find(root.container, (props) => typeof props.onLayout === 'function');
    act(() => card.props.onLayout({ nativeEvent: { layout: { width: CARD } } }));
    const shift = () => {
      const [moved] = find(root.container, (p) => p.jestAnimatedStyle?.value?.transform?.[0]?.translateX !== undefined);
      return moved.props.jestAnimatedStyle.value.transform[0].translateX as number;
    };
    const wait = (ms: number) => act(() => jest.advanceTimersByTime(ms));
    const drag = (x: number) => {
      mockPageX.push(sizes.swipeAction, 0, CARD - sizes.swipeAction); // left action, card, right action
      act(() => {
        pan().onActivate({});
        pan().onUpdate({ translationX: x, velocityX: 0 });
      });
      wait(FRAME * 2);
    };
    const release = (x: number) => act(() => pan().onDeactivate({ translationX: x, velocityX: 0 }));
    const writes = (task: () => void) => {
      const before = mockCalls.uiWrites;
      task();
      return mockCalls.uiWrites - before;
    };
    return { root, drag, release, shift, wait, writes, show: (index: number) => draw(root, [['0', index]]) };
  };

  beforeEach(() => {
    jest.useFakeTimers();
    onAction.mockReset().mockResolvedValue(undefined);
  });
  afterEach(() => jest.useRealTimers());

  test.each([-sizes.swipeAction, sizes.swipeAction])('loses a swipe held open at %i pt', (x) => {
    const list = openCell();
    list.drag(x);
    expect(list.shift()).toBeCloseTo(x);
    list.show(20);
    list.wait(FRAME * 2);
    expect(list.shift()).toBe(0);
  });

  test('loses a swipe whose action is still running', () => {
    onAction.mockReturnValue(new Promise(() => undefined)); // the write never ends
    const list = openCell();
    list.drag(-sizes.swipeAction);
    list.release(-sizes.swipeAction);
    list.wait(2000);
    expect(onAction).toHaveBeenCalledWith(1, 'know');
    expect(list.shift()).toBeCloseTo(-sizes.swipeAction);
    list.show(20);
    list.wait(FRAME * 2);
    expect(list.shift()).toBe(0);
  });

  test('loses a swipe that is springing open', () => {
    const list = openCell();
    list.drag(-sizes.swipeAction * 0.7);
    list.release(-sizes.swipeAction * 0.7);
    list.wait(FRAME * 3);
    expect(list.shift()).toBeLessThan(0);
    list.show(20);
    list.wait(2000);
    expect(list.shift()).toBe(0);
    expect(onAction).not.toHaveBeenCalled();
  });

  test('is not touched when it never moved, nor again after a swipe that closed', () => {
    const list = openCell();
    expect(list.writes(() => list.show(20))).toBe(0);
    list.drag(-sizes.swipeAction / 4);
    list.release(-sizes.swipeAction / 4); // too short: it springs back
    list.wait(2000);
    expect(list.shift()).toBeCloseTo(0);
    expect(list.writes(() => list.show(40))).toBe(0);
  });
});
