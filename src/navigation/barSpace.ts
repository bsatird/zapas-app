// The room of the bottom bar around its row of tabs, pt (docs/18-pwa.md).

export type BarExtras = {
  /** Under the labels, on top of the safe area. */
  gap: number;
  /** Above the icons: more for a finger to take the pill by. */
  grab: number;
};

/** `inset` is the bottom safe area, `row` the height of the tabs. Without a safe area nothing is added. */
export function barSpace(inset: number, row: number, { gap, grab }: BarExtras) {
  const above = inset > 0 ? grab : 0;
  const below = inset > 0 ? inset + gap : 0;
  const track = row + above; // what a finger may drag
  return { above, below, track, height: track + below };
}
