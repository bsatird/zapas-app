// expo-router gives the web version zero safe-area insets (docs/18-pwa.md): the bottom one is put back.
import { act, createElement } from 'react';
import { createRoot } from 'test-renderer'; // comes with jest-expo
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BottomSafeArea } from './BottomSafeArea.web';

type Insets = { top: number; right: number; bottom: number; left: number };
let mockMeasure: (data: { insets: Insets }) => void;
jest.mock('react-native-safe-area-context', () => {
  const { createContext, useContext } = jest.requireActual('react');
  const context = createContext({ top: 0, right: 0, bottom: 0, left: 0 });
  return {
    SafeAreaInsetsContext: context,
    useSafeAreaInsets: () => useContext(context),
    SafeAreaListener: (props: { onChange: typeof mockMeasure; children: unknown }) => {
      mockMeasure = props.onChange;
      return props.children;
    },
  };
});
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

test('the screens get the measured bottom inset; top and sides stay as they were', () => {
  let seen: Insets | undefined;
  function Screen() {
    seen = useSafeAreaInsets();
    return null;
  }
  const root = createRoot();
  act(() => root.render(createElement(BottomSafeArea, null, createElement(Screen))));
  expect(seen).toEqual({ top: 0, right: 0, bottom: 0, left: 0 });

  act(() => mockMeasure({ insets: { top: 59, right: 4, bottom: 34, left: 4 } }));
  expect(seen).toEqual({ top: 0, right: 0, bottom: 34, left: 0 });
  act(() => root.unmount());
});
