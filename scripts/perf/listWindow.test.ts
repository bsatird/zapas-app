// How many rows the «Слова» list really keeps mounted on a fast fling: FlashList's own window and
// recycling code runs here, with the rows measured as on the phone (docs/15-stage-10b-log.md, крок 8).
// It reads the library's internals, so it lives in the bench and not in `npm test`.
import { RecyclerViewManager } from '@shopify/flash-list/dist/recyclerview/RecyclerViewManager';
import type { ConsecutiveNumbers } from '@shopify/flash-list/dist/recyclerview/helpers/ConsecutiveNumbers';

import { sizes, spacing } from '../../src/theme';

const ROW = sizes.row + spacing.sm; // WordRow: the card and the margin under it
const WIDTH = 390;
const VIEWPORT = 560; // between the search bar and the tab bar
const FRAME = 16;

type Item = { id: number };

function openList(length: number) {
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
