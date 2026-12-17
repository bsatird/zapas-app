import { sizes, spacing } from '../theme';
import { screenHitSlop, startsDrag, touchesZone, type Box, type ScreenTouch } from './screenDrag';

const WIDTH = 390;
const HEIGHT = 700;

describe('screenHitSlop: where on a page a finger may begin', () => {
  test('anywhere, unless the page gives only its right edge', () => {
    expect(screenHitSlop(false, spacing.md)).toBeNull();
    expect(screenHitSlop(true, spacing.md)).toEqual({ right: 0, width: spacing.md });
  });

  test('a strip of 0 is a page without the gesture, not a page that gives all of itself', () => {
    expect(screenHitSlop(true, 0)).toEqual({ right: 0, width: 0 });
  });

  // WordRow has spacing.md on both sides: a wider strip would take the swipes of the rows.
  test('the strip of «Слова» does not reach the word rows', () => {
    expect(sizes.edgeDrag).toBeLessThanOrEqual(spacing.md);
  });
});

const box = (pageX: number, pageY: number, width: number, height: number): Box => ({ pageX, pageY, width, height });

describe('touchesZone', () => {
  const zone = box(300, 200, 50, 30);

  test.each([
    ['in the middle', 325, 215, true],
    ['on the first point', 300, 200, true],
    ['just past the right side', 350, 215, false],
    ['just past the bottom', 325, 230, false],
    ['to the left', 299, 215, false],
    ['above', 325, 199, false],
  ])('%s', (_, x, y, inside) => expect(touchesZone(x, y, zone)).toBe(inside));
});

describe('startsDrag', () => {
  const ACTIVE = 3;
  const TOP = 59; // the pages may begin below something: only the distance from the row counts
  /** The row of four pages as measure() sees it while it stands at `position`. */
  const rowAt = (position: number) => box(-position * WIDTH, TOP, WIDTH * 4, HEIGHT);
  /** A switch on the open page, 300 pt from its left side and 200 from its top. */
  const switchAt = (position: number) => box((ACTIVE - position) * WIDTH + 300, TOP + 200, 51, 31);
  const touch = (change: Partial<ScreenTouch> = {}) =>
    startsDrag({
      x: 320,
      y: 210,
      position: ACTIVE,
      active: ACTIVE,
      width: WIDTH,
      row: rowAt(ACTIVE),
      zones: [switchAt(ACTIVE)],
      ...change,
    });

  test('not on a control: it keeps its own touches', () => expect(touch()).toBe(false));

  test('beside the control, at the same height', () => expect(touch({ x: 100 })).toBe(true));

  test('anywhere on a page without controls', () => expect(touch({ zones: [] })).toBe(true));

  test('every control of the page counts', () => {
    const second = box(20, TOP + 400, 350, 52);
    const zones = [switchAt(ACTIVE), second];
    expect(touch({ zones, x: 100, y: 420 })).toBe(false);
    expect(touch({ zones, x: 100, y: 300 })).toBe(true);
  });

  test('pages caught on the move: the control is where it is seen', () => {
    // Half a page to go: the switch stands at 300 + 195, off the screen, and under 320 is the page.
    const moving = { position: 2.5, row: rowAt(2.5), zones: [switchAt(2.5)] };
    expect(touch(moving)).toBe(true);
    const near = { position: 2.95, row: rowAt(2.95), zones: [switchAt(2.95)] };
    expect(touch({ ...near, x: 300 + 0.05 * WIDTH + 5 })).toBe(false);
  });

  test('the measured place of the row may be a moment old: only the place in the row counts', () => {
    expect(touch({ row: rowAt(2), zones: [switchAt(2)] })).toBe(false);
    expect(touch({ row: rowAt(2), zones: [switchAt(2)], x: 100 })).toBe(true);
  });

  test('a control that is not drawn is no obstacle', () => expect(touch({ zones: [null] })).toBe(true));

  test('while the row is not measured, a page with controls keeps its touches', () => {
    expect(touch({ row: null })).toBe(false);
    expect(touch({ row: null, zones: [] })).toBe(true);
  });

  test('not while far pages pass by: a drag keeps to the neighbours, and the row would jump', () => {
    expect(touch({ position: 1.4, zones: [] })).toBe(false);
    expect(touch({ position: 2, zones: [] })).toBe(true);
  });

  test('not until the width is known', () => expect(touch({ width: 0, zones: [] })).toBe(false));
});
