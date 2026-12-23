// The recordings the page downloads itself must be found by the service worker, and the other way round.
import clips from '../speech/clips.json';
import { clipStore } from './clipStore.web';
import { browser, buildOf, ORIGIN, type Site } from './testing/workerScope';

const clip = (id: number) => `/words/${clips.version}/${id}.mp3`;
const site: Site = { '/': { body: '<html>' }, [clip(7)]: { body: 'seven', type: 'audio/mpeg' }, [clip(8)]: { body: 'eight', type: 'audio/mpeg' } };

function open() {
  const page = browser();
  page.net.site = site;
  const worker = page.worker(buildOf('one', site, clips.version));
  Object.assign(globalThis, {
    caches: page.caches,
    // The page asks through the worker, as in a browser.
    fetch: async (url: string, init?: RequestInit) =>
      (await worker.get(url, init)) ?? page.fetch(new Request(new URL(url, ORIGIN), init)),
  });
  return { ...page, worker };
}

it('keeps a recording where the worker looks for it', async () => {
  const { worker, net } = open();
  await clipStore.save(7);
  net.online = false;
  expect(await (await worker.get(clip(7)))!.text()).toBe('seven');
});

it('lists what was downloaded and what was heard', async () => {
  const { worker } = open();
  await clipStore.save(7);
  await worker.get(clip(8));
  expect(await clipStore.list()).toEqual(new Set([7, 8]));
});

it('does not take the page sent in place of a missing recording', async () => {
  open();
  await expect(clipStore.save(9)).rejects.toThrow('no such file');
  expect(await clipStore.list()).toEqual(new Set());
});
