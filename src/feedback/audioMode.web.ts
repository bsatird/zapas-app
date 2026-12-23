// The web version of ./audioMode.ts: expo-audio does nothing there. Web Audio, which plays the
// recorded words, obeys the silent switch of an iPhone unless the page asks for «playback».
// Safari 16.4 and later; elsewhere there is no audioSession and no switch.
export function applyAudioMode(playsInSilentMode: boolean): void {
  const { audioSession } = navigator as { audioSession?: { type: string } };
  if (audioSession) audioSession.type = playsInSilentMode ? 'playback' : 'auto';
}
