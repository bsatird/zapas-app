// The recorded words kept for use without the internet (docs/20-pwa-offline.md): all of them when the
// learner asks, those of «Вивчаю» by itself. Words heard are kept by the service worker.
import { createStore } from 'zustand/vanilla';

const TOGETHER = 8; // files at once when asked for
const QUIETLY = 2; // and in the background: the word being read comes first
const GIVE_UP_AFTER = 8; // failures in a row: there is no internet, or no room

export type ClipStore = {
  list(): Promise<Set<number>>; // word ids
  save(id: number): Promise<void>; // downloads and keeps
};

export type VoiceState = {
  status: 'idle' | 'loading' | 'failed';
  saved: number | null; // null: not counted yet
  total: number;
};

type Deps = {
  store: ClipStore;
  ids: readonly number[]; // every recorded word
  visible: () => Promise<void>; // iOS stops the network of a hidden page
};

export type Voice = ReturnType<typeof createVoice>;

export function createVoice({ store: files, ids, visible }: Deps) {
  const recorded = new Set(ids);
  const store = createStore<VoiceState>()(() => ({ status: 'idle', saved: null, total: ids.length }));
  let here = new Set<number>();
  let stopped = false;
  let keeping: Promise<void> = Promise.resolve();

  async function count() {
    here = new Set([...(await files.list())].filter((id) => recorded.has(id)));
    store.setState({ saved: here.size });
  }

  async function save(id: number): Promise<boolean> {
    for (let attempt = 1; attempt <= 2; attempt += 1) {
      await visible();
      try {
        await files.save(id);
        here.add(id);
        return true;
      } catch {
        // once more
      }
    }
    return false;
  }

  /** false: something is still missing, though nobody stopped it. */
  async function saveAll(wanted: readonly number[], atOnce: number, goOn: () => boolean, onSaved = () => {}) {
    const queue = wanted.filter((id) => recorded.has(id) && !here.has(id));
    let failed = 0;
    let inRow = 0;
    async function work() {
      while (queue.length > 0 && inRow < GIVE_UP_AFTER && goOn()) {
        if (await save(queue.shift()!)) {
          inRow = 0;
          onSaved();
        } else {
          failed += 1;
          inRow += 1;
        }
      }
    }
    await Promise.all(Array.from({ length: atOnce }, work));
    return failed === 0;
  }

  return {
    store,

    /** Words may have been heard and kept since the last count. */
    async refresh(): Promise<void> {
      if (store.getState().status !== 'loading') await count().catch(console.warn);
    },

    async downloadAll(): Promise<void> {
      if (store.getState().status === 'loading') return;
      stopped = false;
      store.setState({ status: 'loading' });
      let complete = false;
      try {
        await count();
        complete = await saveAll(ids, TOGETHER, () => !stopped, () => store.setState({ saved: here.size }));
      } catch (error) {
        console.warn(error);
      }
      store.setState({ status: complete || stopped ? 'idle' : 'failed' });
    },

    stop(): void {
      stopped = true;
    },

    /** Quiet: what fails is tried again at the next call. One call after another. */
    keep(learning: readonly number[]): Promise<void> {
      const next = async () => {
        if (store.getState().saved === null) await count();
        const before = here.size;
        // A download of everything brings these words too.
        await saveAll(learning, QUIETLY, () => store.getState().status !== 'loading');
        if (here.size !== before) store.setState({ saved: here.size });
      };
      keeping = keeping.then(next).catch(console.warn);
      return keeping;
    },
  };
}
