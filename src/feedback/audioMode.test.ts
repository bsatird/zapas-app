import { applyAudioMode } from './audioMode';

const mockAudioMode = jest.fn(async (_mode: unknown) => {});
jest.mock('expo-audio', () => ({ setAudioModeAsync: (mode: unknown) => mockAudioMode(mode) }));

it.each([false, true])('playsInSilentMode %s follows the setting and lets other audio play', (on) => {
  applyAudioMode(on);
  expect(mockAudioMode).toHaveBeenLastCalledWith({ playsInSilentMode: on, interruptionMode: 'mixWithOthers' });
});
