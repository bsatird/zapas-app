// Which word is read from a file and how it takes turns with the voice of Safari.
import clips from './clips.json';
import { chooseClips, clipChoice, restoreClipChoice } from './clipChoice.web';
import { clipUrl } from './clips.web';
import { prepare, speak, stop } from './engine.web';
import { applySpeech, loadVoices, speakEnglish, START_TIMEOUT_MS } from './speak';
import { LOAD_LIMIT_MS, RING_LIMIT_MS, START_LIMIT_MS } from './clipPlayer.web';
import { SETTLE_MS } from './safariVoice.web';
import { CHECK_PAUSE_MS, checkSound, WAY_LIMIT_MS } from './soundCheck.web';
import { clearLog, remove, resetChecks, speechLog, turnLog } from './speechLog.web';
import { bytesOf, FakeAudioContext, settle } from './testing/audioContext';
import { unlockSpeechOnFirstTouch } from './unlock.web';

jest.mock('expo-speech', () => ({ getAvailableVoicesAsync: jest.fn() }));
// speak.ts as the web build has it: with the web engine.
jest.mock('./engine', () => jest.requireActual('./engine.web'));

const { getAvailableVoicesAsync } = jest.requireMock('expo-speech') as { getAvailableVoicesAsync: jest.Mock };

class Utterance extends EventTarget {
  onstart?: () => void;
  onend?: () => void;
  constructor(public text: string) {
    super();
  }
}

let context: FakeAudioContext; // the last one made
const contexts: FakeAudioContext[] = [];
const spoken: string[] = []; // by Safari
let utterance: Utterance; // the last one it was given
const fetched: string[] = [];
const clicks: (() => void)[] = [];
const pageChanges: (() => void)[] = [];
const elements: FakeAudio[] = [];
class FakeAudio {
  currentTime = 0;
  onended: (() => void) | null = null;
  loaded = 0;
  refused = false;
  constructor(public src: string) {
    elements.push(this);
  }
  load() {
    this.loaded += 1;
  }
  pause() {}
  play() {
    return this.refused ? Promise.reject(Object.assign(new Error(), { name: 'NotAllowedError' })) : Promise.resolve();
  }
}
const stored = new Map<string, string>();
let missing = false;
let stale = false; // the browser keeps a page in place of a file
const synth = {
  speaking: false,
  pending: false,
  getVoices: () => [],
  speak: (asked: Utterance) => {
    utterance = asked;
    spoken.push(asked.text);
  },
  cancel: () => {
    synth.speaking = false;
    spoken.push('cancel');
  },
};
Object.assign(globalThis, {
  window: {
    speechSynthesis: synth,
    AudioContext: function () {
      context = new FakeAudioContext();
      contexts.push(context);
      return context;
    },
    addEventListener: (type: string, run: () => void, { once = false } = {}) => {
      let done = false;
      if (type === 'click') clicks.push(() => (once && done ? undefined : ((done = true), run())));
    },
  },
  document: {
    visibilityState: 'visible',
    addEventListener: (type: string, run: () => void) => void (type === 'visibilitychange' && pageChanges.push(run)),
    removeEventListener: (_: string, run: () => void) => void (pageChanges.includes(run) && pageChanges.splice(pageChanges.indexOf(run), 1)),
    querySelector: () => null,
  },
  Audio: FakeAudio,
  location: { search: '' },
  localStorage: { getItem: (key: string) => stored.get(key) ?? null, setItem: (key: string, value: string) => void stored.set(key, value) },
  SpeechSynthesisUtterance: Utterance,
  HTMLMediaElement: class extends EventTarget {
    play() {}
  },
  fetch: async (url: string, { cache = '' } = {}) => {
    fetched.push(cache ? `${url} ${cache}` : url);
    const type = stale && !cache ? 'text/html; charset=utf-8' : 'audio/mpeg';
    return {
      ok: !missing,
      status: missing ? 404 : 200,
      headers: { get: () => type },
      arrayBuffer: async () => bytesOf(type === 'audio/mpeg' ? url : 'broken'),
    };
  },
});

const url = (word: keyof typeof clips.words) => `/words/${clips.version}/${clips.words[word]}.mp3`;
const page = (visibilityState: 'hidden' | 'visible') => {
  Object.assign(document, { visibilityState });
  for (const run of [...pageChanges]) run();
};
const tap = () => clicks.forEach((run) => run());
const say = (text: string, options = {}) => speak(text, { language: 'en-US', ...options });

unlockSpeechOnFirstTouch();

let hour = Date.now(); // every test an hour later: what was heard in the one before is long over
beforeEach(() => {
  jest.useFakeTimers({ now: (hour += 3_600_000) });
  contexts.length = 0;
  page('visible');
  tap(); // the user has touched the screen
  context.pass(0.1);
  spoken.length = 0;
  missing = false;
  elements.length = 0;
  chooseClips({ source: 'files' });
});
afterEach(() => {
  stop();
  page('hidden'); // every test begins with a context of its own
  jest.runOnlyPendingTimers();
  jest.useRealTimers();
  spoken.length = 0;
  remove('sounds', false);
  turnLog(false);
  clearLog();
});

it('has a file for a recorded word only, however it is capitalised', () => {
  expect(clipUrl('like')).toBe(url('like'));
  expect(clipUrl('January')).toBe(url('January'));
  expect(clipUrl('january')).toBe(url('January'));
  expect(clipUrl('record')).toBeUndefined(); // a homograph
  expect(clipUrl('constructor')).toBeUndefined();
  expect(clipUrl('I like it.')).toBeUndefined();
  chooseClips({ source: 'safari' });
  expect(clipUrl('like')).toBeUndefined();
});

it('reads a recorded word from its file, without Safari', async () => {
  const log: string[] = [];
  say('like', { onStart: () => log.push('start'), onDone: () => log.push('done') });
  await settle();
  expect(context.heardAt(context.currentTime)).toEqual([url('like')]);
  expect(log).toEqual([]); // the clock has not moved yet
  context.pass(1);
  expect(log).toEqual(['start', 'done']);
  expect(spoken).toEqual([]);
});

it('reads a recorded word at the chosen speed', async () => {
  applySpeech({ speechVoice: 'auto', speechRate: 0.75 });
  speakEnglish('like');
  await settle();
  expect(context.sources.at(-1)!.buffer!.duration).toBeCloseTo(1 / 0.75, 2);
  applySpeech({ speechVoice: 'auto', speechRate: 1 });
});

it('reads the translation with Safari, after the file has ended', async () => {
  say('like');
  speak('подобатися', { language: 'uk-UA' });
  await settle();
  expect(spoken).toEqual([]);
  context.pass(1);
  expect(spoken).toEqual(['подобатися']);
});

it('a stop silences the file and drops the translation after it', async () => {
  say('like');
  speak('подобатися', { language: 'uk-UA' });
  await settle();
  stop();
  context.pass(1);
  expect(spoken).toEqual([]);
});

it('any other text, and every text with the source «Safari», is read as before', () => {
  say('I like it.');
  chooseClips({ source: 'safari' });
  say('like');
  expect(spoken).toEqual(['I like it.', 'like']);
});

it('without a file Safari reads the word, and before its translation', async () => {
  missing = true;
  say('sheep');
  speak('вівця', { language: 'uk-UA' });
  await settle();
  jest.advanceTimersByTime(LOAD_LIMIT_MS);
  expect(spoken).toEqual(['sheep', 'вівця']);
});

it('a page that came instead of a file, and was cached, is asked for again past the cache', async () => {
  fetched.length = 0;
  stale = true;
  say('year');
  await settle();
  stale = false;
  context.pass(1.1);
  expect(fetched).toEqual([url('year'), `${url('year')} reload`]);
  expect(context.sources.at(-1)!.buffer!.name).toBe(url('year'));
  expect(spoken).toEqual([]);
});

it('loads the next word ahead, once', async () => {
  fetched.length = 0;
  prepare('water');
  prepare('not recorded');
  await settle();
  say('water');
  await settle();
  expect(fetched).toEqual([url('water')]);
});

it('remembers the choice, and takes a damaged one for the usual', () => {
  chooseClips({ source: 'safari' });
  clipChoice.setState({ source: 'files' });
  restoreClipChoice();
  expect(clipChoice.getState()).toEqual({ source: 'safari' });
  stored.set('zapas.clips', '{"source":"tape","voice":"bella"}');
  restoreClipChoice();
  expect(clipChoice.getState()).toEqual({ source: 'files' });
});

it('writes files down in the journal: ready, start, end and cut', async () => {
  turnLog(true);
  prepare('girl');
  await settle();
  say('girl');
  await settle();
  context.pass(1);
  say('girl');
  await settle();
  context.pass(0.1);
  stop();
  const lines = speechLog.getState().lines.map((line) => line.replace(/^\S+ \+\d+ | \|.*|\d+ ms|t=\S+/g, ''));
  expect(lines).toEqual([
    'file ready "girl", ',
    'file asked "girl", running ',
    'file onstart "girl", after , running ',
    'file onend "girl", running ',
    'file asked "girl", running ',
    'file onstart "girl", after , running ',
    'file cut "girl", running ',
    'stop: nothing is read',
  ]);
});

describe('when Web Audio does not sound', () => {
  it.each([
    ['suspended', { state: 'suspended', stuck: true }],
    ['running in name only', { frozen: true }],
  ])('(%s) Safari reads the word and then its translation, and the journal says so', async (_, how) => {
    turnLog(true);
    Object.assign(context, how);
    const started = jest.fn();
    say('like', { onStart: started });
    speak('подобатися', { language: 'uk-UA' });
    await settle();
    context.pass(START_LIMIT_MS / 1000 + 0.05);
    expect(started).not.toHaveBeenCalled();
    expect(spoken).toEqual(['like', 'подобатися']);
    const lines = speechLog.getState().lines.join('\n');
    expect(lines).toMatch(/file failed, Safari reads "like" the clock stands still, \w+ t=\d/);
    expect(lines).not.toContain('file onstart');
  });

});

// Another app, the lock screen, a call that covers the page: the page is hidden each time.
describe('the page is hidden and seen again', () => {
  const away = (ms = 40_000) => {
    page('hidden');
    jest.advanceTimersByTime(ms);
    page('visible');
  };
  const like = url('like');

  it('in the middle of a word: neither the file, nor its translation, nor Safari is heard after it', async () => {
    const old = context;
    say('like');
    speak('подобатися', { language: 'uk-UA' });
    await settle();
    old.pass(0.2);
    away();
    expect(old.state).toBe('closed');
    tap();
    await settle();
    context.pass(5);
    expect(context).not.toBe(old);
    expect(context.heardAt(0.05)).toEqual([]);
    expect(spoken).toEqual([]);
  });

  it('before a word has begun: it is not read by Safari instead', async () => {
    Object.assign(context, { frozen: true }); // the fallback would come in a moment
    say('like');
    await settle();
    away();
    await settle();
    jest.advanceTimersByTime(5000);
    expect(spoken).toEqual([]);
  });

  it('while Safari reads: the text is cut off, and nothing held back follows', () => {
    say('I like it.');
    synth.speaking = true;
    page('hidden');
    speak('Мені це подобається.', { language: 'uk-UA' }); // a timer of the test, say
    jest.advanceTimersByTime(5000);
    page('visible');
    jest.advanceTimersByTime(5000);
    expect(spoken).toEqual(['I like it.', 'cancel']);
  });

  it('a voice of Safari that had not started is not tried again after the return', async () => {
    getAvailableVoicesAsync.mockResolvedValue([{ identifier: 'x', name: 'Samantha', language: 'en-US', quality: 'Default' }]);
    await loadVoices();
    speakEnglish('I like it.');
    page('hidden');
    page('visible');
    jest.advanceTimersByTime(START_TIMEOUT_MS * 2);
    expect(spoken).toEqual(['I like it.']);
  });

  it('between words: the first tap makes a new context, and the next word is a file at once', async () => {
    say('like');
    await settle();
    context.pass(1.1);
    fetched.length = 0;
    away();
    const before = contexts.length;
    tap();
    say('like');
    await settle();
    expect(contexts).toHaveLength(before + 1);
    expect(context.heardAt(0)).toEqual([like]);
    context.pass(1.1);
    expect([fetched, spoken]).toEqual([[], []]);
  });

  it('several times in a row, with and without taps: one word, once, in the last context', async () => {
    say('like');
    away(300);
    away(300);
    tap();
    say('like');
    away(300);
    tap();
    tap();
    say('like');
    await settle();
    context.pass(2);
    const heard = contexts.flatMap((one) => one.sources.filter((s) => s.buffer!.name === like && !s.volume?.cut));
    expect(heard).toHaveLength(1);
    expect(contexts.filter((one) => one.state === 'running')).toEqual([context]);
    expect(spoken).toEqual([]);
  });

  it('a word asked for after the return but before any tap is read by Safari, without a wait', () => {
    away();
    say('like');
    expect(spoken).toEqual(['like']);
  });

  // A call, or the voice of Safari: the player cannot tell which (docs/19-pwa-speech.md).
  it('only a hidden page silences everything: a file interrupted on a page still seen is read by Safari', async () => {
    say('like');
    await settle();
    context.pass(0.2);
    context.become('interrupted');
    expect(context.heardAt(context.currentTime)).toEqual([]);
    expect(spoken).toEqual(['like']);
    synth.speaking = true;
    page('hidden');
    expect(spoken).toEqual(['like', 'cancel']);
    expect(context.state).toBe('closed');
  });
});

// The journal of 2026-12-22: 0.75 s after Safari begins to read, iOS interrupts the AudioContext of the
// page. That is the doing of the voice itself, and must not cut it off.
describe('Safari reads and interrupts the context', () => {
  const read = async (text = 'record') => {
    say(text, { onDone: () => void done.push(text) });
    synth.speaking = true;
    utterance.onstart?.();
    context.pass(0.75);
    context.become('interrupted');
    await settle();
  };
  const finish = () => {
    synth.speaking = false;
    utterance.onend?.();
  };
  const done: string[] = [];
  const resumes = () => contexts.reduce((sum, one) => sum + one.resumes, 0);
  beforeEach(() => {
    page('hidden');
    page('visible');
    tap();
    context.pass(0.1);
    done.length = 0;
  });
  afterEach(() => void (synth.speaking = false));

  it('after a return, word by word: each is read to its end', async () => {
    for (const text of ['record', 'live', 'use']) {
      tap();
      await read(text);
      expect(context.state).toBe('interrupted');
      jest.advanceTimersByTime(700);
      finish();
      jest.advanceTimersByTime(1000);
    }
    expect(spoken).toEqual(['record', 'live', 'use']); // no cancel, nothing read twice
    expect(done).toEqual(['record', 'live', 'use']);
  });

  it('while it reads, no context is made or woken, whatever is tapped', async () => {
    await read();
    const before = [contexts.length, resumes()];
    tap();
    tap();
    jest.advanceTimersByTime(2000);
    expect([contexts.length, resumes()]).toEqual(before);
    expect(spoken).toEqual(['record']);
  });

  it('the next tap, when it has ended, makes a new context for the file', async () => {
    await read();
    finish();
    jest.advanceTimersByTime(SETTLE_MS);
    const old = context;
    tap();
    say('like');
    await settle();
    expect(old.state).toBe('closed');
    expect(context.heardAt(0)).toEqual([url('like')]);
    context.pass(1.1);
    expect(spoken).toEqual(['record']);
  });

  it('a tap that cuts it off for a recorded word: the file waits until the voice has let go', async () => {
    say('record');
    synth.speaking = true;
    context.pass(0.3);
    const old = context;
    tap();
    stop(); // as speakEnglish does
    say('like');
    await settle();
    expect(old.heardAt(old.currentTime)).toEqual([]);
    old.pass(0.1);
    old.become('interrupted'); // 17…180 ms after the cut in the journal
    old.pass((SETTLE_MS - 100) / 1000);
    await settle();
    expect(context).not.toBe(old);
    expect(context.heardAt(0)).toEqual([url('like')]);
    context.pass(1.1);
    expect(spoken.filter((text) => text === 'like')).toEqual([]);
  });

  it('without a tap, as when a test goes on by itself, the same context is woken for the file', async () => {
    await read();
    finish();
    const [old, before] = [context, contexts.length];
    say('like');
    old.pass(SETTLE_MS / 1000);
    await settle();
    expect(contexts).toHaveLength(before);
    expect(old.state).toBe('running');
    expect(old.heardAt(old.currentTime)).toEqual([url('like')]);
    old.pass(1.1);
    expect(spoken).toEqual(['record']);
  });

  it('a tap during it makes no context once the page is hidden', async () => {
    await read();
    tap();
    synth.speaking = false;
    page('hidden');
    const before = contexts.length;
    jest.advanceTimersByTime(SETTLE_MS * 2);
    expect(contexts).toHaveLength(before);
  });
});

describe('the sound check', () => {
  const check = () => {
    const results: string[] = [];
    const done = checkSound((way, result) => void results.push(`${way} ${result}`));
    return { results, done };
  };

  it('plays one word through Web Audio, then through <audio>, whatever the source', async () => {
    chooseClips({ source: 'safari' });
    const { results, done } = check();
    expect(elements[0]).toMatchObject({ src: url('water'), loaded: 1 }); // inside the tap
    await settle();
    context.pass(1.1);
    await settle();
    expect(results).toEqual(['webAudio playing', 'webAudio ended']);
    context.pass(CHECK_PAUSE_MS / 1000);
    await settle();
    elements[0].onended!();
    await done;
    expect(results.slice(2)).toEqual(['element playing', 'element ended']);
    expect(spoken).toEqual([]);
  });

  it('goes on to <audio> when Web Audio is silent, and tells of a refusal', async () => {
    context.frozen = true;
    const { results, done } = check();
    elements[0].refused = true;
    await settle();
    context.pass(START_LIMIT_MS / 1000 + 0.05);
    await settle();
    context.pass(CHECK_PAUSE_MS / 1000);
    await done;
    expect(results).toEqual(['webAudio playing', 'webAudio failed', 'element playing', 'element failed']);
    expect(spoken).toEqual([]);
  });

  it('ends when the page is hidden, and is not heard after the return', async () => {
    const { results, done } = check();
    await settle();
    context.pass(0.2);
    page('hidden');
    await done;
    page('visible');
    const play = jest.spyOn(elements[0], 'play');
    jest.advanceTimersByTime(10_000);
    await settle();
    expect(play).not.toHaveBeenCalled();
    expect(results).toEqual(['webAudio playing']);
  });

  it('does not wait for an <audio> that never ends', async () => {
    const { results, done } = check();
    await settle();
    context.pass(1.1);
    await settle();
    context.pass((CHECK_PAUSE_MS + 10) / 1000);
    await settle();
    context.pass(WAY_LIMIT_MS / 1000);
    await done;
    expect(results.at(-1)).toBe('element failed');
  });
});

it('«Скинути все» brings back the files and every suspect', () => {
  turnLog(true);
  chooseClips({ source: 'safari' });
  remove('cancel', true);
  remove('sounds', true);
  resetChecks();
  expect(speechLog.getState().removed).toEqual([]);
  expect(clipChoice.getState()).toEqual({ source: 'files' });
  expect(JSON.parse(stored.get('zapas.speechlog')!)).toEqual({ on: true, removed: [] });
});

describe('answer sounds of the web', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- after the globals above
  const { afterSoundMs, playSound, SOUND_CLEAR_S } = require('../feedback/sounds.web') as typeof import('../feedback/sounds.web');
  const { played } = jest.requireMock('../feedback/mediaSounds') as { played: string[] };
  beforeEach(() => void (played.length = 0));

  it('after a return ring in the new context; in the very tap that makes it, through <audio>', async () => {
    playSound('correct');
    page('hidden');
    playSound('done'); // by a timer, with nobody there
    page('visible');
    expect(played).toEqual(['stop']);
    tap();
    playSound('wrong');
    expect(played).toEqual(['stop', 'wrong']);
    await settle();
    context.pass(0.1);
    const before = context.sources.length;
    playSound('correct');
    expect(context.sources.length).toBe(before + 1);
    context.pass(1);
    expect(played).toEqual(['stop', 'wrong']);
  });

  it('ring in Web Audio, and the word waits only until the sound has died away', async () => {
    await settle(); // loaded by the first tap
    playSound('correct');
    expect(played).toEqual([]);
    expect(afterSoundMs()).toBeCloseTo(SOUND_CLEAR_S.correct * 1000);
    context.pass(0.1);
    expect(afterSoundMs()).toBeCloseTo((SOUND_CLEAR_S.correct - 0.1) * 1000);
    context.pass(1);
    expect(afterSoundMs()).toBe(0);
  });

  it.each([
    ['asleep', { state: 'suspended', stuck: true }],
    ['running in name only', { frozen: true }],
  ])('are played the old way when Web Audio is %s', async (_, how) => {
    await settle();
    Object.assign(context, how);
    playSound('correct');
    context.pass(RING_LIMIT_MS / 1000);
    expect(played).toEqual(['correct']);
  });

  it('with the source «Safari» go the old way, with the old pause', () => {
    chooseClips({ source: 'safari' });
    playSound('wrong');
    expect(played).toEqual(['wrong']);
    expect(afterSoundMs()).toBe(350);
  });

  it('are left out by the switch of the journal, while the pause stays', () => {
    turnLog(true);
    remove('sounds', true);
    const before = context.sources.length;
    playSound('correct');
    expect(context.sources.length).toBe(before);
    expect(played).toEqual([]);
    expect(afterSoundMs()).toBeCloseTo(SOUND_CLEAR_S.correct * 1000);
  });
});

jest.mock('../feedback/mediaSounds', () => {
  const played: string[] = [];
  return {
    played,
    SOURCES: { correct: 1, wrong: 2, done: 3 },
    playMedia: (kind: string) => void played.push(kind),
    stopMedia: () => void played.push('stop'),
    AFTER_MEDIA_MS: 350,
  };
});
jest.mock('expo-asset', () => ({ Asset: { fromModule: (id: number) => ({ uri: `sound${id}.wav` }) } }));
