// «Слова» with its switch dragged by a finger (docs/16-stage-12.md, step 5): the real screen over a
// model of in-memory repos. FlashList is a stand-in that counts how many of it are mounted: there must
// never be two (a second list of 5104 words is what threw the app out of memory in 10b).
import { act, createElement, Profiler } from 'react';
import { StyleSheet } from 'react-native';
import { Dimensions } from 'react-native';
import { createRoot, type Root, type TestInstance } from 'test-renderer'; // comes with jest-expo

import WordsScreen from '../../../app/(tabs)/words';
import type { Word, WordStatus } from '../../db/types';
import { createMemoryRepos } from '../../db/testing/memoryRepos';
import { uk } from '../../i18n/uk';
import { createLearningService } from '../../learning/LearningService';
import { spelling, testWords } from '../../learning/testing/words';
import { zonedCalendar } from '../../learning/testing/zonedCalendar';
import { createRng } from '../../srs/random';
import { simple5 } from '../../srs/simple5';
import { motion, sizes, spacing } from '../../theme';
import { reducedMotion } from '../../theme/reducedMotion';
import { createWordsModel } from '../../words/model';
import { COPY_ROWS } from '../../words/select';
import { PageZonesProvider } from '../navigation/PressZone';
import { DragsProvider, type DragLock } from '../navigation/usePillDrag';

jest.mock('react-native-reanimated', () => {
  const { useState } = jest.requireActual('react');
  const { View } = jest.requireActual('react-native');
  return {
    __esModule: true,
    default: { View, createAnimatedComponent: (component: unknown) => component },
    ReduceMotion: { System: 'system', Always: 'always', Never: 'never' },
    useReducedMotion: () => false,
    useSharedValue: (initial: unknown) =>
      useState(() => {
        const shared = { value: initial, get: () => shared.value, set: (next: unknown) => void (shared.value = next) };
        return shared;
      })[0],
    // Computed when React renders: a style that changes with no render is read by `moved` below.
    useAnimatedStyle: (style: () => object) => style(),
    useAnimatedReaction: () => undefined,
    useAnimatedRef: () =>
      useState(() => {
        const ref = (view: unknown) => void (ref.current = view);
        ref.current = null as unknown;
        return ref;
      })[0],
    withSpring: (value: number, _: object, done?: (finished: boolean) => void) => {
      if (done) mockResting.push(done);
      return value;
    },
  };
});
jest.mock('react-native-worklets', () => ({
  scheduleOnRN: (task: (...args: unknown[]) => void, ...args: unknown[]) => task(...args),
  scheduleOnUI: (task: (...args: unknown[]) => void, ...args: unknown[]) => task(...args),
}));
// The only pan of the screen is the switch's: the rows' swipes are a plain view here.
jest.mock('react-native-gesture-handler', () => ({
  usePanGesture: (config: Pan) => (mockPan.current = config),
  GestureDetector: ({ children }: { children: unknown }) => children,
}));
jest.mock('react-native-gesture-handler/ReanimatedSwipeable', () => {
  const { createElement: create } = jest.requireActual('react');
  const { View } = jest.requireActual('react-native');
  return {
    __esModule: true,
    default: ({ children }: { children: unknown }) => create(View, { testID: 'swipe' }, children),
    SwipeDirection: { LEFT: 'left', RIGHT: 'right' },
  };
});
jest.mock('@shopify/flash-list', () => {
  const { createElement: create, Fragment, useEffect } = jest.requireActual('react');
  const { View } = jest.requireActual('react-native');
  function FlashList({ data, renderItem, ListHeaderComponent, ListEmptyComponent, onLoad }: MockListProps) {
    useEffect(() => {
      mockLists.mounted += 1;
      mockLists.most = Math.max(mockLists.most, mockLists.mounted);
      mockLists.load = () => onLoad?.({ elapsedTimeInMs: 0 });
      return () => void (mockLists.mounted -= 1);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    const rows = data.map((item, index) => create(Fragment, { key: item.id }, renderItem({ item, index })));
    return create(View, { testID: 'list', data }, ListHeaderComponent, data.length > 0 ? rows : ListEmptyComponent);
  }
  return { FlashList };
});
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual('react');
  return {
    useRouter: () => ({ push: () => undefined }),
    useFocusEffect: (effect: () => void) => useEffect(effect, [effect]),
  };
});
jest.mock('react-native-safe-area-context', () => jest.requireActual('react-native-safe-area-context/jest/mock').default);
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('./WordsProvider', () => {
  const { useStore } = jest.requireActual('zustand');
  return {
    useWords: () => mockWords.current,
    useWordsState: (selector: (state: unknown) => unknown) => useStore(mockWords.current!.model, selector),
  };
});

type MockListProps = {
  data: { id: number }[];
  renderItem: (info: { item: unknown; index: number }) => unknown;
  ListHeaderComponent: unknown;
  ListEmptyComponent: unknown;
  onLoad?: (info: { elapsedTimeInMs: number }) => void;
};
type Finger = { x: number; velocityX: number; canceled: boolean };
type Pan = Record<'onActivate' | 'onUpdate' | 'onDeactivate', (event: Finger) => void>;
const mockPan: { current: Pan | null } = { current: null };
const mockLists = { mounted: 0, most: 0, load: () => undefined as void };
let mockResting: ((finished: boolean) => void)[] = [];
const mockWords: { current: { model: ReturnType<typeof createWordsModel>; learning: unknown } | null } = {
  current: null,
};
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// The track as SlidingTabs lays it out: its padding and the gaps between tabs are equal.
const TRACK = 358;
const PAD = spacing.xs;
const TAB = (TRACK - PAD * 4) / 3;
/** The finger over segment `at`: 1.5 is the border between «Вивчаю» and «Знаю». */
const over = (at: number) => PAD + at * (TAB + PAD) + TAB / 2;

let root: Root;
let renders = 0;
const tick = { grab: () => void log.push('grab'), cross: () => void log.push('cross') };
let zones = 0; // controls of the page where a drag of the screen does not begin
let log: string[] = [];
// A shared value as the mock above makes it: only what the drags use.
const lock = { value: false, get: () => lock.value, set: (next: boolean) => void (lock.value = next) };
const drags = { lock: lock as unknown as DragLock, tick };

/** 20 words: 1–14 in the dictionary, 15–20 in learning, none known. */
async function open({ known = 0 } = {}) {
  const repos = createMemoryRepos(testWords(20));
  const learning = createLearningService({
    ...repos,
    scheduler: simple5,
    calendar: zonedCalendar('Europe/Kyiv'),
    clock: () => new Date('2026-12-17T10:00:00Z'),
    rng: createRng(1),
    englishVoiceAvailable: async () => true,
  });
  for (let id = 15; id <= 20; id += 1) await learning.startLearning(id);
  for (let id = 1; id <= known; id += 1) await learning.markKnown(id);
  const model = createWordsModel({ content: repos.content, progress: repos.progress, learning });
  await model.getState().load();
  mockWords.current = { model, learning };
  root = createRoot();
  const screen = createElement(WordsScreen);
  const counted = createElement(Profiler, { id: 'words', onRender: () => void (renders += 1) }, screen);
  const register = () => {
    zones += 1;
    return () => void (zones -= 1);
  };
  const page = createElement(PageZonesProvider, { value: register }, counted);
  await act(async () => root.render(createElement(DragsProvider, { value: drags }, page)));
  const [track] = find((props) => props.accessibilityRole === 'tablist');
  act(() => track.props.onLayout({ nativeEvent: { layout: { width: TRACK } } }));
  return model;
}

function find(test: (props: Record<string, any>) => boolean, node: TestInstance = root.container): TestInstance[] {
  return [
    ...(test(node.props) ? [node] : []),
    ...node.children.flatMap((child) => (typeof child === 'string' ? [] : find(test, child))),
  ];
}
const texts = () => find(() => true).flatMap((node) => node.children.filter((child) => typeof child === 'string'));
/** The ids of the words in the one real list. */
const listed = () => {
  const lists = find((props) => props.testID === 'list');
  expect(lists).toHaveLength(1);
  return (lists[0].props.data as Word[]).map((word) => word.id);
};
const selected = () =>
  find((props) => props.accessibilityRole === 'tab').map((tab) => tab.props.accessibilityState.selected as boolean);
const state = () => mockWords.current!.model.getState();
const during = (task: () => void) => {
  const from = log.length;
  act(task);
  return log.slice(from);
};
const grab = (at: number) => during(() => mockPan.current?.onActivate({ x: over(at), velocityX: 0, canceled: false }));
const drag = (at: number) => during(() => mockPan.current?.onUpdate({ x: over(at), velocityX: 0, canceled: false }));
const release = (at: number, velocityX = 0, canceled = false) =>
  during(() => mockPan.current?.onDeactivate({ x: over(at), velocityX, canceled }));
/** The springs come to rest. */
const rest = () => {
  const done = mockResting;
  mockResting = [];
  act(() => done.forEach((end) => end(true)));
};

beforeEach(() => {
  jest.useFakeTimers();
  mockLists.mounted = 0;
  mockLists.most = 0;
  mockResting = [];
  lock.value = false;
  log = [];
  renders = 0;
  zones = 0;
});
afterEach(() => {
  act(() => root.unmount());
  jest.useRealTimers();
});

const WIDTH = Dimensions.get('window').width;
const SPELLINGS = new Map(Array.from({ length: 20 }, (_, i) => [spelling(i + 1), i + 1]));
const left = (node: TestInstance) => StyleSheet.flatten(node.props.style).left as number;
/** The copies of segments beside the list: their slot, and the words or the text they show. */
const copies = () =>
  find((props) => props.importantForAccessibility === 'no-hide-descendants').map((copy) => {
    const shown = find(() => true, copy).flatMap((node) => node.children.filter((child) => typeof child === 'string'));
    return {
      slot: left(copy) / WIDTH,
      words: shown.filter((text) => SPELLINGS.has(text)).map((text) => SPELLINGS.get(text)!),
      texts: shown,
      swipes: find((props) => props.testID === 'swipe', copy).length,
    };
  });
/** The slot of the one real list, and where the row of slots stands, in segments. */
const listSlot = () => left(find((props) => props.testID === 'list')[0].parent!) / WIDTH;
const rowAt = () => {
  const [moved] = find((props) => StyleSheet.flatten(props.style)?.width === WIDTH * 3);
  return -(StyleSheet.flatten(moved.props.style).transform[0].translateX as number) / WIDTH;
};
/** Renders the screen again: the styles of this mock are computed when React renders. */
const rerender = () => act(() => state().setSessionOpen(!state().sessionOpen));
const frame = () => act(() => void jest.advanceTimersByTime(20));

const ids = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

describe('the pill of the switch', () => {
  test('under the finger the list stays as it is and nothing renders; the segment opens on release', async () => {
    await open();
    expect(listed()).toEqual(ids(1, 14));
    expect(grab(0)).toEqual(['grab']);
    const before = renders;
    expect(drag(0.8)).toEqual(['cross']);
    expect(drag(1.2)).toEqual([]);
    expect(renders).toBe(before);
    expect(listed()).toEqual(ids(1, 14));
    expect(selected()).toEqual([true, false, false]);
    release(1.2);
    expect(state().tab).toBe('learning');
    expect(selected()).toEqual([false, true, false]);
    expect(listed().sort((a, b) => a - b)).toEqual(ids(15, 20));
    rest();
    expect(mockLists.most).toBe(1);
  });

  test('passes all the segments in one drag, felt on every border', async () => {
    await open();
    grab(0);
    expect([...drag(1), ...drag(2)]).toEqual(['cross', 'cross']);
    release(2);
    expect(state().tab).toBe('known');
  });

  test('let go short of the border goes back, and the list is not touched', async () => {
    await open();
    grab(0);
    drag(0.4);
    const before = mockLists.mounted;
    expect(release(0.4)).toEqual([]);
    expect(state().tab).toBe('new');
    expect(mockLists.mounted).toBe(before);
  });

  test('a fling opens the next segment though the finger has not reached it', async () => {
    await open();
    grab(0);
    expect(release(0.3, motion.fling)).toEqual(['cross']);
    expect(state().tab).toBe('learning');
  });

  test('a gesture the system has cancelled leaves the segment open', async () => {
    await open();
    grab(0);
    drag(2);
    release(2, 0, true);
    expect(state().tab).toBe('new');
    expect(listed()).toEqual(ids(1, 14));
  });

  test('a press changes the list at once', async () => {
    await open();
    const [, , known] = find((props) => props.accessibilityRole === 'tab');
    act(() => known.props.onClick({ nativeEvent: {} }));
    expect(state().tab).toBe('known');
    expect(selected()).toEqual([false, false, true]);
    expect(texts()).toContain(uk.words.empty.known);
  });
});

describe('the pill under a finger', () => {
  const scale = () => {
    const [thumb] = find((props) => StyleSheet.flatten(props.style)?.transform?.length === 2);
    return StyleSheet.flatten(thumb.props.style).transform[1].scale as number;
  };
  afterEach(() => act(() => reducedMotion.setState({ reduced: false })));

  test('grows while it is held and is back after the release', async () => {
    await open();
    expect(scale()).toBe(1);
    grab(0);
    expect(scale()).toBeCloseTo(motion.lift);
    release(0);
    rest();
    act(() => state().setQuery('')); // a render shows what the UI thread has
    expect(scale()).toBe(1);
  });

  test('keeps its size with «Reduce Motion»', async () => {
    act(() => reducedMotion.setState({ reduced: true }));
    await open();
    grab(0);
    expect(scale()).toBe(1);
  });
});

describe('the switch and the drag of the screen', () => {
  test('the switch is a control: a drag of the screen never begins on it', async () => {
    await open();
    expect(zones).toBe(1);
  });

  // In «Слова» the screen is dragged by a strip at its right edge: the switch ends before it.
  test('the switch lies outside the strip of the screen drag', async () => {
    await open();
    const [track] = find((props) => props.accessibilityRole === 'tablist');
    const around = StyleSheet.flatten(track.parent!.props.style);
    expect(around.paddingHorizontal).toBeGreaterThanOrEqual(sizes.edgeDrag);
  });
});

describe('an empty segment and the search', () => {
  test('a drag to an empty «Знаю» shows its empty state', async () => {
    await open();
    grab(0);
    drag(2);
    release(2);
    expect(listed()).toEqual([]);
    expect(texts()).toContain(uk.words.empty.known);
  });

  // «переклад1» finds the words 1 and 10–19; 1–3 are known here.
  test('the search stays, and the new segment is shown through it', async () => {
    const model = await open({ known: 3 });
    act(() => model.getState().setQuery('переклад1'));
    expect(listed()).toEqual(ids(10, 14));
    grab(0);
    drag(2);
    release(2);
    expect(state().query).toBe('переклад1');
    expect(listed()).toEqual([1]);
    grab(2);
    drag(1);
    release(1);
    expect(listed().sort((a, b) => a - b)).toEqual(ids(15, 19));
  });

  test('a filter that leaves the new segment empty shows the empty search there', async () => {
    const model = await open({ known: 3 });
    act(() => model.getState().toggleLevel('B2'));
    grab(0);
    drag(2);
    release(2);
    expect(state().levels).toEqual(['B2']);
    expect(listed()).toEqual([]);
    expect(texts()).toContain(uk.words.empty.search);
  });
});

describe('one drag at a time', () => {
  test('a finger already on the screen or the bar keeps it: the pill does not move', async () => {
    await open();
    lock.value = true;
    expect(grab(0)).toEqual([]);
    expect(drag(2)).toEqual([]);
    release(2);
    expect(state().tab).toBe('new');
  });

  test('the pill holds the lock from the touch until the finger lets go', async () => {
    await open();
    grab(0);
    expect(lock.value).toBe(true);
    release(1);
    expect(lock.value).toBe(false);
  });

  test('the lock is given back if the screen goes away under the finger', async () => {
    await open();
    grab(0);
    act(() => root.unmount());
    expect(lock.value).toBe(false);
    root = createRoot(); // for afterEach
  });
});

test('«Слова» never has two lists: a drag over every segment and back', async () => {
  await open();
  const order: WordStatus[] = ['new', 'learning', 'known'];
  for (const to of [1, 2, 0, 2]) {
    grab(order.indexOf(state().tab));
    drag(to);
    expect(mockLists.mounted).toBe(1);
    release(to);
    expect(state().tab).toBe(order[to]);
    rest();
    expect(mockLists.mounted).toBe(1);
  }
  expect(mockLists.most).toBe(1);
});

describe('the copies of the other segments (5b)', () => {
  test('come with the touch of the pill, beside the list, and nothing renders while the finger moves', async () => {
    await open();
    expect(copies()).toEqual([]);
    grab(0);
    const before = renders;
    drag(0.5);
    drag(1.7);
    expect(renders).toBe(before);
    expect(copies().map(({ slot }) => slot)).toEqual([1, 2]);
    expect(listSlot()).toBe(0);
    expect(mockLists.mounted).toBe(1);
  });

  test('the row of the list and the copies stands where the pill is', async () => {
    await open();
    grab(0);
    drag(0.5);
    rerender();
    expect(rowAt()).toBeCloseTo(0.5);
    drag(1.25);
    rerender();
    expect(rowAt()).toBeCloseTo(1.25);
  });

  test('show the start of each list: plain rows, no more than COPY_ROWS, no swipe', async () => {
    await open({ known: 3 });
    const [, learning] = find((props) => props.accessibilityRole === 'tab');
    act(() => learning.props.onClick({ nativeEvent: {} }));
    frame();
    act(() => mockLists.load());
    grab(1);
    const [dictionary, known] = copies();
    expect(dictionary.words).toEqual(ids(4, 4 + COPY_ROWS - 1));
    expect(known.words.sort()).toEqual([1, 2, 3]);
    expect([dictionary.swipes, known.swipes]).toEqual([0, 0]);
    expect(find((props) => props.testID === 'swipe').length).toBe(6); // the rows of the real list only
  });

  test('an empty segment is shown as empty', async () => {
    await open();
    grab(0);
    const [, known] = copies();
    expect(known.words).toEqual([]);
    expect(known.texts).toContain(uk.words.empty.known);
  });

  test('the search goes into the copies too', async () => {
    const model = await open({ known: 3 });
    act(() => model.getState().setQuery('переклад1'));
    grab(0);
    const [learning, known] = copies();
    expect(learning.words.sort((a, b) => a - b)).toEqual(ids(15, 19));
    expect(known.words).toEqual([1]);
  });

  test('after the release the opened segment keeps its copy until its list has drawn', async () => {
    await open();
    grab(0);
    drag(1);
    release(1);
    expect(listSlot()).toBe(1);
    expect(copies().map(({ slot }) => slot)).toEqual([0, 1, 2]);
    frame(); // a spring takes longer than a frame
    rest();
    expect(copies().map(({ slot }) => slot)).toEqual([1]);
    act(() => mockLists.load());
    expect(copies()).toEqual([]);
    expect(mockLists.most).toBe(1);
  });

  test('a list that draws before the row is at rest leaves only the copies of the others', async () => {
    await open();
    grab(0);
    drag(1);
    release(1);
    act(() => mockLists.load());
    expect(copies().map(({ slot }) => slot)).toEqual([0, 2]);
    rest();
    frame();
    expect(copies()).toEqual([]);
  });

  test('an empty segment opened by a drag needs no copy: FlashList draws it at once', async () => {
    await open();
    grab(0);
    drag(2);
    release(2);
    rest();
    frame();
    expect(copies()).toEqual([]);
    expect(texts()).toContain(uk.words.empty.known);
  });

  test('a press: the new list at once, and for a frame its copy where the row still stands', async () => {
    await open({ known: 3 });
    const [, , known] = find((props) => props.accessibilityRole === 'tab');
    act(() => known.props.onClick({ nativeEvent: {} }));
    expect(listSlot()).toBe(2);
    expect(copies().map(({ slot, words }) => [slot, words.sort()])).toEqual([
      [0, [1, 2, 3]],
      [2, [1, 2, 3]],
    ]);
    frame();
    act(() => mockLists.load());
    expect(copies()).toEqual([]);
    expect(mockLists.most).toBe(1);
  });
});
