import { createEffects } from './effects';

const spoken: string[] = [];
const played: string[] = [];
const mockDone: (() => void)[] = [];
jest.mock('../speech/speak', () => ({
  speakEnglish: (text: string) => spoken.push(text),
  speakUkrainian: (text: string, onDone?: () => void) => {
    spoken.push(`uk ${text}`);
    if (onDone) mockDone.push(onDone);
  },
}));
jest.mock('expo-speech', () => ({ stop: jest.fn(() => void spoken.push('stop')) }));
jest.mock('expo-haptics', () => ({
  notificationAsync: jest.fn(async (type: string) => void played.push(type)),
  selectionAsync: jest.fn(async () => void played.push('selection')),
  NotificationFeedbackType: { Success: 'success', Error: 'error', Warning: 'warning' },
}));
jest.mock('expo-audio', () => ({
  createAudioPlayer: () => ({
    seekTo: async () => {},
    play: () => played.push('play'),
  }),
}));

beforeEach(() => {
  jest.useFakeTimers();
  spoken.length = 0;
  played.length = 0;
});
afterEach(() => jest.useRealTimers());

it('reads the translation after the English word', () => {
  const effects = createEffects();
  effects.speak('cat', { translation: 'кіт' });
  expect(spoken).toEqual(['cat', 'uk кіт']);
});

it('reads a translation alone, cutting off what was being read, and reports the end', () => {
  const effects = createEffects();
  const done = jest.fn();
  mockDone.length = 0;
  effects.speakTranslation('пес', { afterSound: true, onDone: done });
  expect(spoken).toEqual([]);
  jest.runAllTimers();
  expect(spoken).toEqual(['stop', 'uk пес']);
  mockDone[0]();
  expect(done).toHaveBeenCalledTimes(1);
});

it('speaks at once, or after the answer sound', () => {
  const effects = createEffects();
  effects.speak('cat');
  expect(spoken).toEqual(['cat']);
  effects.speak('dog', { afterSound: true });
  expect(spoken).toEqual(['cat']);
  jest.runAllTimers();
  expect(spoken).toEqual(['cat', 'dog']);
});

it('a delayed word is dropped by stop or by a newer one', () => {
  const effects = createEffects();
  effects.speak('cat', { afterSound: true });
  effects.stopSpeech();
  effects.speak('dog', { afterSound: true });
  effects.speak('cow');
  jest.runAllTimers();
  expect(spoken.filter((s) => s !== 'stop')).toEqual(['cow']);
});

it('maps vibration kinds and plays a sound from the start', async () => {
  const effects = createEffects();
  effects.haptic('success');
  effects.haptic('warning');
  effects.haptic('tap');
  effects.sound('correct');
  await Promise.resolve();
  await Promise.resolve();
  expect(played).toEqual(['success', 'warning', 'selection', 'play']);
});
