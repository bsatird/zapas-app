// One listener for the whole app. react-native-web adds one per component, and a browser walks the
// whole list on every addition: with thousands of themed components it froze (docs/18-pwa.md).
import { useSyncExternalStore } from 'react';

const query = window.matchMedia('(prefers-color-scheme: dark)');
const readers = new Set<() => void>();
query.addEventListener('change', () => readers.forEach((read) => read()));

function subscribe(read: () => void): () => void {
  readers.add(read);
  return () => void readers.delete(read);
}

export function useColorScheme(): 'light' | 'dark' {
  return useSyncExternalStore(subscribe, () => (query.matches ? 'dark' : 'light'));
}
