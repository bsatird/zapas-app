import { applyAudioMode } from './audioMode.web';

it('asks Safari to play in silent mode, and does without the API elsewhere', () => {
  const audioSession = { type: 'auto' };
  Object.defineProperty(globalThis, 'navigator', { value: { audioSession }, configurable: true });
  applyAudioMode(true);
  expect(audioSession.type).toBe('playback');
  applyAudioMode(false);
  expect(audioSession.type).toBe('auto');
  Object.defineProperty(globalThis, 'navigator', { value: {}, configurable: true });
  expect(() => applyAudioMode(true)).not.toThrow();
});
