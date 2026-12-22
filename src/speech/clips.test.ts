// Which word is read from a file and how it takes turns with the voice of Safari.
import clips from './clips.json';
import { chooseClips, clipChoice, restoreClipChoice } from './clipChoice.web';
import { clipUrl } from './clips.web';
import { prepare, speak, stop } from './engine.web';
import { LOAD_LIMIT_MS } from './clipPlayer.web';
import { clearLog, remove, speechLog, turnLog } from './speechLog.web';
import { bytesOf, FakeAudioContext, settle } from './testing/audioContext';
import { unlockSpeechOnFirstTouch } from './unlock.web';

jest.mock('expo-speech', () => ({ getAvailableVoicesAsync: jest.fn() }));

class Utterance extends EventTarget {
  onend?: () => void;
  constructor(public text: string) {
    super();
  }
}

const context = new FakeAudioContext();
const spoken: string[] = []; // by Safari
const fetched: string[] = [];
const clicks: (() => void)[] = [];
const stored = new Map<string, string>();
let missing = false;
const synth = {
  speaking: false,
  pending: false,
  getVoices: () => [],
  speak: ({ text }: Utterance) => void spoken.push(text),
  cancel: () => {
    synth.speaking = false;
    spoken.push('cancel');
  },
};
Object.assign(globalThis, {
  window: {
    speechSynthesis: synth,
    AudioContext: function () {
      return context;
    },
    addEventListener: (type: string, run: () => void) => void (type === 'click' && clicks.push(run)),
  },
  document: { addEventListener: () => undefined, querySelector: () => null },
  location: { search: '' },
  localStorage: { getItem: (key: string) => stored.get(key) ?? null, setItem: (key: string, value: string) => void stored.set(key, value) },
  SpeechSynthesisUtterance: Utterance,
  HTMLMediaElement: class extends EventTarget {
    play() {}
  },
  fetch: async (url: string) => {
    fetched.push(url);
    return { ok: !missing, status: missing ? 404 : 200, arrayBuffer: async () => bytesOf(url) };
  },
});

const url = (word: keyof typeof clips.words, voice = 'heart') => `/words/${clips.version}/${voice}/${clips.words[word]}.mp3`;
const say = (text: string, options = {}) => speak(text, { language: 'en-US', ...options });

unlockSpeechOnFirstTouch();

beforeEach(() => {
  jest.useFakeTimers();
  for (const click of clicks) click(); // the user has touched the screen
  spoken.length = 0;
  missing = false;
  chooseClips({ source: 'files', voice: 'heart' });
});
afterEach(() => {
  stop();
  context.pass(10);
  jest.runOnlyPendingTimers();
  jest.useRealTimers();
  spoken.length = 0;
  remove('sounds', false);
  turnLog(false);
  clearLog();
});

it('has a file for a recorded word only, however it is capitalised, in the chosen voice', () => {
  expect(clipUrl('like')).toBe(url('like'));
  expect(clipUrl('January')).toBe(url('January'));
  expect(clipUrl('january')).toBe(url('January'));
  chooseClips({ voice: 'michael' });
  expect(clipUrl('like')).toBe(url('like', 'michael'));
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
  context.pass(1);
  expect(log).toEqual(['start', 'done']);
  expect(spoken).toEqual([]);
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
  chooseClips({ source: 'safari', voice: 'fenrir' });
  clipChoice.setState({ source: 'files', voice: 'heart' });
  restoreClipChoice();
  expect(clipChoice.getState()).toEqual({ source: 'safari', voice: 'fenrir' });
  stored.set('zapas.clips', '{"source":"tape","voice":7}');
  restoreClipChoice();
  expect(clipChoice.getState()).toEqual({ source: 'files', voice: 'heart' });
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
  stop();
  const lines = speechLog.getState().lines.map((line) => line.replace(/^\S+ \+\d+ | \|.*|\d+ ms/g, ''));
  expect(lines).toEqual([
    'file ready "girl" heart, ',
    'file asked "girl" heart',
    'file onstart "girl" heart, after ',
    'file onend "girl" heart',
    'file asked "girl" heart',
    'file onstart "girl" heart, after ',
    'file cut "girl" heart',
    'stop: nothing is read',
  ]);
});

describe('answer sounds of the web', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- after the globals above
  const { afterSoundMs, playSound, SOUND_CLEAR_S } = require('../feedback/sounds.web') as typeof import('../feedback/sounds.web');
  const { played } = jest.requireMock('../feedback/mediaSounds') as { played: string[] };
  beforeEach(() => void (played.length = 0));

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
    AFTER_MEDIA_MS: 350,
  };
});
jest.mock('expo-asset', () => ({ Asset: { fromModule: (id: number) => ({ uri: `sound${id}.wav` }) } }));
