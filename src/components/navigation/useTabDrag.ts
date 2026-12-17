// The position shared by the pages and by the pill of the bottom bar, and the drag that moves them
// (docs/16-stage-12.md, decision 124). Everything that follows the finger runs on the UI thread;
// React renders once when the pill is taken and once when all is at rest.
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Keyboard } from 'react-native';
import { usePanGesture, type PanGesture } from 'react-native-gesture-handler';
import { useAnimatedReaction, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN, scheduleOnUI } from 'react-native-worklets';

import type { TabTick } from '../../feedback/tabTick';
import {
  clampPosition,
  crossedPage,
  nearestPage,
  pageVelocity,
  releaseThumb,
  thumbPosition,
} from '../../navigation/pager';
import { motion, spacing } from '../../theme';
import { pageSpring, settlePage, springTo, stableSpring, useReducedMotion } from '../../theme/motion';

type Options = {
  active: number;
  count: number;
  width: number; // of the bar and of a page, pt
  tick: TabTick;
  onOpen: (page: number) => void;
};

export type Pill = {
  /** Where the row of pages stands, in pages. The pill stands at `position + slide`. */
  position: SharedValue<number>;
  /** After a press the page is there at once, and the pill is still this far from it. */
  slide: SharedValue<number>;
  /** The position whose nearest tab is lit: the pill's under a finger, otherwise the open tab. */
  lit: SharedValue<number>;
  /** 1 while a finger holds the pill, 0 when it lies in the bar. */
  held: SharedValue<number>;
  reduced: boolean;
  gesture: PanGesture;
};

export function useTabDrag({ active, count, width, tick, onOpen }: Options) {
  const reduced = useReducedMotion(); // a change renders again, and the springs below follow it
  const toRest = pageSpring();
  const quick = stableSpring('press');

  const position = useSharedValue(active);
  const slide = useSharedValue(0);
  const lit = useSharedValue(active);
  const held = useSharedValue(0);
  const dragging = useSharedValue(false);
  const target = useSharedValue(active); // the place under the finger
  const grip = useSharedValue(0); // how far from that place the pill was taken; soon 0
  const crossed = useSharedValue(active); // the tab the finger was last felt to come to
  const opened = useSharedValue(active); // the open tab, as the UI thread knows it

  // From the touch until all is at rest any page may pass by, so all are on the screen.
  const [moving, setMoving] = useState(false);
  // The page the row stood at before the tab changed: it stays on the screen for one more frame.
  const [shown, setShown] = useState(active);
  const taken = useRef(false);
  const dropped = useRef<number | null>(null); // the tab a drag has opened: the row is on its way

  // The gesture is set up once; its handlers in JS use what the last render gave.
  const latest = useRef({ active, tick, onOpen });
  useLayoutEffect(() => {
    latest.current = { active, tick, onOpen };
  });

  useLayoutEffect(() => {
    const byDrag = dropped.current === active;
    dropped.current = null;
    const spring = pageSpring();
    if (!byDrag) {
      scheduleOnUI(() => {
        'worklet';
        opened.set(active);
        if (dragging.get()) return; // opened from code under the finger: the release decides
        slide.set(slide.get() + position.get() - active); // the pill stays where it is seen…
        position.set(active);
        lit.set(active);
        slide.set(settlePage(0, 0, spring)); // …and slides to the page that is already there
      });
    }
    // By the next frame the row has moved, and the page it left may be taken off the screen.
    const frame = requestAnimationFrame(() => {
      setShown(active);
      if (!byDrag && !taken.current) setMoving(false);
    });
    return () => cancelAnimationFrame(frame);
  }, [active, dragging, lit, opened, position, slide]);

  const config = useMemo(() => {
    const take = () => {
      taken.current = true;
      Keyboard.dismiss();
      latest.current.tick.grab();
      setMoving(true);
    };
    const cross = () => latest.current.tick.cross();
    const drop = (page: number) => {
      taken.current = false;
      if (page === latest.current.active) return;
      dropped.current = page;
      latest.current.onOpen(page);
    };
    const stop = () => {
      if (!taken.current) setMoving(false);
    };
    /** The pill under the finger at `x`, or on its way there when it was taken from afar. */
    const follow = (x: number) => {
      'worklet';
      target.set(thumbPosition(x, width, count));
      position.set(clampPosition(target.get() + grip.get(), count));
      lit.set(position.get());
      const page = crossedPage(crossed.get(), target.get(), count);
      if (page === crossed.get()) return;
      crossed.set(page);
      scheduleOnRN(cross);
    };
    return {
      // A short press stays a press, and a swipe up from the bottom edge is the system's.
      activeOffsetX: [-spacing.sm, spacing.sm] as [number, number],
      failOffsetY: [-spacing.md, spacing.md] as [number, number],
      maxPointers: 1,
      onActivate: ({ x }: { x: number }) => {
        'worklet';
        dragging.set(true);
        crossed.set(nearestPage(position.get(), count));
        grip.set(position.get() - thumbPosition(x, width, count));
        grip.set(springTo(0, quick));
        held.set(springTo(1, quick));
        scheduleOnRN(take);
        follow(x);
      },
      onUpdate: ({ x }: { x: number }) => {
        'worklet';
        follow(x);
      },
      onDeactivate: ({ x, velocityX, canceled }: { x: number; velocityX: number; canceled: boolean }) => {
        'worklet';
        dragging.set(false);
        const page = canceled
          ? opened.get()
          : releaseThumb({ x, velocity: velocityX, width, fling: motion.fling, count });
        const speed = canceled ? 0 : pageVelocity(0 - velocityX, width / count);
        opened.set(page);
        lit.set(page);
        held.set(springTo(0, toRest));
        position.set(
          settlePage(page, speed, toRest, (finished) => {
            'worklet';
            if (finished) scheduleOnRN(stop);
          }),
        );
        if (!canceled && page !== crossed.get()) scheduleOnRN(cross);
        scheduleOnRN(drop, page);
      },
    };
  }, [count, width, quick, toRest, position, lit, held, dragging, target, grip, crossed, opened]);
  const gesture = usePanGesture(config);

  // The pill taken from afar comes to a finger that stands still, too.
  useAnimatedReaction(
    () => grip.get(),
    (rest) => {
      if (!dragging.get()) return;
      position.set(clampPosition(target.get() + rest, count));
      lit.set(position.get());
    },
  );

  return { pill: { position, slide, lit, held, reduced, gesture } satisfies Pill, moving, shown };
}
