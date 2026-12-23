// The recordings kept in the browser. The same cache as in the service worker (scripts/web/sw.js), which
// answers from it: it outlives new versions of the app, but not a new version of the recordings.
import { fetchClip, urlOfClip } from '../speech/clipFile.web';
import clips from '../speech/clips.json';
import type { ClipStore } from './voice';

const open = () => caches.open(`zapas-words-${clips.version}`);

export const clipStore: ClipStore = {
  async list() {
    const kept = await (await open()).keys();
    return new Set(kept.map(({ url }) => Number(/(\d+)\.mp3$/.exec(url)?.[1])));
  },
  async save(id) {
    const url = urlOfClip(id);
    // no-store: neither the browser nor the worker keeps a second copy.
    const response = await fetchClip(url, { cache: 'no-store' });
    await (await open()).put(url, response);
  },
};
