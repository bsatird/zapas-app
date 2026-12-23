// The web version of ./start.ts: the service worker, new versions and the recorded words, one of each for
// as long as the page lives.
import clips from '../speech/clips.json';
import { builtAt } from './build.web';
import { clipStore } from './clipStore.web';
import { createUpdates, type Updates } from './updates';
import { createVoice, type Voice } from './voice';

const browser = typeof window !== 'undefined';

export const updates: Updates | null =
  browser && builtAt && navigator.serviceWorker
    ? createUpdates({ container: navigator.serviceWorker, reload: () => window.location.reload() })
    : null;

const visible = () =>
  new Promise<void>((resolve) => {
    if (document.visibilityState === 'visible') return resolve();
    const look = () => {
      if (document.visibilityState !== 'visible') return;
      document.removeEventListener('visibilitychange', look);
      resolve();
    };
    document.addEventListener('visibilitychange', look);
  });

export const voice: Voice | null =
  browser && 'caches' in window ? createVoice({ store: clipStore, ids: Object.values(clips.words), visible }) : null;

export function startOffline(): void {
  if (!updates) return;
  // After the page itself: the worker downloads the same files once more.
  if (document.readyState === 'complete') void updates.start();
  else window.addEventListener('load', () => void updates.start(), { once: true });
  const check = () => void updates.check();
  window.addEventListener('online', check);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') check();
  });
}
