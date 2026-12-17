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
import { useEffect, useLayoutEffect, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { Screen, ScreenContainer } from 'react-native-screens';

import { focusedPage, mountedPages, nextToMount, pageState } from '../../navigation/pager';
import { themed } from '../../theme/useTheme';
import { TabBar, type TabItem } from './TabBar';

type Props = {
  tabs: readonly TabItem[];
  /** The first screen is drawn: from now on the neighbours may be mounted ahead of time. */
  settled: boolean;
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

function PagerContent({ state, descriptors, actions, routeNames, preload, tabs, settled }: ContentProps) {
  useReconcileTabHistory();
  const styles = useStyles();
  const { width } = useWindowDimensions();
  const active = focusedPage(routeNames, state);

  // Where the row of pages stands, in pages. A press moves it at once, without an animation.
  const position = useSharedValue(active);
  const row = useAnimatedStyle(() => ({ transform: [{ translateX: -position.value * width }] }));
  const [shown, setShown] = useState(active);
  useLayoutEffect(() => {
    position.value = active;
    // By the next frame the row has moved, and the page it left may be taken off the screen.
    const frame = requestAnimationFrame(() => setShown(active));
    return () => cancelAnimationFrame(frame);
  }, [active, position]);

  // Neighbours come one at a time: a mounted one is in `state.routes`, and that asks for the next.
  const next = settled ? nextToMount(active, mountedPages(routeNames, state.routes), routeNames.length) : null;
  useEffect(() => {
    if (next === null) return;
    return whenIdle(() => preload(routeNames[next]));
    // Other props are new on every render and would only put the mounting off.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [next]);

  return (
    <View style={styles.root}>
      <View style={styles.window}>
        <Animated.View style={[styles.row, { width: width * routeNames.length }, row]}>
          {routeNames.map((name, page) => {
            const route = state.routes.find((item) => item.name === name);
            if (!route) return null;
            const kind = pageState(page, active, shown);
            const open = kind === 'open';
            return (
              <View
                key={name}
                collapsable={false}
                aria-hidden={!open}
                pointerEvents={open ? 'auto' : 'none'}
                style={[styles.page, { left: page * width, width }]}>
                <ScreenContainer style={styles.root}>
                  <Screen activityState={ACTIVITY[kind]} freezeOnBlur={false} style={StyleSheet.absoluteFill}>
                    {descriptors[route.key].render()}
                  </Screen>
                </ScreenContainer>
              </View>
            );
          })}
        </Animated.View>
      </View>
      <TabBar tabs={tabs} active={active} onSelect={(page) => actions.navigate(routeNames[page])} />
    </View>
  );
}

const Navigator = createStandardRouterNavigator(PagerContent, TabRouter, { createProps: createBaseTabProps });

/** `tabs` in the order of the bar; every name is a file beside the layout. */
export function PagerTabs({ tabs, settled }: Props) {
  return (
    <Navigator tabs={tabs} settled={settled}>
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
