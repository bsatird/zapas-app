// Recorded words through Web Audio (docs/19-pwa-speech.md).
import {
  COLD_START_LIMIT_MS,
  createClipPlayer,
  END_LIMIT_MS,
  FADE_S,
  LOAD_LIMIT_MS,
  RETURN_LOOK_MS,
  RING_LIMIT_MS,
  START_LIMIT_MS,
  STILL_MS,
} from './clipPlayer.web';
import { bytesOf, FakeAudioContext, settle } from './testing/audioContext';

function setup() {
  const context = new FakeAudioContext();
  const contexts: FakeAudioContext[] = []; // in the order they were made: `context`, then new ones
  const journal: string[] = [];
  const asked: string[] = [];
  const slow = new Map<string, (bytes: ArrayBuffer) => void>(); // files that arrive by hand
  const player = createClipPlayer({
    createContext: () => {
      contexts.push(contexts.length === 0 ? context : new FakeAudioContext());
      return contexts.at(-1) as unknown as AudioContext;
    },
    log: (what, detail) => void journal.push(`${what} ${detail}`),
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
  return { context, contexts, journal, player, asked, slow, log, handle };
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
  context.pass(1);
  context.become('interrupted');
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
  context.pass(LOAD_LIMIT_MS / 1000 + 0.1);
  expect(log).toEqual(['start dog', 'end dog']);
});

it('stop silences a word that sounds and one that loads', async () => {
  const { context, player, slow, log, handle } = setup();
  player.unlock();
  player.play('cat', handle('cat'));
  await settle();
  context.pass(0.1);
  player.stop();
  expect(context.heardAt(0.1 + FADE_S)).toEqual([]);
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
  it('ring at once when loaded, and are not cut by a word', async () => {
    const { context, player, handle } = setup();
    player.unlock();
    const silent = jest.fn();
    expect(player.ring('correct', silent)).toBe(false); // not loaded yet: the caller plays it another way
    await player.load('correct');
    context.pass(3);
    expect(player.ring('correct', silent)).toBe(true);
    player.play('cat', handle('cat'));
    await settle();
    expect(context.heardAt(3)).toEqual(['correct', 'cat']);
    context.pass(1);
    expect(silent).not.toHaveBeenCalled();
  });

  it('do not ring in a context that sleeps', async () => {
    const { context, player } = setup();
    player.unlock();
    await player.load('correct');
    context.become('interrupted');
    expect(player.ring('correct', jest.fn())).toBe(false);
  });

  it('that ring while the clock stands still are reported, and do not sound later', async () => {
    const { context, player } = setup();
    player.unlock();
    await player.load('correct');
    context.frozen = true;
    const silent = jest.fn();
    expect(player.ring('correct', silent)).toBe(true);
    context.pass(RING_LIMIT_MS / 1000);
    expect(silent).toHaveBeenCalledTimes(1);
    context.frozen = false;
    expect(context.heardAt(context.currentTime)).toEqual([]);
  });
});

// What Safari on iOS does after the page has been away (docs/19-pwa-speech.md).
describe('a context that does not sound', () => {
  const sleeping = {
    'says «running», but its clock stands still': { state: 'running', frozen: true },
    'is suspended, and resume() hangs': { state: 'suspended', stuck: true },
    'is interrupted, and resume() hangs': { state: 'interrupted', stuck: true },
    'is suspended, and resume() works in name only': { state: 'suspended', frozen: true },
  };

  it.each(Object.entries(sleeping))('%s: no start is reported, and the word is soon given up', async (_, how) => {
    const { context, player, log, handle } = setup();
    player.unlock();
    context.pass(1);
    Object.assign(context, how);
    player.play('cat', handle('cat'));
    await settle();
    context.pass(START_LIMIT_MS / 1000 + 0.05);
    expect(log).toEqual(['fail cat']);
    // Once the clock moves again, the word that Safari has read is not heard a second time.
    Object.assign(context, { state: 'running', frozen: false });
    expect(context.heardAt(context.currentTime)).toEqual([]);
    context.pass(3);
    expect(log).toEqual(['fail cat']);
  });

  it.each(Object.entries(sleeping))('%s: the next tap starts a new one, and words sound again', async (_, how) => {
    const { context, contexts, player, asked, log, handle } = setup();
    player.unlock();
    context.pass(1);
    Object.assign(context, how);
    player.play('cat', handle('cat'));
    await settle();
    context.pass(STILL_MS / 1000);
    player.unlock();
    expect(context.state).toBe('closed');
    const fresh = contexts[1];
    expect(fresh.state).toBe('running');
    expect(fresh.sources.map((source) => source.buffer!.name)).toEqual(['silence']);

    player.play('cat', handle('cat'));
    await settle();
    fresh.pass(1.1);
    expect(log).toEqual(['fail cat', 'start cat', 'end cat']);
    expect(asked).toEqual(['cat']); // what was decoded before still serves
  });

  it('a resume() that takes a moment is waited for', async () => {
    const { context, player, log, handle } = setup();
    player.unlock();
    context.pass(1);
    Object.assign(context, { state: 'interrupted', stuck: true });
    player.play('cat', handle('cat'));
    await settle();
    context.pass(0.2);
    context.become('running');
    context.pass(1.1);
    expect(log).toEqual(['start cat', 'end cat']);
  });

  it('one that has only been made gets more time for its first word', async () => {
    const { context, player, log, handle } = setup();
    context.frozen = true;
    player.unlock();
    player.play('cat', handle('cat'));
    await settle();
    context.pass(START_LIMIT_MS / 1000 + 0.2);
    expect(log).toEqual([]);
    context.frozen = false;
    context.pass(1.1);
    expect(log).toEqual(['start cat', 'end cat']);

    const other = setup();
    other.context.frozen = true;
    other.player.unlock();
    other.player.play('dog', other.handle('dog'));
    await settle();
    other.context.pass(COLD_START_LIMIT_MS / 1000 + 0.05);
    expect(other.log).toEqual(['fail dog']);
  });

  it('fast taps do not replace a context that is only starting', () => {
    const { context, contexts, player } = setup();
    context.frozen = true;
    for (let tap = 0; tap < 5; tap += 1) {
      player.unlock();
      context.pass(0.15);
    }
    context.frozen = false;
    context.pass(5);
    player.unlock();
    expect(contexts).toHaveLength(1);
  });

  it('a clock that stops in the middle of a word: the word is given up, not waited for', async () => {
    const { context, player, log, handle } = setup();
    player.unlock();
    player.play('cat', handle('cat'));
    await settle();
    context.pass(0.3);
    context.frozen = true;
    context.pass(1 + END_LIMIT_MS / 1000);
    expect(log).toEqual(['start cat', 'fail cat']);
  });

  it('a new context does not wait for a moment by the clock of the old one', async () => {
    const { context, contexts, player, handle } = setup();
    player.unlock();
    context.pass(5);
    player.play('cat', handle('cat'));
    await settle();
    context.pass(0.1);
    player.stop();
    context.frozen = true;
    player.unlock(); // the clock is seen here for the last time
    context.pass(STILL_MS / 1000);
    player.unlock();
    player.play('dog', handle('dog'));
    await settle();
    expect(contexts[1].heardAt(0)).toEqual(['dog']);
  });
});

describe('a return to the page', () => {
  const away = async () => {
    const all = setup();
    all.player.unlock();
    all.context.pass(1);
    return all;
  };

  it('wakes a sleeping context up, without a tap', async () => {
    const { context, contexts, player } = await away();
    context.become('interrupted');
    player.returned();
    context.pass(1);
    expect(context.state).toBe('running');
    expect(context.suspends).toBe(0);
    expect(contexts).toHaveLength(1);
  });

  it('leaves alone one that goes on by itself', async () => {
    const { context, player } = await away();
    player.returned();
    context.pass(1);
    expect([context.resumes, context.suspends]).toEqual([1, 0]);
  });

  it('tries suspend() and resume() on one that says «running» and stands still', async () => {
    const { context, player, log, handle } = await away();
    Object.assign(context, { frozen: true, curable: true });
    player.returned();
    context.pass(RETURN_LOOK_MS / 1000);
    await settle();
    expect(context.state).toBe('running');
    player.play('cat', handle('cat'));
    await settle();
    context.pass(1.1);
    expect(log).toEqual(['start cat', 'end cat']);
  });

  it('when that does not help either, leaves the rest to the next tap', async () => {
    const { context, contexts, player } = await away();
    context.frozen = true;
    jest.advanceTimersByTime(53_000); // away
    player.returned();
    player.unlock();
    expect(contexts).toHaveLength(1); // too early to tell
    context.pass(STILL_MS / 1000);
    await settle();
    player.unlock();
    expect(contexts).toHaveLength(2);
  });

  it('does nothing before the first tap', () => {
    const { contexts, player } = setup();
    player.returned();
    expect(contexts).toHaveLength(0);
  });
});

it('writes down what resume() answers, and that it does not', async () => {
  const { context, journal, player } = setup();
  player.unlock();
  await settle();
  expect(journal).toContain('resume() done (tap) after 0 ms, running t=0.000');
  context.pass(1);
  context.become('interrupted');
  context.stuck = true;
  player.unlock();
  context.pass(STILL_MS / 1000);
  expect(journal.at(-1)).toBe('resume() has not answered (tap) interrupted t=1.000');
});
