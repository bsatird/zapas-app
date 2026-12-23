// The web versions of ./engine.ts and ./unlock.ts (docs/18-pwa.md).
import { CUT_PAUSE_MS, speak, stop } from './engine.web';
import { speakEnglish, speakUkrainian, stopSpeaking } from './speak';
import { unlockSpeechOnFirstTouch } from './unlock.web';

jest.mock('expo-speech', () => ({ getAvailableVoicesAsync: jest.fn(), stop: jest.fn() }));
// speak.ts as the web build has it: with the web engine.
jest.mock('./engine', () => jest.requireActual('./engine.web'));
// The voice of Safari is what is tested here: no word has a file (./clips.test.ts has those).
jest.mock('./clips.web', () => ({ clipUrl: () => undefined }));

class Utterance {
  lang = '';
  rate = 1;
  volume = 1;
  voice: object | null = null;
  onstart?: () => void;
  onend?: () => void;
  onerror?: (event: { error: string }) => void;
  constructor(public text: string) {}
}

function browser() {
  const spoken: Utterance[] = [];
  const calls: string[] = [];
  const synth = {
    speaking: false,
    pending: false,
    getVoices: () => [{ voiceURI: 'samantha' }, { voiceURI: 'lesya' }],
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
  const listeners: { type: string; run: () => void; options: unknown }[] = [];
  const window = {
    speechSynthesis: synth,
    addEventListener: (type: string, run: () => void, options: unknown) => void listeners.push({ type, run, options }),
  };
  Object.assign(globalThis, { window, document: { visibilityState: 'visible' }, SpeechSynthesisUtterance: Utterance });
  return { spoken, synth, calls, listeners };
}

describe('speech in the browser', () => {
  it('queues both texts at once, in the order asked, even with a voice chosen', () => {
    const { spoken } = browser();
    speak('cat', { language: 'en-US', voice: 'samantha', rate: 0.75 });
    speak('кіт', { language: 'uk-UA' });
    expect(spoken.map((u) => u.text)).toEqual(['cat', 'кіт']);
    expect(spoken[0]).toMatchObject({ lang: 'en-US', rate: 0.75, voice: { voiceURI: 'samantha' } });
    expect(spoken[1].voice).toBeNull();
  });

  it('reports the start and the end, and no error for a text that was cut off', () => {
    const { spoken } = browser();
    const log: string[] = [];
    speak('cat', {
      onStart: () => void log.push('start'),
      onDone: () => void log.push('done'),
      onError: (error) => void log.push(error.message),
    });
    spoken[0].onstart?.();
    spoken[0].onend?.();
    spoken[0].onerror?.({ error: 'interrupted' });
    spoken[0].onerror?.({ error: 'canceled' });
    spoken[0].onerror?.({ error: 'synthesis-failed' });
    expect(log).toEqual(['start', 'done', 'synthesis-failed']);
  });

  it('unlocks speech inside the first tap, with a silent utterance', () => {
    const { spoken, listeners } = browser();
    unlockSpeechOnFirstTouch();
    expect(listeners).toHaveLength(1);
    expect(listeners[0]).toMatchObject({ type: 'click', options: { capture: true, once: true } });
    expect(spoken).toHaveLength(0);
    listeners[0].run();
    expect(spoken).toHaveLength(1);
    expect(spoken[0].volume).toBe(0);
  });
});

describe('the order of calls when one word gives way to the next', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => {
    jest.runOnlyPendingTimers();
    jest.useRealTimers();
  });

  // A test goes on: `next` stops the speech, then the new word stops it again and speaks.
  const goOn = () => {
    stopSpeaking();
    speakEnglish('dog');
  };

  it('after a word that was read to the end: one speak, at once, and no cancel', () => {
    const { calls, synth } = browser();
    speakEnglish('cat');
    synth.speaking = false;
    goOn();
    expect(calls).toEqual(['speak cat', 'speak dog']);
  });

  it('while a word is being read: one cancel, and the new texts only after a pause', () => {
    const { calls } = browser();
    speakEnglish('cat');
    goOn();
    speakUkrainian('пес');
    expect(calls).toEqual(['speak cat', 'cancel']);
    jest.advanceTimersByTime(CUT_PAUSE_MS);
    expect(calls).toEqual(['speak cat', 'cancel', 'speak dog', 'speak пес']);
  });

  it('a text still waiting out the pause is dropped by a newer one', () => {
    const { calls } = browser();
    speak('cat');
    stop();
    speak('dog');
    stop();
    speak('cow');
    jest.advanceTimersByTime(CUT_PAUSE_MS);
    expect(calls).toEqual(['speak cat', 'cancel', 'speak cow']);
  });
});
