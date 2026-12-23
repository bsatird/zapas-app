// The web version of ./engine.ts. Speech.speak of expo-speech waits for the voice list before it
// speaks a text with a chosen voice: the translation, which has none, was then read before the word.
// Here a text is queued at once. A text that was cut off reports no error, as on iOS.
// A recorded English word is played from its file instead (./clips.web.ts, docs/19-pwa-speech.md).
import { getAvailableVoicesAsync, type SpeechOptions } from 'expo-speech';

import { clipPlayer, clipUrl } from './clips.web';
import { safariWentQuiet } from './safariVoice.web';

export { getAvailableVoicesAsync };

/** After cutting a text off, Safari on iOS is given this long before the next one: a text queued
 * in the same moment goes to the system while the old sound may not have died out yet. */
export const CUT_PAUSE_MS = 100;

let held: SpeechSynthesisUtterance[] = []; // asked for during the pause or a recorded word
let pause: ReturnType<typeof setTimeout> | undefined;
let fileOn = false; // a recorded word is loading or sounding

/** Reads what was held back, once nothing stands in the way. */
function release(): void {
  if (pause !== undefined || fileOn) return;
  for (const utterance of held.splice(0)) window.speechSynthesis.speak(utterance);
}

/** Loads the file of a word that will be read soon. */
export function prepare(text: string): void {
  const url = clipUrl(text);
  if (url) clipPlayer.load(url).catch(() => undefined); // asked for again when the word is read
}

export function stop(): void {
  held = [];
  if (fileOn) {
    fileOn = false;
    clipPlayer.stop();
  }
  const synth = window.speechSynthesis;
  // Nothing to cut off: no cancel, and the next text is not made to wait.
  if (!synth.speaking && !synth.pending) return;
  synth.cancel();
  safariWentQuiet();
  clearTimeout(pause);
  pause = setTimeout(() => {
    pause = undefined;
    release();
  }, CUT_PAUSE_MS);
}

export function speak(text: string, { language, voice, rate, onStart, onDone, onError }: SpeechOptions = {}): void {
  // A timer may ask for a word after the page has gone: it would be heard there, or at the return.
  if (document.visibilityState === 'hidden') return;
  const utterance = new SpeechSynthesisUtterance(text);
  if (language) utterance.lang = language;
  if (rate !== undefined) utterance.rate = rate;
  const chosen = voice && window.speechSynthesis.getVoices().find((item) => item.voiceURI === voice);
  if (chosen) utterance.voice = chosen;
  utterance.onstart = () => void onStart?.();
  utterance.onend = () => {
    safariWentQuiet();
    void onDone?.();
  };
  utterance.onerror = ({ error }) => {
    safariWentQuiet();
    if (error !== 'interrupted' && error !== 'canceled') void onError?.(new Error(error));
  };
  const url = language === 'en-US' ? clipUrl(text) : undefined;
  if (url) {
    fileOn = true;
    const events = {
      onStart: () => void onStart?.(),
      onEnd: () => {
        fileOn = false;
        void onDone?.();
        release();
      },
      // Safari reads the word instead, before whatever waited for it.
      onFail: () => {
        fileOn = false;
        held.unshift(utterance);
        release();
      },
    };
    return clipPlayer.play(url, events, rate);
  }
  held.push(utterance);
  release();
}
