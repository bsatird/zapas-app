// Where the pages and the thumb of a tab bar stand while a finger moves them, and where they stop
// (docs/16-stage-12.md). A position is a page number with a fraction: 0.5 is half way between the
// first page and the second. Pure, without React Native; `'worklet'` lets a gesture call these on
// the UI thread and means nothing anywhere else.

/** Keeps a position between the first page and the last one. */
export function clampPosition(position: number, count: number): number {
  'worklet';
  return Math.min(Math.max(position, 0), Math.max(count - 1, 0));
}

/** The page nearest to a position: the tab that is lit, and where a released thumb stops. */
export function nearestPage(position: number, count: number): number {
  'worklet';
  return Math.round(clampPosition(position, count));
}

export type PageDrag = {
  from: number; // the position when the drag began: a fraction if the pages were still moving
  active: number; // the open page: one drag goes to its neighbours and no further
  translation: number; // how far the finger went, pt; to the left is negative
  width: number; // of a page, pt
  count: number;
};

/** The position of pages that follow a finger: the finger goes left, the next page comes in. */
export function dragPosition({ from, active, translation, width, count }: PageDrag): number {
  'worklet';
  if (width <= 0) return clampPosition(from, count);
  const moved = from - translation / width;
  return clampPosition(Math.min(Math.max(moved, active - 1), active + 1), count);
}

/** The speed of pages under a finger, in pages per second, from its speed in pt per second. */
export function pageVelocity(fingerVelocity: number, width: number): number {
  'worklet';
  return width > 0 ? 0 - fingerVelocity / width : 0;
}

export type PageRelease = {
  position: number;
  active: number;
  velocity: number; // of the finger, pt per second; to the left is negative
  fling: number; // the speed that turns the page whatever the distance (motion.fling)
  count: number;
};

/**
 * The page that opens when the finger lets go: a fling decides by its direction, a slow release by
 * the nearer page. A fling back towards the open page returns to it and does not pass it.
 */
export function releasePage({ position, active, velocity, fling, count }: PageRelease): number {
  'worklet';
  if (Math.abs(velocity) < fling) {
    return nearestPage(Math.min(Math.max(position, active - 1), active + 1), count);
  }
  if (velocity < 0) return clampPosition(position < active ? active : active + 1, count);
  return clampPosition(position > active ? active : active - 1, count);
}

/** From one tab to the next along a track, pt: the pill's step, and the measure of its speed. */
export function thumbStep(width: number, count: number, pad = 0): number {
  'worklet';
  return count > 0 ? (width - pad) / count : 0;
}

/**
 * The position that puts the middle of the thumb under a finger at `x`. `pad` is the padding of the
 * track and the gap between its tabs, which are equal in SlidingTabs; the bottom bar has none.
 */
export function thumbPosition(x: number, width: number, count: number, pad = 0): number {
  'worklet';
  const step = thumbStep(width, count, pad);
  if (!(step > 0)) return 0;
  return clampPosition((x - pad / 2) / step - 0.5, count);
}

export type ThumbRelease = {
  x: number; // of the finger on the bar, pt
  velocity: number; // of the finger, pt per second; to the left is negative
  width: number; // of the bar, pt
  fling: number;
  count: number;
  pad?: number; // as in thumbPosition
};

/**
 * The tab where the pill stops when the finger lets go of it. The same rule as for pages, with two
 * differences: the pill goes with the finger and not against it, and one drag passes any number of
 * tabs, so the rule counts from the tab that is nearest now and not from the open one.
 */
export function releaseThumb({ x, velocity, width, fling, count, pad = 0 }: ThumbRelease): number {
  'worklet';
  const position = thumbPosition(x, width, count, pad);
  return releasePage({ position, active: nearestPage(position, count), velocity: 0 - velocity, fling, count });
}

/** 1 for the tab that is lit while the pill stands at `position`, 0 for the others. */
export function tabWeight(page: number, position: number, count: number): 0 | 1 {
  'worklet';
  return page === nearestPage(position, count) ? 1 : 0;
}

/** How far past the border, in tabs, the pill must go to be felt: about 5 pt. */
const CROSS_MARGIN = 0.05;

/**
 * The tab the finger has come to, for the vibration on a border. `last` is the previous answer: a
 * finger that trembles right on the border does not change it.
 */
export function crossedPage(last: number, position: number, count: number): number {
  'worklet';
  return Math.abs(clampPosition(position, count) - last) > 0.5 + CROSS_MARGIN ? nearestPage(position, count) : last;
}

/** The size of the pill: `held` goes from 0 to 1 when it is taken, `lifted` is its size at 1. */
export function thumbScale(held: number, lifted: number, reduced: boolean): number {
  'worklet';
  return reduced ? 1 : 1 + (lifted - 1) * held;
}

/** The page of the focused route. The router keeps visited routes only, in the order of visits. */
export function focusedPage(
  pages: readonly string[],
  state: { index: number; routes: readonly { name: string }[] },
): number {
  return Math.max(0, pages.indexOf(state.routes[state.index]?.name ?? ''));
}

/** Pages that stay attached to the screen: the open one and its neighbours. */
export function isNearby(page: number, active: number): boolean {
  return Math.abs(page - active) <= 1;
}

/**
 * The page to mount next, one at a time, the nearest first and the following one before the
 * previous; null when nothing is missing. Only the neighbours, or `all` while the pill is dragged:
 * it may go to any tab.
 */
export function nextToMount(
  active: number,
  mounted: readonly number[],
  count: number,
  all = false,
): number | null {
  for (let step = 1; step <= (all ? count - 1 : 1); step += 1) {
    const missing = [active + step, active - step].find(
      (page) => page >= 0 && page < count && !mounted.includes(page),
    );
    if (missing !== undefined) return missing;
  }
  return null;
}

/** Pages that are mounted: the router's routes, in the order of visits, as page numbers. */
export function mountedPages(pages: readonly string[], routes: readonly { name: string }[]): number[] {
  return routes.map((route) => pages.indexOf(route.name)).filter((page) => page >= 0);
}

/**
 * - `open`: the page the learner sees. Only this one is read by VoiceOver and takes touches.
 * - `near`: attached beside it, ready to come in, hidden and untouchable.
 * - `away`: mounted, so it keeps its scroll position, but taken off the screen.
 */
export type PageState = 'open' | 'near' | 'away';

/**
 * `shown` is the page the row of pages still stands at: it moves a moment after the tab changes,
 * and until then that page stays attached, so that no empty frame is seen. While the row is
 * `moving` under a finger or comes to rest, any page may pass by, and all of them are attached.
 */
export function pageState(page: number, active: number, shown: number, moving = false): PageState {
  if (page === active) return 'open';
  return moving || isNearby(page, active) || page === shown ? 'near' : 'away';
}
