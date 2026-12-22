// The web versions of ./engine.ts and ./unlock.ts (docs/18-pwa.md).
import { speak } from './engine.web';
import { unlockSpeechOnFirstTouch } from './unlock.web';

jest.mock('expo-speech', () => ({ getAvailableVoicesAsync: jest.fn(), stop: jest.fn() }));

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
  const synth = {
    speaking: false,
    pending: false,
    getVoices: () => [{ voiceURI: 'samantha' }, { voiceURI: 'lesya' }],
    speak: (utterance: Utterance) => void spoken.push(utterance),
  };
  const listeners: { type: string; run: () => void; options: unknown }[] = [];
  const window = {
    speechSynthesis: synth,
    addEventListener: (type: string, run: () => void, options: unknown) => void listeners.push({ type, run, options }),
  };
  Object.assign(globalThis, { window, SpeechSynthesisUtterance: Utterance });
  return { spoken, synth, listeners };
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
