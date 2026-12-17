// Controls that answer presses only, and the drag of the screen that must not begin on them
// (docs/16-stage-12.md): switches, the time, tracks with a choice. Such a control is wrapped in a
// PressZone; useTabDrag.ts measures the zones of the open page when a finger comes down.
import { createContext, useContext, useLayoutEffect, useMemo, useRef } from 'react';
import type { View, ViewProps } from 'react-native';
import Animated, { useAnimatedRef, useSharedValue, type AnimatedRef, type SharedValue } from 'react-native-reanimated';

type Zone = { page: number; view: AnimatedRef<View> };
/** Adds a zone to a page and returns the way to take it away. */
type Register = (view: AnimatedRef<View>) => () => void;

const PageZones = createContext<Register | null>(null);

/** Around the content of a page; its value comes from usePressZones(). */
export const PageZonesProvider = PageZones.Provider;

export type Zones = {
  /** The row of pages: zones are found by their place in it. */
  row: AnimatedRef<View>;
  list: SharedValue<readonly Zone[]>;
};

export function usePressZones(count: number, row: AnimatedRef<View>) {
  const list = useSharedValue<readonly Zone[]>([]);
  const all = useRef<readonly Zone[]>([]);
  const registers = useMemo(() => {
    const set = (next: readonly Zone[]) => {
      all.current = next;
      list.set(next);
    };
    return Array.from({ length: count }, (_, page): Register => (view) => {
      const zone = { page, view };
      set([...all.current, zone]);
      return () => set(all.current.filter((item) => item !== zone));
    });
  }, [count, list]);
  const zones = useMemo<Zones>(() => ({ row, list }), [row, list]);
  return { zones, registers };
}

/** A View whose touches never drag the screen. Outside the tabs it is only a View. */
export function PressZone(props: ViewProps) {
  const register = useContext(PageZones);
  const view = useAnimatedRef<View>();
  useLayoutEffect(() => register?.(view), [register, view]);
  return <Animated.View {...props} ref={view} collapsable={false} />;
}
