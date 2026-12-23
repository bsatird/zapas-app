// expo-router 58 puts its own provider on the web, and it answers zero for every inset: the bottom bar
// and the bottom buttons stood where iOS takes a swipe for its own (docs/18-pwa.md). Only the bottom
// inset is measured again: the top is handled in public/index.html.
import { useMemo, useState, type ReactNode } from 'react';
import { SafeAreaInsetsContext, SafeAreaListener } from 'react-native-safe-area-context';

export function BottomSafeArea({ children }: { children: ReactNode }) {
  const [bottom, setBottom] = useState(0);
  const insets = useMemo(() => ({ top: 0, right: 0, bottom, left: 0 }), [bottom]);
  return (
    <SafeAreaListener onChange={(measured) => setBottom(measured.insets.bottom)}>
      <SafeAreaInsetsContext.Provider value={insets}>{children}</SafeAreaInsetsContext.Provider>
    </SafeAreaListener>
  );
}
