// The position shared by the pages and by the pill of the bottom bar, and the two drags that move
// them: of the pill (./usePillDrag.ts) and of the screen itself (docs/16-stage-12.md, decisions 118
// and 124). A drag of the screen needs no render until a tab opens.
import { useLayoutEffect, useMemo, useState } from 'react';
import { GestureStateManager, usePanGesture, type GestureTouchEvent } from 'react-native-gesture-handler';
import { measure, useSharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import type { TabTick } from '../../feedback/tabTick';
import { dragPosition, nearestPage, pageVelocity, releasePage } from '../../navigation/pager';
import { screenHitSlop, startsDrag } from '../../navigation/screenDrag';
import { motion, sizes, spacing } from '../../theme';
import type { Zones } from './PressZone';
import { usePillDrag, type DragLock } from './usePillDrag';

export type { Pill } from './usePillDrag';

type Options = {
  active: number;
  count: number;
  width: number; // of the bar and of a page, pt
  tick: TabTick;
  lock: DragLock; // shared with the drags inside the pages
  /** The open page gives only the strip at its right edge to the drag of the screen. */
  edgeOnly: boolean;
  zones: Zones; // controls where that drag does not begin
  onOpen: (page: number) => void;
};

export function useTabDrag({ active, count, width, tick, lock, edgeOnly, zones, onOpen }: Options) {
  // While the pill is `moving` any page may pass by, so all are on the screen. A drag of the screen
  // goes to a neighbour at most, and those are there already.
  const { pill, moving, drag, state } = usePillDrag({ active, count, width, tick, lock, onOpen });
  const start = useSharedValue({ from: active, active }); // where a drag of the screen began

  // The page the row stood at before the tab changed: it stays on the screen for one more frame.
  const [shown, setShown] = useState(active);
  useLayoutEffect(() => {
    const frame = requestAnimationFrame(() => setShown(active));
    return () => cancelAnimationFrame(frame);
  }, [active]);

  const ofScreen = useMemo(() => {
    const { position, holder, crossed, opened } = state;
    const { take, claim, moveTo, letGo } = drag;
    return {
      // Scrolling wins: the finger must go clearly to the side, and a vertical way ends the gesture.
      activeOffsetX: [-sizes.swipeStart, sizes.swipeStart] as [number, number],
      failOffsetY: [-spacing.md, spacing.md] as [number, number],
      maxPointers: 1,
      hitSlop: screenHitSlop(edgeOnly, sizes.edgeDrag),
      // A finger on a control is let go before it has moved, so nothing takes the touch away from it.
      onTouchesDown: ({ handlerTag, numberOfTouches, changedTouches }: GestureTouchEvent) => {
        'worklet';
        if (numberOfTouches !== 1) return;
        const { x, y } = changedTouches[0];
        const page = opened.get();
        const onPage = zones.list.get().filter((zone) => zone.page === page);
        const touch = {
          x,
          y,
          position: position.get(),
          active: page,
          width,
          row: onPage.length > 0 ? measure(zones.row) : null,
          zones: onPage.map((zone) => measure(zone.view)),
        };
        // Another finger already moves a pill: the one that began first leads.
        if (lock.get() || !startsDrag(touch)) GestureStateManager.fail(handlerTag);
      },
      onActivate: () => {
        'worklet';
        if (!claim('screen')) return; // another finger has taken a pill meanwhile
        const from = position.get();
        start.set({ from, active: opened.get() });
        crossed.set(nearestPage(from, count));
        position.set(from); // caught on the move, the row stops under the finger
        scheduleOnRN(take, 'screen');
      },
      // The translation is counted from the place where the gesture began to act, not from the
      // touch: the pages do not jump by the first 20 pt.
      onUpdate: ({ translationX }: { translationX: number }) => {
        'worklet';
        if (holder.get() !== 'screen') return;
        const place = dragPosition({ ...start.get(), translation: translationX, width, count });
        moveTo(place, place);
      },
      onDeactivate: ({ velocityX, canceled }: { velocityX: number; canceled: boolean }) => {
        'worklet';
        if (holder.get() !== 'screen') return;
        const page = canceled
          ? opened.get()
          : releasePage({
              position: position.get(),
              active: start.get().active,
              velocity: velocityX,
              fling: motion.fling,
              count,
            });
        letGo(page, canceled ? 0 : pageVelocity(velocityX, width), canceled);
      },
    };
  }, [state, drag, count, width, edgeOnly, lock, start, zones]);
  const screen = usePanGesture(ofScreen);

  return { pill, screen, moving, shown };
}
