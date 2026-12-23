// A new release next to the running one (scripts/web/sw.js, docs/20-pwa-offline.md).
import { one, two } from './testing/releases';
import { browser, buildOf } from './testing/workerScope';

const text = async (response: Response | undefined) => (response ? await response.text() : undefined);

/** The first release is running. `worker2` makes the next one in the same browser. */
async function opened() {
  const page = browser();
  page.net.site = one;
  const worker = page.worker(buildOf('one', one));
  await worker.install();
  await worker.activate();
  return { ...page, worker, worker2: page.worker };
}

describe('a new version', () => {
  async function updated() {
    const page = await opened();
    await page.worker.get('/words/2/7.mp3');
    page.net.asked.length = 0;
    page.net.site = two;
    const next = page.worker2(buildOf('two', two));
    await next.install();
    return { ...page, next };
  }

  it('downloads only what has changed', async () => {
    const { net } = await updated();
    expect(net.asked.sort()).toEqual(['/', '/app-2.js']);
  });

  it('waits: the running one goes on with its own files until told', async () => {
    const { worker, next, net } = await updated();
    expect(next.called).toEqual([]);
    net.online = false;
    expect(await text(await worker.get('/', { navigate: true }))).toBe('<html>one</html>');
    expect(await text(await worker.get('/app-1.js'))).toBe('app one');
    await next.message({ type: 'something else' });
    expect(next.called).toEqual([]);
    await next.message({ type: 'activate' });
    expect(next.called).toEqual(['skipWaiting']);
  });

  it('then replaces the old files and keeps the recorded words', async () => {
    const { next, net, stores } = await updated();
    await next.activate();
    expect([...stores.keys()].sort()).toEqual(['zapas-app-two', 'zapas-words-2']);
    expect(next.called).toEqual(['claim']);
    net.online = false;
    expect(await text(await next.get('/', { navigate: true }))).toBe('<html>two</html>');
    expect(await text(await next.get('/words.db'))).toBe('all the words');
    expect(await text(await next.get('/words/2/7.mp3'))).toBe('abcdefghij');
  });

  it('lets old recordings go once there are new ones', async () => {
    const page = await opened();
    await page.worker.get('/words/2/7.mp3');
    page.net.site = two;
    const next = page.worker2(buildOf('two', two, '3'));
    await next.install();
    await next.activate();
    expect([...page.stores.keys()]).toEqual(['zapas-app-two']);
  });

  it('is not installed from files of different releases, and is at the next try', async () => {
    const page = await opened();
    page.net.site = { ...two, '/': one['/'] }; // the first minute after publishing
    const next = page.worker2(buildOf('two', two));
    await expect(next.install()).rejects.toThrow('/ is not');
    expect(await text(await page.worker.get('/', { navigate: true }))).toBe('<html>one</html>');
    page.net.site = two;
    await next.install();
    page.net.online = false;
    expect(await text(await next.get('/', { navigate: true }))).toBe('<html>two</html>');
  });

  it('is not installed with a page in place of a script', async () => {
    const page = await opened();
    page.net.site = { ...two };
    delete page.net.site['/app-2.js'];
    await expect(page.worker2(buildOf('two', two)).install()).rejects.toThrow('/app-2.js is not');
  });

  it('does not touch what other code keeps in this browser', async () => {
    const page = await opened();
    await page.caches.open('something-else');
    await page.worker.activate();
    expect([...page.stores.keys()]).toContain('something-else');
  });
});
