import { speechLog, turnLog } from '../speech/speechLog.web';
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

it('writes the change down in the journal', () => {
  const audioSession = Object.assign(new EventTarget(), { type: 'auto', state: 'inactive' });
  Object.defineProperty(globalThis, 'navigator', { value: { audioSession }, configurable: true });
  Object.assign(globalThis, {
    window: { speechSynthesis: { speaking: false, pending: false }, addEventListener: () => undefined },
    document: { addEventListener: () => undefined },
    HTMLMediaElement: class {
      play() {}
    },
    localStorage: { setItem: () => undefined },
  });
  turnLog(true);
  applyAudioMode(true);
  expect(speechLog.getState().lines.at(-1)).toMatch(
    /audio session type auto → playback \| speaking=0 pending=0 session=playback\/inactive$/,
  );
});
