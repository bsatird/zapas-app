// A pill that a finger drags along a row of tabs, and the one position it moves (docs/16-stage-12.md):
// the bottom bar, where the pages go with it (./useTabDrag.ts), and the switch «Словник / Вивчаю /
// Знаю» (app/(tabs)/words.tsx). Everything that follows the finger runs on the UI thread. React
// renders once when the pill is taken and once when all is at rest.
import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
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
  thumbStep,
} from '../../navigation/pager';
import { motion, spacing } from '../../theme';
import { pageSpring, settlePage, springTo, stableSpring, useReducedMotion } from '../../theme/motion';

/** True while a finger moves a pill or the pages: one drag at a time, whoever began first. */
export type DragLock = SharedValue<boolean>;

type Drags = { lock: DragLock; tick: TabTick };

const DragsContext = createContext<Drags | null>(null);

/** Around the pages of the tab navigator: drags inside them share its lock and its tap. */
export const DragsProvider = DragsContext.Provider;

const silent: TabTick = { grab: () => undefined, cross: () => undefined };

/** The lock and the tap of the tabs; outside them, a lock of its own and no tap. */
export function useDrags(): Drags {
  const own = useSharedValue(false);
  const drags = useContext(DragsContext);
  return useMemo(() => drags ?? { lock: own, tick: silent }, [drags, own]);
}

type Options = {
  active: number;
  count: number;
  width: number; // of the track the pill moves along, pt
  pad?: number; // the padding of the track and the gap between its tabs (SlidingTabs); 0 on the bar
  tick: TabTick;
  lock: DragLock;
  onOpen: (page: number) => void;
};

export type Pill = {
  /** Where the pill (and the row of pages) stands, in tabs. The pill is seen at `position + slide`. */
  position: SharedValue<number>;
  /** After a press the page is there at once, and the pill is still this far from it. */
  slide: SharedValue<number>;
  /** The position whose nearest tab is lit: the pill's under a finger, otherwise the open tab. */
  lit: SharedValue<number>;
  /** 1 while a finger holds the pill, 0 when it lies in the track. */
  held: SharedValue<number>;
  reduced: boolean;
  gesture: PanGesture;
};

/** Which drag moves the position now. */
export type Holder = 'pill' | 'screen' | null;

export function usePillDrag({ active, count, width, pad = 0, tick, lock, onOpen }: Options) {
  const reduced = useReducedMotion(); // a change renders again, and the springs below follow it
  const toRest = pageSpring();
  const quick = stableSpring('press');

  const position = useSharedValue(active);
  const slide = useSharedValue(0);
  const lit = useSharedValue(active);
  const held = useSharedValue(0);
  const holder = useSharedValue<Holder>(null);
  const target = useSharedValue(active); // the place under the finger
  const grip = useSharedValue(0); // how far from that place the pill was taken; soon 0
  const crossed = useSharedValue(active); // the tab the finger was last felt to come to
  const opened = useSharedValue(active); // the open tab, as the UI thread knows it

  // From the touch of the pill until all is at rest the pill may pass any tab.
  const [moving, setMoving] = useState(false);
  const taken = useRef(false);
  const dropped = useRef<number | null>(null); // the tab a drag has opened: the pill is on its way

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
        slide.set(settlePage(0, 0, spring)); // …and slides to the tab that is already open
      });
    }
    const frame = requestAnimationFrame(() => {
      if (!byDrag && !taken.current) setMoving(false);
    });
    return () => cancelAnimationFrame(frame);
  }, [active, holder, lit, opened, position, slide]);

  // Gone under a finger (the screen closed): the others may be dragged again.
  useEffect(
    () => () =>
      scheduleOnUI(() => {
        'worklet';
        if (holder.get() === null) return;
        holder.set(null);
        lock.set(false);
      }),
    [holder, lock],
  );

  const drag = useMemo(() => {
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
    /** The position is `by`'s now, unless another finger already moves something. */
    const claim = (by: 'pill' | 'screen') => {
      'worklet';
      if (lock.get()) return false;
      lock.set(true);
      holder.set(by);
      return true;
    };
    /** Pill, pages and lit tab at `place`; a border the finger passes at `finger` is felt. */
    const moveTo = (place: number, finger: number) => {
      'worklet';
      position.set(place);
      lit.set(place);
      const page = crossedPage(crossed.get(), finger, count);
      if (page === crossed.get()) return;
      crossed.set(page);
      scheduleOnRN(cross);
    };
    /** The finger is up: the pill goes to `page`, and the tab opens now, not when it gets there. */
    const letGo = (page: number, speed: number, canceled: boolean) => {
      'worklet';
      holder.set(null);
      lock.set(false);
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
    return { take, claim, moveTo, letGo };
  }, [count, toRest, lock, position, lit, holder, crossed, opened]);

  const ofPill = useMemo(() => {
    const { take, claim, moveTo, letGo } = drag;
    /** The pill under the finger at `x`, or on its way there when it was taken from afar. */
    const follow = (x: number) => {
      'worklet';
      target.set(thumbPosition(x, width, count, pad));
      moveTo(clampPosition(target.get() + grip.get(), count), target.get());
    };
    return {
      // A short press stays a press, and a swipe up from the bottom edge is the system's.
      activeOffsetX: [-spacing.sm, spacing.sm] as [number, number],
      failOffsetY: [-spacing.md, spacing.md] as [number, number],
      maxPointers: 1,
      onActivate: ({ x }: { x: number }) => {
        'worklet';
        if (!claim('pill')) return; // another finger moves the screen or another pill
        crossed.set(nearestPage(position.get(), count));
        grip.set(position.get() - thumbPosition(x, width, count, pad));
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
          : releaseThumb({ x, velocity: velocityX, width, fling: motion.fling, count, pad });
        const speed = canceled ? 0 : pageVelocity(0 - velocityX, thumbStep(width, count, pad));
        held.set(springTo(0, toRest));
        letGo(page, speed, canceled);
      },
    };
  }, [drag, width, count, pad, quick, toRest, position, held, holder, target, grip, crossed, opened]);
  const gesture = usePanGesture(ofPill);

  // The pill taken from afar comes to a finger that stands still, too.
  useAnimatedReaction(
    () => grip.get(),
    (rest) => {
      if (holder.get() !== 'pill') return;
      position.set(clampPosition(target.get() + rest, count));
      lit.set(position.get());
    },
  );

  const pill = useMemo<Pill>(
    () => ({ position, slide, lit, held, reduced, gesture }),
    [position, slide, lit, held, reduced, gesture],
  );
  const state = useMemo(() => ({ position, holder, crossed, opened }), [position, holder, crossed, opened]);
  return { pill, moving, drag, state };
}
