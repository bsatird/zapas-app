// Downloading the recorded words: all of them on request, those of «Вивчаю» quietly.
import { createVoice } from './voice';

const flush = async () => {
  for (let i = 0; i < 50; i += 1) await Promise.resolve();
};

function setup({ total = 10, kept = [] as number[] } = {}) {
  const files = new Set(kept);
  const asked: number[] = [];
  const net = { fail: (_id: number) => false, hold: null as Promise<void> | null };
  let most = 0;
  let now = 0;
  const store = {
    list: jest.fn(async () => new Set(files)),
    save: async (id: number) => {
      asked.push(id);
      most = Math.max(most, (now += 1));
      if (net.hold) await net.hold;
      await Promise.resolve();
      now -= 1;
      if (net.fail(id)) throw new Error('offline');
      files.add(id);
    },
  };
  const ids = Array.from({ length: total }, (_, i) => i + 1);
  const voice = createVoice({ store, ids, visible: async () => undefined });
  return { voice, files, asked, net, store, most: () => most, state: () => voice.store.getState() };
}

it('counts the words that are here already', async () => {
  const { voice, state } = setup({ kept: [1, 2, 999] }); // 999: a word that has left the base
  expect(state().saved).toBeNull();
  await voice.refresh();
  expect(state()).toMatchObject({ saved: 2, total: 10, status: 'idle' });
});

it('downloads all that is missing, a few at a time, and counts up', async () => {
  const { voice, files, asked, state, most } = setup({ total: 40, kept: [3] });
  const seen: number[] = [];
  voice.store.subscribe((s) => void seen.push(s.saved ?? 0));
  await voice.downloadAll();
  expect(files.size).toBe(40);
  expect(asked).not.toContain(3);
  expect(most()).toBeLessThanOrEqual(8);
  expect(state()).toMatchObject({ saved: 40, status: 'idle' });
  expect(seen).toEqual([...seen].sort((a, b) => a - b));
});

it('stops on request and goes on from there', async () => {
  const { voice, files, asked, state, net } = setup({ total: 40 });
  let go = () => {};
  net.hold = new Promise((resolve) => (go = resolve));
  const running = voice.downloadAll();
  await flush();
  expect(state().status).toBe('loading');
  voice.stop();
  go();
  net.hold = null;
  await running;
  expect(state().status).toBe('idle');
  const before = asked.length;
  expect(before).toBeLessThan(40);
  await voice.downloadAll();
  expect(files.size).toBe(40);
  expect(asked).toHaveLength(40);
});

it('a second press while it runs starts nothing more', async () => {
  const { voice, asked } = setup();
  await Promise.all([voice.downloadAll(), voice.downloadAll()]);
  expect(asked).toHaveLength(10);
});

it('tries a file again, then goes on without it and says so', async () => {
  const { voice, files, asked, net, state } = setup();
  net.fail = (id) => id === 4;
  await voice.downloadAll();
  expect(files.size).toBe(9);
  expect(asked.filter((id) => id === 4)).toHaveLength(2);
  expect(state()).toMatchObject({ status: 'failed', saved: 9 });
  net.fail = () => false;
  await voice.downloadAll();
  expect(state()).toMatchObject({ status: 'idle', saved: 10 });
});

it('gives up soon when nothing comes', async () => {
  const { voice, asked, net, state } = setup({ total: 5000 });
  net.fail = () => true;
  await voice.downloadAll();
  expect(asked.length).toBeLessThan(40);
  expect(state().status).toBe('failed');
});

it('says so when the storage cannot be read', async () => {
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  const { voice, store, state } = setup();
  store.list.mockRejectedValue(new Error('no storage'));
  await voice.refresh();
  expect(state().saved).toBeNull();
  await voice.downloadAll();
  expect(state().status).toBe('failed');
  jest.restoreAllMocks();
});

describe('the words of «Вивчаю»', () => {
  it('are downloaded without a word on screen, only those with a recording', async () => {
    const { voice, files, most, state } = setup({ kept: [2] });
    await voice.keep([1, 2, 5, 777]);
    expect([...files].sort()).toEqual([1, 2, 5]);
    expect(most()).toBeLessThanOrEqual(2);
    expect(state().status).toBe('idle');
  });

  it('are not asked for again once here, and are after a failure', async () => {
    const { voice, files, asked, net, state } = setup();
    net.fail = () => true;
    await voice.keep([1]);
    expect(state().status).toBe('idle');
    net.fail = () => false;
    await voice.keep([1]);
    expect(files.has(1)).toBe(true);
    const before = asked.length;
    await voice.keep([1]);
    expect(asked).toHaveLength(before);
  });

  it('added during a download are not forgotten', async () => {
    const { voice, files } = setup();
    await Promise.all([voice.keep([1, 2]), voice.keep([1, 2, 3])]);
    expect([...files].sort()).toEqual([1, 2, 3]);
  });
});
