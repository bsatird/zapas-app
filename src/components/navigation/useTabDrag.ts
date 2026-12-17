// The position shared by the pages and by the pill of the bottom bar, and the two drags that move
// them: of the pill and of the screen itself (docs/16-stage-12.md, decisions 118 and 124).
// Everything that follows the finger runs on the UI thread. React renders once when the pill is
// taken and once when all is at rest; a drag of the screen needs no render until a tab opens.
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Keyboard } from 'react-native';
import {
  GestureStateManager,
  usePanGesture,
  type GestureTouchEvent,
  type PanGesture,
} from 'react-native-gesture-handler';
import { measure, useAnimatedReaction, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN, scheduleOnUI } from 'react-native-worklets';

import type { TabTick } from '../../feedback/tabTick';
import {
  clampPosition,
  crossedPage,
  dragPosition,
  nearestPage,
  pageVelocity,
  releasePage,
  releaseThumb,
  thumbPosition,
} from '../../navigation/pager';
import { screenHitSlop, startsDrag } from '../../navigation/screenDrag';
import { motion, sizes, spacing } from '../../theme';
import { pageSpring, settlePage, springTo, stableSpring, useReducedMotion } from '../../theme/motion';
import type { Zones } from './PressZone';

type Options = {
  active: number;
  count: number;
  width: number; // of the bar and of a page, pt
  tick: TabTick;
  /** The open page gives only the strip at its right edge to the drag of the screen. */
  edgeOnly: boolean;
  zones: Zones; // controls where that drag does not begin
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

export function useTabDrag({ active, count, width, tick, edgeOnly, zones, onOpen }: Options) {
  const reduced = useReducedMotion(); // a change renders again, and the springs below follow it
  const toRest = pageSpring();
  const quick = stableSpring('press');

  const position = useSharedValue(active);
  const slide = useSharedValue(0);
  const lit = useSharedValue(active);
  const held = useSharedValue(0);
  const holder = useSharedValue<'pill' | 'screen' | null>(null); // which drag moves the pages now
  const target = useSharedValue(active); // the place under the finger
  const grip = useSharedValue(0); // how far from that place the pill was taken; soon 0
  const crossed = useSharedValue(active); // the tab the finger was last felt to come to
  const opened = useSharedValue(active); // the open tab, as the UI thread knows it
  const start = useSharedValue({ from: active, active }); // where a drag of the screen began

  // From the touch of the pill until all is at rest any page may pass by, so all are on the screen.
  // A drag of the screen goes to a neighbour at most, and those are there already.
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
        if (holder.get() !== null) return; // opened from code under the finger: the release decides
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
  }, [active, holder, lit, opened, position, slide]);

  const configs = useMemo(() => {
    const take = (by: 'pill' | 'screen') => {
      taken.current = true;
      Keyboard.dismiss();
      latest.current.tick.grab();
      if (by === 'pill') setMoving(true);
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
    /** Pages, pill and lit tab at `place`; a border the finger passes at `finger` is felt. */
    const moveTo = (place: number, finger: number) => {
      'worklet';
      position.set(place);
      lit.set(place);
      const page = crossedPage(crossed.get(), finger, count);
      if (page === crossed.get()) return;
      crossed.set(page);
      scheduleOnRN(cross);
    };
    /** The finger is up: the row goes to `page`, and the tab opens now, not when it gets there. */
    const letGo = (page: number, speed: number, canceled: boolean) => {
      'worklet';
      holder.set(null);
      opened.set(page);
      lit.set(page);
      position.set(
        settlePage(page, speed, toRest, (finished) => {
          'worklet';
          if (finished) scheduleOnRN(stop);
        }),
      );
      if (!canceled && page !== crossed.get()) scheduleOnRN(cross);
      scheduleOnRN(drop, page);
    };

    /** The pill under the finger at `x`, or on its way there when it was taken from afar. */
    const follow = (x: number) => {
      'worklet';
      target.set(thumbPosition(x, width, count));
      moveTo(clampPosition(target.get() + grip.get(), count), target.get());
    };
    const ofPill = {
      // A short press stays a press, and a swipe up from the bottom edge is the system's.
      activeOffsetX: [-spacing.sm, spacing.sm] as [number, number],
      failOffsetY: [-spacing.md, spacing.md] as [number, number],
      maxPointers: 1,
      onActivate: ({ x }: { x: number }) => {
        'worklet';
        if (holder.get() !== null) return; // another finger moves the screen
        holder.set('pill');
        crossed.set(nearestPage(position.get(), count));
        grip.set(position.get() - thumbPosition(x, width, count));
        grip.set(springTo(0, quick));
        held.set(springTo(1, quick));
        scheduleOnRN(take, 'pill');
        follow(x);
      },
      onUpdate: ({ x }: { x: number }) => {
        'worklet';
        if (holder.get() === 'pill') follow(x);
      },
      onDeactivate: ({ x, velocityX, canceled }: { x: number; velocityX: number; canceled: boolean }) => {
        'worklet';
        if (holder.get() !== 'pill') return;
        const page = canceled
          ? opened.get()
          : releaseThumb({ x, velocity: velocityX, width, fling: motion.fling, count });
        const speed = canceled ? 0 : pageVelocity(0 - velocityX, width / count);
        held.set(springTo(0, toRest));
        letGo(page, speed, canceled);
      },
    };

    const ofScreen = {
      // Scrolling wins: the finger must go clearly to the side, and a vertical way ends the gesture.
      activeOffsetX: [-sizes.swipeStart, sizes.swipeStart] as [number, number],
      failOffsetY: [-spacing.md, spacing.md] as [number, number],
      maxPointers: 1,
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
        if (holder.get() !== null || !startsDrag(touch)) GestureStateManager.fail(handlerTag);
      },
      onActivate: () => {
        'worklet';
        if (holder.get() !== null) return; // another finger has taken the pill meanwhile
        holder.set('screen');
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
    return { ofPill, ofScreen };
  }, [count, width, quick, toRest, position, lit, held, holder, target, grip, crossed, opened, start, zones]);
  const gesture = usePanGesture(configs.ofPill);
  const screen = usePanGesture(
    useMemo(
      () => ({ ...configs.ofScreen, hitSlop: screenHitSlop(edgeOnly, sizes.edgeDrag) }),
      [configs, edgeOnly],
    ),
  );

  // The pill taken from afar comes to a finger that stands still, too.
  useAnimatedReaction(
    () => grip.get(),
    (rest) => {
      if (holder.get() !== 'pill') return;
      position.set(clampPosition(target.get() + rest, count));
      lit.set(position.get());
    },
  );

  return { pill: { position, slide, lit, held, reduced, gesture } satisfies Pill, screen, moving, shown };
}
