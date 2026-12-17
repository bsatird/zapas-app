import { motion, spacing } from '../theme';
import {
  clampPosition,
  dragPosition,
  focusedPage,
  isNearby,
  mountedPages,
  nearestPage,
  nextToMount,
  pageState,
  pageVelocity,
  releasePage,
  thumbPosition,
} from './pager';

const TABS = ['words', 'test', 'progress', 'profile'];
const COUNT = TABS.length;
const WIDTH = 400;

describe('clampPosition', () => {
  test.each([
    [-0.2, 0],
    [0, 0],
    [1.4, 1.4],
    [3, 3],
    [3.1, 3],
  ])('%f → %f', (position, kept) => expect(clampPosition(position, COUNT)).toBe(kept));

  test('a pager without pages stands at 0', () => expect(clampPosition(2, 0)).toBe(0));
});

describe('nearestPage', () => {
  test.each([
    [0.49, 0],
    [0.5, 1],
    [1.6, 2],
    [-1, 0],
    [9, 3],
  ])('%f → %i', (position, page) => expect(nearestPage(position, COUNT)).toBe(page));
});

describe('dragPosition', () => {
  const drag = (translation: number, active = 1, from = active) =>
    dragPosition({ from, active, translation, width: WIDTH, count: COUNT });

  test('a finger to the left brings the next page, to the right the previous one', () => {
    expect(drag(-100)).toBe(1.25);
    expect(drag(100)).toBe(0.75);
    expect(drag(0)).toBe(1);
  });

  test('one drag goes one page at most', () => {
    expect(drag(-WIDTH * 3)).toBe(2);
    expect(drag(WIDTH * 3, 3)).toBe(2);
  });

  test('nothing before the first page or after the last', () => {
    expect(drag(100, 0)).toBe(0);
    expect(drag(-100, 3)).toBe(3);
  });

  test('pages caught on the move go on from where they are', () => expect(drag(-40, 1, 0.7)).toBeCloseTo(0.8));

  test('stays in place until the width is known', () =>
    expect(dragPosition({ from: 1, active: 1, translation: -50, width: 0, count: COUNT })).toBe(1));
});

describe('pageVelocity', () => {
  test('is in pages per second, against the finger', () => {
    expect(pageVelocity(-800, WIDTH)).toBe(2);
    expect(pageVelocity(200, WIDTH)).toBe(-0.5);
    expect(pageVelocity(0, WIDTH)).toBe(0);
  });

  test('is 0 until the width is known', () => expect(pageVelocity(-800, 0)).toBe(0));
});

describe('releasePage', () => {
  const fling = motion.fling;
  const release = (position: number, velocity: number, active = 1) =>
    releasePage({ position, active, velocity, fling, count: COUNT });

  test.each([
    ['less than half way: back', 1.4, 1],
    ['more than half way: the next page', 1.6, 2],
    ['less than half way to the right: back', 0.6, 1],
    ['more than half way to the right: the previous page', 0.4, 0],
  ])('slow, %s', (_, position, page) => {
    expect(release(position, 0)).toBe(page);
    expect(release(position, fling - 1)).toBe(page);
    expect(release(position, 1 - fling)).toBe(page);
  });

  test('a fling turns the page after a short way', () => {
    expect(release(1.1, -fling)).toBe(2);
    expect(release(0.9, fling)).toBe(0);
  });

  test('a fling back returns to the open page and does not pass it', () => {
    expect(release(1.8, fling)).toBe(1);
    expect(release(0.2, -fling)).toBe(1);
  });

  test('a fling at either end stays there', () => {
    expect(release(0, fling, 0)).toBe(0);
    expect(release(3, -fling, 3)).toBe(3);
  });

  test('a page caught far from the open one still opens a neighbour at most', () => {
    expect(release(3, 0, 1)).toBe(2);
    expect(release(0, 0, 2)).toBe(1);
  });
});

describe('thumbPosition', () => {
  test('the middle of every tab of the bottom bar is its page', () => {
    expect([50, 150, 250, 350].map((x) => thumbPosition(x, WIDTH, COUNT))).toEqual([0, 1, 2, 3]);
  });

  test('follows the finger between tabs and stops at the ends', () => {
    expect(thumbPosition(200, WIDTH, COUNT)).toBe(1.5);
    expect(thumbPosition(0, WIDTH, COUNT)).toBe(0);
    expect(thumbPosition(WIDTH + 50, WIDTH, COUNT)).toBe(3);
  });

  test('counts the padding and the gaps of SlidingTabs', () => {
    const pad = spacing.xs;
    const width = 358;
    const tab = (width - pad * 2 - pad * 2) / 3; // the tab width in SlidingTabs.tsx
    const middle = (index: number) => pad + index * (tab + pad) + tab / 2;
    for (const index of [0, 1, 2]) expect(thumbPosition(middle(index), width, 3, pad)).toBeCloseTo(index);
  });

  test('is 0 until the bar is measured, and for a bar without tabs', () => {
    expect(thumbPosition(50, 0, COUNT)).toBe(0);
    expect(thumbPosition(50, 0, 3, spacing.xs)).toBe(0);
    expect(thumbPosition(0, 0, 0)).toBe(0);
  });
});

describe('focusedPage', () => {
  const state = (index: number, ...names: string[]) => ({ index, routes: names.map((name) => ({ name })) });

  test('goes by the order of the tabs, not of the visits', () => {
    expect(focusedPage(TABS, state(1, 'words', 'profile'))).toBe(3);
    expect(focusedPage(TABS, state(2, 'words', 'profile', 'test'))).toBe(1);
  });

  test('an unknown or missing route is the first page', () => {
    expect(focusedPage(TABS, state(0, 'other'))).toBe(0);
    expect(focusedPage(TABS, state(0))).toBe(0);
  });
});

test('isNearby: the open page and its neighbours', () => {
  expect([0, 1, 2, 3].map((page) => isNearby(page, 1))).toEqual([true, true, true, false]);
  expect([0, 1, 2, 3].map((page) => isNearby(page, 3))).toEqual([false, false, true, true]);
});

describe('nextToMount', () => {
  test('the following page first, then the previous one, then nothing', () => {
    expect(nextToMount(2, [2], COUNT)).toBe(3);
    expect(nextToMount(2, [2, 3], COUNT)).toBe(1);
    expect(nextToMount(2, [1, 2, 3], COUNT)).toBeNull();
  });

  test('never outside the pages', () => {
    expect(nextToMount(3, [3], COUNT)).toBe(2);
    expect(nextToMount(0, [0, 1], COUNT)).toBeNull();
    expect(nextToMount(0, [0], 1)).toBeNull();
  });
});

describe('mountedPages', () => {
  test('the router keeps visited and preloaded tabs in the order they came', () => {
    expect(mountedPages(TABS, [{ name: 'words' }, { name: 'profile' }, { name: 'progress' }])).toEqual([0, 3, 2]);
  });

  test('a route that is not a tab is no page', () => {
    expect(mountedPages(TABS, [{ name: '+not-found' }, { name: 'test' }])).toEqual([1]);
  });
});

describe('pageState', () => {
  const states = (active: number, shown = active) => TABS.map((_, page) => pageState(page, active, shown));

  test.each([
    [0, ['open', 'near', 'away', 'away']],
    [1, ['near', 'open', 'near', 'away']],
    [3, ['away', 'away', 'near', 'open']],
  ])('on page %i', (active, expected) => expect(states(active)).toEqual(expected));

  test('one page is open, whatever is still on the screen', () => {
    for (const active of [0, 1, 2, 3]) {
      for (const shown of [0, 1, 2, 3]) {
        expect(states(active, shown).filter((state) => state === 'open')).toHaveLength(1);
        expect(pageState(active, active, shown)).toBe('open');
      }
    }
  });

  test('the page that was on the screen stays attached until the row has moved', () => {
    expect(states(3, 0)).toEqual(['near', 'away', 'near', 'open']);
    expect(states(3, 3)).toEqual(['away', 'away', 'near', 'open']);
  });
});

// Presses one after another, each with time to mount what it needs.
test('mounting through a visit: the open tab, then its neighbours, and nothing is unmounted', () => {
  const routes: { name: string }[] = [];
  const order: string[] = [];
  const visit = (active: number) => {
    const mount = (page: number) => {
      if (routes.some((route) => route.name === TABS[page])) return;
      routes.push({ name: TABS[page] });
      order.push(TABS[page]);
    };
    mount(active);
    for (;;) {
      const next = nextToMount(active, mountedPages(TABS, routes), COUNT);
      if (next === null) break;
      mount(next);
    }
    expect(focusedPage(TABS, { index: routes.findIndex((r) => r.name === TABS[active]), routes })).toBe(active);
  };
  visit(0);
  expect(order).toEqual(['words', 'test']);
  visit(3);
  expect(order).toEqual(['words', 'test', 'profile', 'progress']);
  visit(0);
  expect(order).toHaveLength(COUNT);
});
