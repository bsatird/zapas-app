// Where a drag of the whole screen may begin (docs/16-stage-12.md). Pure, without React Native;
// `'worklet'` lets a gesture call these on the UI thread and means nothing anywhere else.

/**
 * The part of a page that takes the drag, as the `hitSlop` of the gesture: all of it (null), or a
 * strip at the right edge. A touch outside never reaches the gesture. A strip of 0 takes none.
 */
export function screenHitSlop(edgeOnly: boolean, strip: number): { right: number; width: number } | null {
  return edgeOnly ? { right: 0, width: strip } : null;
}

/** A view on the screen, as measure() of Reanimated gives it. */
export type Box = { pageX: number; pageY: number; width: number; height: number };

/** Whether a point lies in a box; both are counted from the same corner. */
export function touchesZone(x: number, y: number, { pageX, pageY, width, height }: Box): boolean {
  'worklet';
  return x >= pageX && x < pageX + width && y >= pageY && y < pageY + height;
}

export type ScreenTouch = {
  x: number; // of the finger in the window the pages are seen through, pt
  y: number;
  position: number; // where the row of pages stands now, in pages
  active: number; // the open page
  width: number; // of a page, pt
  row: Box | null; // the row of pages; null when it cannot be measured
  zones: readonly (Box | null)[]; // controls of the open page that answer presses only
};

/**
 * Whether a finger that has just come down may drag the page. Controls are compared with the row
 * they move in and not with the screen: both are measured at the same moment, so it does not matter
 * whether the pages were moving then. When in doubt, the control keeps its touch.
 */
export function startsDrag({ x, y, position, active, width, row, zones }: ScreenTouch): boolean {
  'worklet';
  if (width <= 0) return false;
  // Farther than a neighbour the drag would have to jump (dragPosition). In a moment they are near.
  if (Math.abs(position - active) > 1) return false;
  if (zones.length === 0) return true;
  if (row === null) return false;
  const left = row.pageX + position * width + x;
  const top = row.pageY + y;
  return !zones.some((zone) => zone !== null && touchesZone(left, top, zone));
}
