// The web version of ./engine.ts. Speech.speak of expo-speech waits for the voice list before it
// speaks a text with a chosen voice: the translation, which has none, was then read before the word.
// Here a text is queued at once. A text that was cut off reports no error, as on iOS.
import { getAvailableVoicesAsync, type SpeechOptions } from 'expo-speech';

import { isRemoved, log, logged, loggedSpeak } from './speechLog.web';

export { getAvailableVoicesAsync };

/** After cutting a text off, Safari on iOS is given this long before the next one: a text queued
 * in the same moment goes to the system while the old sound may not have died out yet. */
export const CUT_PAUSE_MS = 100;

let held: SpeechSynthesisUtterance[] = []; // asked for during the pause
let pause: ReturnType<typeof setTimeout> | undefined;

export function stop(): void {
  if (held.length > 0) log('dropped in the pause', held.map(({ text }) => `"${text}"`).join(' '));
  held = [];
  const synth = window.speechSynthesis;
  // Nothing to cut off: no cancel, and the next text is not made to wait.
  if (!synth.speaking && !synth.pending) return log('stop: nothing is read');
  if (isRemoved('cancel')) return log('stop: cancel left out');
  logged('cancel', () => synth.cancel());
  clearTimeout(pause);
  pause = undefined;
  if (isRemoved('pause')) return;
  pause = setTimeout(() => {
    pause = undefined;
    for (const utterance of held.splice(0)) loggedSpeak(utterance);
  }, CUT_PAUSE_MS);
}

export function speak(text: string, { language, voice, rate, onStart, onDone, onError }: SpeechOptions = {}): void {
  const utterance = new SpeechSynthesisUtterance(text);
  if (language) utterance.lang = language;
  if (rate !== undefined) utterance.rate = rate;
  const chosen = voice && !isRemoved('voice') && window.speechSynthesis.getVoices().find((item) => item.voiceURI === voice);
  if (chosen) utterance.voice = chosen;
  utterance.onstart = () => void onStart?.();
  utterance.onend = () => void onDone?.();
  utterance.onerror = ({ error }) => {
    if (error !== 'interrupted' && error !== 'canceled') void onError?.(new Error(error));
  };
  // Reported as started at once, a voice is never given up as silent (START_TIMEOUT_MS).
  if (isRemoved('fallback')) void onStart?.();
  if (pause === undefined) loggedSpeak(utterance);
  else {
    held.push(utterance);
    log('waits out the pause', `"${text}"`);
  }
}
