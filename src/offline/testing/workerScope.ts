/// <reference types="node" />
// Runs scripts/web/sw.js in a small stand-in for a browser: real Request, Response and hashes; caches,
// clients and the network are kept here. One browser outlives several versions of the worker.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export const ORIGIN = 'https://zapas.test';
const SOURCE = readFileSync(join(__dirname, '../../../scripts/web/sw.js'), 'utf8');

export const sha256 = (text: string) => createHash('sha256').update(text).digest('hex');
const absolute = (key: string | Request) => new URL(typeof key === 'string' ? key : key.url, ORIGIN).href;

class FakeCache {
  entries = new Map<string, Response>();
  match = async (key: string | Request) => this.entries.get(absolute(key))?.clone();
  put = async (key: string | Request, response: Response) => {
    if (response.status === 206) throw new TypeError('a part of a file cannot be cached');
    this.entries.set(absolute(key), response);
  };
  keys = async () => [...this.entries.keys()].map((url) => new Request(url));
}

export type Site = Record<string, { body: string; type?: string }>;
type Event = { waitUntil(work: Promise<unknown>): void };

export function browser() {
  const stores = new Map<string, FakeCache>();
  const caches = {
    open: async (name: string) => {
      if (!stores.has(name)) stores.set(name, new FakeCache());
      return stores.get(name)!;
    },
    match: async (key: string) => {
      for (const store of stores.values()) {
        const found = await store.match(key);
        if (found) return found;
      }
      return undefined;
    },
    keys: async () => [...stores.keys()],
    delete: async (name: string) => stores.delete(name),
  };
  const net = { site: {} as Site, online: true, asked: [] as string[] };
  // As Cloudflare Pages: index.html with 200 in place of a missing file, and no parts of files.
  const fetch = async (input: string | Request) => {
    const path = new URL(absolute(input)).pathname;
    net.asked.push(path);
    if (!net.online) throw new TypeError('offline');
    const { body, type = 'text/html; charset=utf-8' } = net.site[path] ?? net.site['/'] ?? { body: '' };
    return new Response(body, { headers: { 'content-type': type, 'cross-origin-embedder-policy': 'credentialless' } });
  };

  /** A worker of one release, not installed yet. */
  function worker(build: { id: string; words: string; files: Record<string, string> }) {
    const listeners = new Map<string, (event: never) => void>();
    const called: string[] = [];
    const self = {
      location: new URL(ORIGIN),
      addEventListener: (type: string, run: (event: never) => void) => void listeners.set(type, run),
      skipWaiting: async () => void called.push('skipWaiting'),
      clients: { claim: async () => void called.push('claim') },
    };
    new Function('BUILD', 'self', 'caches', 'fetch', SOURCE)(build, self, caches, fetch);
    const send = async (type: string, event: object = {}) => {
      const work: Promise<unknown>[] = [];
      listeners.get(type)?.({ ...event, waitUntil: (p: Promise<unknown>) => void work.push(p) } as Event as never);
      await Promise.all(work);
    };
    return {
      called,
      install: () => send('install'),
      activate: () => send('activate'),
      message: (data: unknown) => send('message', { data }),
      /** undefined: the worker leaves the request to the browser. */
      async get(path: string, init: RequestInit & { navigate?: boolean } = {}): Promise<Response | undefined> {
        const { navigate, ...rest } = init;
        const request = new Request(new URL(path, ORIGIN), rest);
        if (navigate) Object.defineProperty(request, 'mode', { value: 'navigate' });
        let answer: Promise<Response> | undefined;
        const work: Promise<unknown>[] = [];
        const event = {
          request,
          respondWith: (response: Promise<Response>) => void (answer = response),
          waitUntil: (p: Promise<unknown>) => void work.push(p),
        };
        listeners.get('fetch')?.(event as never);
        const response = await answer;
        await Promise.all(work);
        return response;
      },
    };
  }

  return { caches, stores, net, fetch, worker };
}

/** What the build writes down about a release (scripts/web/release.js). */
export const buildOf = (id: string, site: Site, words = '2') => ({
  id,
  words,
  files: Object.fromEntries(
    Object.entries(site)
      .filter(([path]) => !path.startsWith('/words/'))
      .map(([path, { body }]) => [path, sha256(body)]),
  ),
});
