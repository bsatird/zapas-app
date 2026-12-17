// The navigator of the four tabs: pages side by side in a row, one position for all of them, and
// our own bottom bar (docs/16-stage-12.md, decision 117).
//
// THE ONLY FILE THAT KNOWS HOW EXPO-ROUTER BUILDS A TAB NAVIGATOR. Written against expo-router
// 58.1. After an SDK update run PagerTabs.test.ts, which mounts this file in the real router, and
// check by hand:
// - `TabRouter` is marked internal. It must still keep in `state.routes` only the tabs that were
//   visited or preloaded, in that order, and open a tab on NAVIGATE by its name.
// - `createBaseTabProps` must still give `routeNames` (every tab, in the order of the layout) and
//   `preload`, which adds a tab to `state.routes` without opening it.
// - `unstable_useReconcileTabHistory` may be renamed or go away. The built-in tabs call it too: it
//   stores which tab "back" returns to.
// - `createStandardRouterNavigator` passes `state`, `descriptors`, `actions` to the content, and a
//   screen of a preloaded tab renders through `descriptors[key].render()`.
// - react-native-screens: a ScreenContainer lays every Screen over its whole self, hence one
//   container per page, and `activityState={0}` takes a page off the screen without unmounting it.
import {
  createBaseTabProps,
  createStandardRouterNavigator,
  TabRouter,
  unstable_useReconcileTabHistory as useReconcileTabHistory,
  type NavigatorContentProps,
} from 'expo-router';
import { useEffect, useMemo } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedRef, useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { Screen, ScreenContainer } from 'react-native-screens';

import type { TabTick } from '../../feedback/tabTick';
import { focusedPage, mountedPages, nextToMount, pageState } from '../../navigation/pager';
import { themed } from '../../theme/useTheme';
import { PageZonesProvider, usePressZones } from './PressZone';
import { TabBar, type TabItem } from './TabBar';
import { DragsProvider } from './usePillDrag';
import { useTabDrag } from './useTabDrag';

type Props = {
  tabs: readonly TabItem[];
  /** The first screen is drawn: from now on the neighbours may be mounted ahead of time. */
  settled: boolean;
  /** Told when a drag begins and when it passes from tab to tab. Keeps its identity. */
  tick: TabTick;
};

type ContentProps = NavigatorContentProps<
  object,
  Record<string, never>,
  Props,
  ReturnType<typeof createBaseTabProps>
>;

// The native names of PageState.
const ACTIVITY = { open: 2, near: 1, away: 0 } as const;

/** Runs `task` after the next frame, when JS has nothing more urgent. Returns the way to cancel. */
function whenIdle(task: () => void): () => void {
  let idle: number | undefined;
  const frame = requestAnimationFrame(() => {
    idle = requestIdleCallback(task);
  });
  return () => {
    cancelAnimationFrame(frame);
    if (idle !== undefined) cancelIdleCallback(idle);
  };
}

function PagerContent({ state, descriptors, actions, routeNames, preload, tabs, settled, tick }: ContentProps) {
  useReconcileTabHistory();
  const styles = useStyles();
  const { width } = useWindowDimensions();
  const active = focusedPage(routeNames, state);

  const open = (page: number) => actions.navigate(routeNames[page]);

  // A press moves the row of pages at once; under a finger it goes together with the pill.
  const count = routeNames.length;
  const rowView = useAnimatedRef<View>();
  const { zones, registers } = usePressZones(count, rowView);
  const edgeOnly = tabs.find((tab) => tab.name === routeNames[active])?.dragFromEdge ?? false;
  // One drag at a time: the pill of the bar, the screen, or a pill inside a page («Слова»).
  const lock = useSharedValue(false);
  const drags = useMemo(() => ({ lock, tick }), [lock, tick]);
  const { pill, screen, moving, shown } = useTabDrag({
    active,
    count,
    width,
    tick,
    lock,
    edgeOnly,
    zones,
    onOpen: open,
  });
  const { position } = pill;
  const row = useAnimatedStyle(() => ({ transform: [{ translateX: -position.value * width }] }));

  // Neighbours come one at a time: a mounted one is in `state.routes`, and that asks for the next.
  // A pill under a finger may go to any tab, so then the others come too.
  const next =
    settled || moving
      ? nextToMount(active, mountedPages(routeNames, state.routes), count, moving)
      : null;
  useEffect(() => {
    if (next === null) return;
    return whenIdle(() => preload(routeNames[next]));
    // Other props are new on every render and would only put the mounting off.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [next]);

  return (
    <View style={styles.root}>
      {/* The window stands still while the row moves, and ends above the bar and its safe area. */}
      <GestureDetector gesture={screen}>
        <View collapsable={false} style={styles.window}>
          <Animated.View ref={rowView} style={[styles.row, { width: width * count }, row]}>
            <DragsProvider value={drags}>
              {routeNames.map((name, page) => {
                const route = state.routes.find((item) => item.name === name);
                if (!route) return null;
                const kind = pageState(page, active, shown, moving);
                const isOpen = kind === 'open';
                return (
                  <View
                    key={name}
                    collapsable={false}
                    aria-hidden={!isOpen}
                    pointerEvents={isOpen ? 'auto' : 'none'}
                    style={[styles.page, { left: page * width, width }]}>
                    <ScreenContainer style={styles.root}>
                      <Screen activityState={ACTIVITY[kind]} freezeOnBlur={false} style={StyleSheet.absoluteFill}>
                        <PageZonesProvider value={registers[page]}>
                          {descriptors[route.key].render()}
                        </PageZonesProvider>
                      </Screen>
                    </ScreenContainer>
                  </View>
                );
              })}
            </DragsProvider>
          </Animated.View>
        </View>
      </GestureDetector>
      <TabBar tabs={tabs} active={active} pill={pill} onSelect={open} />
    </View>
  );
}

const Navigator = createStandardRouterNavigator(PagerContent, TabRouter, { createProps: createBaseTabProps });

/** `tabs` in the order of the bar; every name is a file beside the layout. */
export function PagerTabs({ tabs, settled, tick }: Props) {
  return (
    <Navigator tabs={tabs} settled={settled} tick={tick}>
      {tabs.map(({ name }) => (
        <Navigator.Screen key={name} name={name} />
      ))}
    </Navigator>
  );
}

const useStyles = themed(({ colors }) =>
  StyleSheet.create({
    root: { flex: 1 },
    window: { flex: 1, overflow: 'hidden', backgroundColor: colors.bg },
    row: { flex: 1 },
    page: { position: 'absolute', top: 0, bottom: 0 },
  }),
);
