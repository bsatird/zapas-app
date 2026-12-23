// New versions of the web app (docs/20-pwa-offline.md). The page never reloads by itself: a version that
// has been downloaded waits until the learner asks for it, or until the app is closed and opened again.
import { createStore } from 'zustand/vanilla';

/** The question costs one small request, so it is asked at almost every return to the app. */
export const CHECK_EVERY_MS = 60_000;
/** How long the new worker may take to answer before the page reloads anyway. */
export const GIVE_UP_MS = 4000;

export type UpdatesState = { available: boolean; updating: boolean };

type Deps = { container: ServiceWorkerContainer; reload: () => void };

export type Updates = ReturnType<typeof createUpdates>;

export function createUpdates({ container, reload }: Deps) {
  const store = createStore<UpdatesState>()(() => ({ available: false, updating: false }));
  let registration: ServiceWorkerRegistration | undefined;
  let lookedAt = 0;
  let closed: ServiceWorker | null = null; // the version whose notice was closed
  let reloaded = false;
  let controlled = false; // a worker has been running this page: the next one is an update

  function reloadOnce() {
    if (reloaded) return;
    reloaded = true;
    reload();
  }

  function look() {
    const waiting = registration?.waiting;
    // Without an active one it is the first visit: there is nothing to update.
    if (waiting && registration?.active && waiting !== closed) store.setState({ available: true });
  }

  const follow = (worker: ServiceWorker | null) => worker?.addEventListener('statechange', look);

  async function ask() {
    lookedAt = Date.now();
    await registration?.update().catch(() => undefined); // offline
  }

  /** Never rejects: without a worker the app runs as before, only not offline. */
  async function start(): Promise<void> {
    controlled = !!container.controller;
    try {
      // The script itself always comes from the network: a kept one could hide every later version.
      const found = await container.register('/sw.js', { updateViaCache: 'none' });
      registration = found;
      found.addEventListener('updatefound', () => follow(found.installing));
      follow(found.installing);
      look();
      // For a worker it knows, register() looks for nothing newer.
      if (found.active) await ask();
    } catch (error) {
      console.warn(error);
    }
  }

  container.addEventListener('controllerchange', () => {
    if (store.getState().updating) return reloadOnce();
    // Another page has switched the version. The files of this one are gone, so it should reload, but
    // when is for the learner to say.
    if (controlled) store.setState({ available: true });
    controlled = true;
  });

  return {
    store,
    start,

    /** On return to the app and when the internet is back. Never rejects. */
    async check(): Promise<void> {
      if (!registration) return start();
      if (Date.now() - lookedAt >= CHECK_EVERY_MS) await ask();
    },

    apply(): void {
      if (store.getState().updating) return;
      store.setState({ updating: true });
      const waiting = registration?.waiting;
      if (!waiting) return reloadOnce();
      waiting.postMessage({ type: 'activate' });
      setTimeout(reloadOnce, GIVE_UP_MS);
    },

    dismiss(): void {
      closed = registration?.waiting ?? null;
      store.setState({ available: false });
    },
  };
}
