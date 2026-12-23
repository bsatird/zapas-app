// The service worker of the web version (docs/20-pwa-offline.md): the app starts without the internet, and
// a recorded word heard once stays. scripts/web/build.js puts this file into dist/ with a line above it:
//   const BUILD = { id, words: the version of the recordings, files: { '/address': its SHA-256 } };
// The files of a release are kept together under its id and replaced only together. A new worker waits: the
// running app goes on with its own files until all its pages are closed or it is told to give way.
/* global BUILD */
/* eslint-env serviceworker */
const APP = `zapas-app-${BUILD.id}`;
const WORDS = `zapas-words-${BUILD.words}`; // written by src/offline/clipStore.web.ts too
const CLIPS = `/words/${BUILD.words}/`; // «/words» itself is a screen
const ANY = { ignoreVary: true };

/** The hash is part of the key: a file that has not changed is taken from the previous release. */
const keyOf = (path) => `${path}?sha256=${BUILD.files[path]}`;

async function sha256(response) {
  const digest = await crypto.subtle.digest('SHA-256', await response.arrayBuffer());
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** For a while after publishing, Pages may send a file of the previous release, or index.html in place
 * of a new one. Such a mixture must not be kept: the browser will install the release at its next look. */
async function download(path) {
  for (const cache of ['no-cache', 'reload']) {
    const response = await fetch(path, { cache });
    if (response.ok && (await sha256(response.clone())) === BUILD.files[path]) return response;
  }
  throw new Error(`${path} is not the one of this release`);
}

async function install() {
  const app = await caches.open(APP);
  await Promise.all(
    Object.keys(BUILD.files).map(async (path) => {
      const key = keyOf(path);
      // In `app` already: the previous try was cut off.
      if (!(await app.match(key, ANY))) await app.put(key, (await caches.match(key, ANY)) ?? (await download(path)));
    }),
  );
}

async function removeOld() {
  const old = (name) => /^zapas-(app|words)-/.test(name) && name !== APP && name !== WORDS;
  await Promise.all((await caches.keys()).filter(old).map((name) => caches.delete(name)));
  await self.clients.claim(); // the first visit too: words heard in it are kept
}

/** Safari asks for sound in parts and takes nothing but 206 for an answer. */
async function part(request, response) {
  const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get('range') ?? '');
  if (!range || response.status !== 200) return response;
  const bytes = await response.arrayBuffer();
  const [, first, last] = range;
  const size = bytes.byteLength;
  const from = first === '' ? Math.max(0, size - Number(last)) : Number(first);
  const to = first === '' || last === '' ? size - 1 : Math.min(Number(last), size - 1);
  const headers = new Headers(response.headers);
  headers.delete('content-encoding');
  if (from > to) {
    headers.set('content-range', `bytes */${size}`);
    headers.set('content-length', '0');
    return new Response(null, { status: 416, headers });
  }
  headers.set('content-range', `bytes ${from}-${to}/${size}`);
  headers.set('content-length', String(to - from + 1));
  return new Response(bytes.slice(from, to + 1), { status: 206, statusText: 'Partial Content', headers });
}

async function appFile(request, path) {
  const kept = await (await caches.open(APP)).match(keyOf(path), ANY);
  return kept ? part(request, kept) : fetch(request); // thrown away by the browser
}

async function clip(event, path) {
  const { request } = event;
  const words = await caches.open(WORDS);
  const kept = await words.match(path, ANY);
  if (kept) return part(request, kept);
  const response = await fetch(request.headers.has('range') ? path : request);
  const isPage = response.headers.get('content-type')?.includes('text/html'); // no such file
  // no-store: the page keeps the file itself.
  if (response.status === 200 && !isPage && request.cache !== 'no-store') {
    event.waitUntil(words.put(path, response.clone()).catch(() => undefined)); // no room: it still sounds
  }
  return part(request, response);
}

self.addEventListener('install', (event) => event.waitUntil(install()));
self.addEventListener('activate', (event) => event.waitUntil(removeOld()));
self.addEventListener('message', (event) => {
  if (event.data?.type === 'activate') event.waitUntil(self.skipWaiting());
});
self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith(CLIPS)) return event.respondWith(clip(event, url.pathname));
  const path = request.mode === 'navigate' ? '/' : url.pathname; // every screen is the same page
  if (Object.hasOwn(BUILD.files, path)) event.respondWith(appFile(request, path));
});
