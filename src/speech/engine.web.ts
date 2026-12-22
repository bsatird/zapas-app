// The web version of ./engine.ts. Speech.speak of expo-speech waits for the voice list before it
// speaks a text with a chosen voice: the translation, which has none, was then read before the word.
// Here a text is queued at once. A text that was cut off reports no error, as on iOS.
import { getAvailableVoicesAsync, stop, type SpeechOptions } from 'expo-speech';

export { getAvailableVoicesAsync, stop };

export function speak(text: string, { language, voice, rate, onStart, onDone, onError }: SpeechOptions = {}): void {
  const utterance = new SpeechSynthesisUtterance(text);
  if (language) utterance.lang = language;
  if (rate !== undefined) utterance.rate = rate;
  const chosen = voice && window.speechSynthesis.getVoices().find((item) => item.voiceURI === voice);
  if (chosen) utterance.voice = chosen;
  utterance.onstart = () => void onStart?.();
  utterance.onend = () => void onDone?.();
  utterance.onerror = ({ error }) => {
    if (error !== 'interrupted' && error !== 'canceled') void onError?.(new Error(error));
  };
  window.speechSynthesis.speak(utterance);
}
