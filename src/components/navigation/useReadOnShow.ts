// Reads the data of a tab when it is mounted and on every return to it: from another tab and from
// a modal above the tabs. A neighbour tab is mounted before it is opened (./PagerTabs.tsx), and
// with useFocusEffect alone it would open on a loading indicator.
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef } from 'react';

/** `read` must keep its identity between renders, like an effect of useFocusEffect. */
export function useReadOnShow(read: () => unknown): void {
  const opened = useRef(false);
  useFocusEffect(
    useCallback(() => {
      opened.current = true;
      read();
    }, [read]),
  );
  // Mounted out of sight: no focus comes. A tab mounted by a press gets it a little after its own
  // effects (navigation.isFocused() is still false in them), so the answer is known a frame later.
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      if (!opened.current) read();
    });
    return () => cancelAnimationFrame(frame);
  }, [read]);
}
