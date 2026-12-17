import * as Speech from 'expo-speech';

import { applySpeech, loadVoices, speakEnglish, START_TIMEOUT_MS, stopSpeaking } from './speak';

jest.mock('expo-speech', () => ({
  speak: jest.fn(),
  stop: jest.fn(),
  getAvailableVoicesAsync: jest.fn(async () => [
    { identifier: 'id.Ava', name: 'Ava', language: 'en-US', quality: 'Enhanced' },
    { identifier: 'id.Samantha', name: 'Samantha', language: 'en-US', quality: 'Default' },
  ]),
}));

const calls = () => jest.mocked(Speech.speak).mock.calls;
const used = () => calls().map(([, options]) => options?.voice);
const start = () => (calls().at(-1)![1]!.onStart as () => void)();

beforeEach(async () => {
  jest.useFakeTimers();
  jest.mocked(Speech.speak).mockClear();
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  applySpeech({ speechVoice: 'id.Samantha', speechRate: 1 });
  await loadVoices();
});
afterEach(() => {
  stopSpeaking();
  jest.useRealTimers();
  jest.restoreAllMocks();
});

it('speaks with the saved voice and speed', () => {
  applySpeech({ speechVoice: 'id.Samantha', speechRate: 0.75 });
  speakEnglish('cat');

  expect(calls()[0]).toEqual(['cat', expect.objectContaining({ language: 'en-US', voice: 'id.Samantha', rate: 0.75 })]);
});

it('a sample speaks with the voice asked for', () => {
  speakEnglish('cat', 'id.Ava');

  expect(used()).toEqual(['id.Ava']);
});

it('a voice that started is left alone', () => {
  speakEnglish('cat');
  start();
  jest.advanceTimersByTime(START_TIMEOUT_MS);

  expect(used()).toEqual(['id.Samantha']);
});

it('a silent voice gives way to the best one, and then to none', () => {
  speakEnglish('cat');
  jest.advanceTimersByTime(START_TIMEOUT_MS);
  jest.advanceTimersByTime(START_TIMEOUT_MS);
  jest.advanceTimersByTime(START_TIMEOUT_MS);

  expect(used()).toEqual(['id.Samantha', 'id.Ava', undefined]);
});

it('choosing the voice again gives it another try', () => {
  speakEnglish('cat');
  jest.advanceTimersByTime(START_TIMEOUT_MS);
  applySpeech({ speechVoice: 'id.Samantha', speechRate: 1 });
  speakEnglish('dog');

  expect(used().at(-1)).toBe('id.Samantha');
});

it('stopping or a newer word drops the wait for the older one', () => {
  speakEnglish('cat');
  stopSpeaking();
  jest.advanceTimersByTime(START_TIMEOUT_MS);
  speakEnglish('dog');
  speakEnglish('cow');
  start();
  jest.advanceTimersByTime(START_TIMEOUT_MS);

  expect(calls().map(([text]) => text)).toEqual(['cat', 'dog', 'cow']);
});
