// The service worker of the web version (scripts/web/sw.js, docs/20-pwa-offline.md).
import { one } from './testing/releases';
import { browser, buildOf } from './testing/workerScope';

async function opened() {
  const page = browser();
  page.net.site = one;
  const worker = page.worker(buildOf('one', one));
  await worker.install();
  await worker.activate();
  page.net.asked.length = 0;
  return { ...page, worker };
}

const text = async (response: Response | undefined) => (response ? await response.text() : undefined);

describe('offline', () => {
  it('starts from any address, with every file of the release, after one visit', async () => {
    const { worker, net } = await opened();
    net.online = false;
    for (const path of ['/', '/words', '/word/12?from=test']) {
      expect(await text(await worker.get(path, { navigate: true }))).toBe('<html>one</html>');
    }
    expect(await text(await worker.get('/app-1.js'))).toBe('app one');
    expect(await text(await worker.get('/words.db'))).toBe('all the words');
    expect(net.asked).toEqual([]);
  });

  it('keeps the headers the page needs', async () => {
    const { worker } = await opened();
    const response = await worker.get('/', { navigate: true });
    expect(response!.headers.get('cross-origin-embedder-policy')).toBe('credentialless');
  });

  it('leaves alone what is not a file of the release', async () => {
    const { worker } = await opened();
    expect(await worker.get('/robots.txt')).toBeUndefined();
    expect(await worker.get('/', { method: 'POST' })).toBeUndefined();
    expect(await worker.get('https://elsewhere.test/app-1.js')).toBeUndefined();
  });

  it('asks the network for a file the browser has thrown away', async () => {
    const { worker, stores, net } = await opened();
    stores.clear();
    expect(await text(await worker.get('/app-1.js'))).toBe('app one');
    expect(net.asked).toEqual(['/app-1.js']);
  });
});

describe('recorded words', () => {
  it('sound offline once heard', async () => {
    const { worker, net } = await opened();
    expect(await text(await worker.get('/words/2/7.mp3'))).toBe('abcdefghij');
    net.online = false;
    expect(await text(await worker.get('/words/2/7.mp3'))).toBe('abcdefghij');
  });

  it('fail at once when neither kept nor reachable, so that Safari reads the word', async () => {
    const { worker, net } = await opened();
    net.online = false;
    await expect(worker.get('/words/2/7.mp3')).rejects.toThrow('offline');
  });

  it('never keep the page that Cloudflare sends in place of a missing file', async () => {
    const { worker, net } = await opened();
    await worker.get('/words/2/8.mp3');
    net.online = false;
    await expect(worker.get('/words/2/8.mp3')).rejects.toThrow('offline');
  });

  it('are not kept twice while the page downloads them itself', async () => {
    const { worker, stores } = await opened();
    await worker.get('/words/2/7.mp3', { cache: 'no-store' });
    expect(stores.get('zapas-words-2')?.entries.size ?? 0).toBe(0);
  });
});

describe('a part of a file, as Safari asks for sound', () => {
  const part = async (path: string, range: string) => {
    const { worker } = await opened();
    const response = (await worker.get(path, { headers: { range } }))!;
    return [response.status, response.headers.get('content-range'), await response.text()];
  };

  it.each([
    ['bytes=0-1', 206, 'bytes 0-1/10', '01'],
    ['bytes=4-', 206, 'bytes 4-9/10', '456789'],
    ['bytes=-3', 206, 'bytes 7-9/10', '789'],
    ['bytes=8-99', 206, 'bytes 8-9/10', '89'],
    ['bytes=10-', 416, 'bytes */10', ''],
  ])('%s', async (range, status, header, body) => {
    expect(await part('/correct.wav', range)).toEqual([status, header, body]);
  });

  it('comes from a word that is not kept yet, and the whole word is kept', async () => {
    const { worker, net } = await opened();
    const first = await worker.get('/words/2/7.mp3', { headers: { range: 'bytes=0-1' } });
    expect([first!.status, await first!.text()]).toEqual([206, 'ab']);
    net.online = false;
    expect(await text(await worker.get('/words/2/7.mp3'))).toBe('abcdefghij');
  });

  it('is the whole file when the range makes no sense', async () => {
    expect((await part('/correct.wav', 'lines=1-2'))[0]).toBe(200);
  });
});
