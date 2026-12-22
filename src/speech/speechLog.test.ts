// The journal of speech in the browser and its switches (docs/19-pwa-speech.md).
import { clipChoice } from './clipChoice.web';
import { CUT_PAUSE_MS, speak, stop } from './engine.web';
import { applySpeech, loadVoices, speakEnglish, START_TIMEOUT_MS, stopSpeaking } from './speak';
import { clearLog, isRemoved, logText, markHeard, remove, restoreLog, speechLog, SUSPECTS, turnLog } from './speechLog.web';
import { unlockSpeechOnFirstTouch } from './unlock.web';

jest.mock('expo-speech', () => ({
  getAvailableVoicesAsync: async () => [{ identifier: 'samantha', name: 'Samantha', language: 'en-US', quality: 'Default' }],
}));
jest.mock('./engine', () => jest.requireActual('./engine.web'));

clipChoice.setState({ source: 'safari' }); // the voice of Safari is what is tested here, not the files

class Utterance extends EventTarget {
  lang = '';
  rate = 1;
  volume = 1;
  voice: { name: string } | null = null;
  constructor(public text: string) {
    super();
  }
}

const calls: string[] = [];
const spoken: Utterance[] = [];
const synth = {
  speaking: false,
  pending: false,
  getVoices: () => [{ voiceURI: 'samantha', name: 'Samantha', lang: 'en-US' }],
  speak: (utterance: Utterance) => {
    calls.push(`speak ${utterance.text}`);
    spoken.push(utterance);
    synth.speaking = true;
  },
  cancel: () => {
    calls.push('cancel');
    synth.speaking = false;
  },
};
const clicks: (() => void)[] = [];
const stored = new Map<string, string>();
class Media extends EventTarget {
  src = 'https://example.com/assets/correct.0a1b.wav';
  played = 0;
  play() {
    this.played += 1;
    return Promise.resolve();
  }
}
Object.assign(globalThis, {
  window: { speechSynthesis: synth, addEventListener: (_: string, run: () => void) => void clicks.push(run) },
  document: { addEventListener: () => undefined, querySelector: () => null },
  location: { search: '' },
  localStorage: { getItem: (key: string) => stored.get(key) ?? null, setItem: (key: string, value: string) => void stored.set(key, value) },
  SpeechSynthesisUtterance: Utterance,
  HTMLMediaElement: Media,
});

/** The lines without their times. */
const lines = () => speechLog.getState().lines.map((line) => line.replace(/^\S+ \+\d+ /, ''));

beforeEach(async () => {
  jest.useFakeTimers();
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  applySpeech({ speechVoice: 'auto', speechRate: 1 });
  await loadVoices();
  turnLog(true);
});
afterEach(() => {
  stopSpeaking();
  jest.runOnlyPendingTimers();
  jest.useRealTimers();
  jest.restoreAllMocks();
  for (const suspect of SUSPECTS) remove(suspect, false);
  turnLog(false);
  clearLog();
  synth.speaking = false;
  calls.length = 0;
  spoken.length = 0;
  Object.assign(globalThis.location, { search: '' });
});

it('writes calls with the text and the state before and after, and the answers of the browser', () => {
  speak('cat', { language: 'en-US', voice: 'samantha', rate: 1 });
  spoken[0].dispatchEvent(new Event('start'));
  synth.speaking = false;
  spoken[0].dispatchEvent(new Event('end'));
  stop();
  expect(lines()).toEqual([
    expect.stringMatching(/^speak #\d+ "cat" en-US voice=Samantha rate=1 volume=1 \| speaking=0→1 pending=0$/),
    expect.stringMatching(/^onstart #\d+ "cat" \| speaking=1 pending=0$/),
    expect.stringMatching(/^onend #\d+ "cat" \| speaking=0 pending=0$/),
    'stop: nothing is read | speaking=0 pending=0',
  ]);
});

it('writes down a cut-off, the pause after it and the mark of the user', () => {
  speak('cat');
  stop();
  speak('dog');
  jest.advanceTimersByTime(CUT_PAUSE_MS);
  markHeard();
  expect(lines().map((line) => line.replace(/#\d+ | \|.*| voice=.*/g, ''))).toEqual([
    'speak "cat" ',
    'cancel',
    'waits out the pause "dog"',
    'speak "dog" ',
    '>>> HEARD',
  ]);
  expect(logText()).toContain('>>> HEARD');
});

it('turned off, writes nothing and removes nothing, whatever was chosen', () => {
  remove('cancel', true);
  clearLog();
  turnLog(false);
  expect(isRemoved('cancel')).toBe(false);
  speak('cat');
  stop();
  expect(calls).toEqual(['speak cat', 'cancel']);
  expect(lines()).toEqual([]);
});

describe('each suspect can be taken away', () => {
  it('cancel: the new text follows the old one, at once', () => {
    remove('cancel', true);
    speak('cat');
    stop();
    speak('dog');
    expect(calls).toEqual(['speak cat', 'speak dog']);
  });

  it('the pause after cancel', () => {
    remove('pause', true);
    speak('cat');
    stop();
    speak('dog');
    expect(calls).toEqual(['speak cat', 'cancel', 'speak dog']);
  });

  it('the second reading of a voice that did not report its start', () => {
    speakEnglish('cat');
    jest.advanceTimersByTime(START_TIMEOUT_MS + CUT_PAUSE_MS);
    expect(calls).toEqual(['speak cat', 'cancel', 'speak cat']);

    stopSpeaking();
    jest.runOnlyPendingTimers();
    calls.length = 0;
    applySpeech({ speechVoice: 'auto', speechRate: 1 });
    remove('fallback', true);
    speakEnglish('dog');
    jest.advanceTimersByTime(START_TIMEOUT_MS + CUT_PAUSE_MS);
    expect(calls).toEqual(['speak dog']);
  });

  it('the chosen voice', () => {
    remove('voice', true);
    speak('cat', { voice: 'samantha' });
    expect(spoken[0].voice).toBeNull();
  });

  it('the silent text of the first tap', () => {
    remove('unlock', true);
    unlockSpeechOnFirstTouch();
    clicks.at(-1)!();
    expect(calls).toEqual([]);
  });

  it('answer sounds: the player is told it plays, and nothing sounds', async () => {
    const media = new Media();
    await media.play();
    expect(media.played).toBe(1);
    remove('sounds', true);
    await media.play();
    expect(media.played).toBe(1);
    expect(lines().map((line) => line.replace(/ \|.*/, ''))).toEqual(
      expect.arrayContaining(['sound play() correct', 'sound left out correct']),
    );
  });
});

describe('what is remembered', () => {
  it('the choice survives a restart, and the address turns the journal on and off', () => {
    remove('voice', true);
    speechLog.setState({ on: false, removed: [] });
    restoreLog();
    expect(speechLog.getState()).toMatchObject({ on: true, removed: ['voice'] });

    Object.assign(globalThis.location, { search: '?speechlog=0' });
    restoreLog();
    expect(speechLog.getState().on).toBe(false);
    Object.assign(globalThis.location, { search: '?speechlog=1' });
    restoreLog();
    expect(speechLog.getState().on).toBe(true);
  });
});
