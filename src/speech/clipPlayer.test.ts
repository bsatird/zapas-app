// Recorded words through Web Audio (docs/19-pwa-speech.md).
import { createClipPlayer, FADE_S, LOAD_LIMIT_MS } from './clipPlayer.web';
import { bytesOf, FakeAudioContext, settle } from './testing/audioContext';

function setup() {
  const context = new FakeAudioContext();
  const asked: string[] = [];
  const slow = new Map<string, (bytes: ArrayBuffer) => void>(); // files that arrive by hand
  const player = createClipPlayer({
    createContext: () => context as unknown as AudioContext,
    fetchBytes: (url) => {
      asked.push(url);
      if (url.startsWith('slow')) return new Promise((resolve) => slow.set(url, resolve));
      if (url === 'missing') return Promise.reject(new Error('404'));
      return Promise.resolve(bytesOf(url));
    },
  });
  const log: string[] = [];
  const handle = (name: string) => ({
    onStart: () => void log.push(`start ${name}`),
    onEnd: () => void log.push(`end ${name}`),
    onFail: () => void log.push(`fail ${name}`),
  });
  return { context, player, asked, slow, log, handle };
}

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

it('the first tap makes the context and starts it with a silent sound', () => {
  const { context, player } = setup();
  player.unlock();
  expect(context.state).toBe('running');
  expect(context.sources.map((source) => source.buffer!.name)).toEqual(['silence']);
});

it('a later tap wakes a context that iOS has put to sleep, and leaves a running one alone', () => {
  const { context, player } = setup();
  player.unlock();
  player.unlock();
  expect(context.resumes).toBe(1);
  context.state = 'interrupted';
  player.unlock();
  expect(context.state).toBe('running');
});

it('plays a file and reports its start and end', async () => {
  const { context, player, log, handle } = setup();
  player.unlock();
  player.play('cat', handle('cat'));
  await settle();
  expect(context.heardAt(0)).toEqual(['cat']);
  context.pass(1);
  expect(log).toEqual(['start cat', 'end cat']);
});

it('skips the silence that the decoder leaves at the start of an MP3', async () => {
  const { context, player, handle } = setup();
  context.silence = 0.05;
  player.unlock();
  player.play('cat', handle('cat'));
  await settle();
  expect(context.sources.at(-1)!.offset).toBeCloseTo(0.05, 2);
});

it('a new word fades the old one out, and only then sounds: never two at once', async () => {
  const { context, player, log, handle } = setup();
  player.unlock();
  player.play('cat', handle('cat'));
  await settle();
  context.pass(0.2);
  player.play('dog', handle('dog'));
  await settle();
  const [, cat, dog] = context.sources;
  expect(cat.gain!.ramps).toEqual([[0, 0.2 + FADE_S]]);
  expect(cat.stoppedAt).toBeCloseTo(0.2 + FADE_S);
  expect(dog.startedAt).toBeCloseTo(0.2 + FADE_S);
  context.pass(2);
  expect(log).toEqual(['start cat', 'start dog', 'end dog']); // the cut one does not «end»
});

it('a word still loading when a newer one is asked for is never heard', async () => {
  const { context, player, slow, log, handle } = setup();
  player.unlock();
  player.play('slow-cat', handle('cat'));
  await settle();
  player.play('dog', handle('dog'));
  await settle();
  slow.get('slow-cat')!(bytesOf('slow-cat'));
  await settle();
  expect(context.heardAt(0)).toEqual(['dog']);
  jest.advanceTimersByTime(LOAD_LIMIT_MS);
  expect(log).toEqual(['start dog']);
});

it('stop silences a word that sounds and one that loads', async () => {
  const { context, player, slow, log, handle } = setup();
  player.unlock();
  player.play('cat', handle('cat'));
  await settle();
  player.stop();
  expect(context.heardAt(FADE_S)).toEqual([]);
  player.play('slow-dog', handle('dog'));
  player.stop();
  slow.get('slow-dog')!(bytesOf('slow-dog'));
  await settle();
  jest.advanceTimersByTime(LOAD_LIMIT_MS);
  expect(log).toEqual(['start cat']);
});

it('a file loaded ahead is asked for once', async () => {
  const { player, asked, handle } = setup();
  await player.load('cat');
  player.unlock();
  player.play('cat', handle('cat'));
  await settle();
  expect(asked).toEqual(['cat']);
});

describe('fails, once, so that Safari can read instead', () => {
  it.each(['missing', 'broken'])('a %s file, which is asked for again the next time', async (url) => {
    const { player, asked, log, handle } = setup();
    player.unlock();
    player.play(url, handle('cat'));
    await settle();
    jest.advanceTimersByTime(LOAD_LIMIT_MS);
    expect(log).toEqual(['fail cat']);
    player.play(url, handle('cat'));
    await settle();
    expect(asked).toEqual([url, url]);
  });

  it('a file that takes too long: it is not heard when it comes after all', async () => {
    const { context, player, slow, log, handle } = setup();
    player.unlock();
    player.play('slow-cat', handle('cat'));
    jest.advanceTimersByTime(LOAD_LIMIT_MS);
    slow.get('slow-cat')!(bytesOf('slow-cat'));
    await settle();
    expect(log).toEqual(['fail cat']);
    expect(context.heardAt(0)).toEqual([]);
  });

  it('a context that Safari does not let start', async () => {
    const { context, player, log, handle } = setup();
    context.stuck = true;
    player.play('cat', handle('cat'));
    await settle();
    expect(log).toEqual([]);
    jest.advanceTimersByTime(LOAD_LIMIT_MS);
    expect(log).toEqual(['fail cat']);
  });
});

describe('answer sounds', () => {
  it('ring at once when loaded, tell when they started, and are not cut by a word', async () => {
    const { context, player, handle } = setup();
    player.unlock();
    expect(player.ring('correct')).toBeNull(); // not loaded yet: the caller plays it another way
    await player.load('correct');
    context.pass(3);
    expect(player.ring('correct')).toBe(3);
    player.play('cat', handle('cat'));
    await settle();
    expect(context.heardAt(3)).toEqual(['correct', 'cat']);
  });

  it('do not ring in a context that sleeps', async () => {
    const { context, player } = setup();
    player.unlock();
    await player.load('correct');
    context.state = 'interrupted';
    expect(player.ring('correct')).toBeNull();
  });
});
