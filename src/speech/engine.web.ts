// The web version of ./engine.ts. Speech.speak of expo-speech waits for the voice list before it
// speaks a text with a chosen voice: the translation, which has none, was then read before the word.
// Here a text is queued at once. A text that was cut off reports no error, as on iOS.
// A recorded English word is played from its file instead (./clips.web.ts, docs/19-pwa-speech.md).
import { getAvailableVoicesAsync, type SpeechOptions } from 'expo-speech';

import { clipChoice } from './clipChoice.web';
import { clipPlayer, clipUrl } from './clips.web';
import { safariWentQuiet } from './safariVoice.web';
import { isRemoved, log, logged, loggedSpeak } from './speechLog.web';

export { getAvailableVoicesAsync };

/** After cutting a text off, Safari on iOS is given this long before the next one: a text queued
 * in the same moment goes to the system while the old sound may not have died out yet. */
export const CUT_PAUSE_MS = 100;

let held: SpeechSynthesisUtterance[] = []; // asked for during the pause or a recorded word
let pause: ReturnType<typeof setTimeout> | undefined;
let recorded: string | undefined; // the recorded word that is loading or sounding, for the journal

const nameOf = (text: string) => `"${text}" ${clipChoice.getState().voice}`;

/** Reads what was held back, once nothing stands in the way. */
function release(): void {
  if (pause !== undefined || recorded !== undefined) return;
  for (const utterance of held.splice(0)) loggedSpeak(utterance);
}

/** Loads the file of a word that will be read soon. */
export function prepare(text: string): void {
  const url = clipUrl(text);
  if (!url) return;
  const asked = Date.now();
  const name = nameOf(text);
  clipPlayer.load(url).then(
    () => log('file ready', `${name}, ${Date.now() - asked} ms`),
    (error: Error) => log('file not loaded', `${name} ${error.message}`),
  );
}

export function stop(): void {
  if (held.length > 0) log('dropped in the pause', held.map(({ text }) => `"${text}"`).join(' '));
  held = [];
  if (recorded !== undefined) {
    log('file cut', `${recorded}, ${clipPlayer.about()}`);
    recorded = undefined;
    clipPlayer.stop();
  }
  const synth = window.speechSynthesis;
  // Nothing to cut off: no cancel, and the next text is not made to wait.
  if (!synth.speaking && !synth.pending) return log('stop: nothing is read');
  if (isRemoved('cancel')) return log('stop: cancel left out');
  logged('cancel', () => synth.cancel());
  safariWentQuiet();
  clearTimeout(pause);
  pause = undefined;
  if (isRemoved('pause')) return;
  pause = setTimeout(() => {
    pause = undefined;
    release();
  }, CUT_PAUSE_MS);
}

export function speak(text: string, { language, voice, rate, onStart, onDone, onError }: SpeechOptions = {}): void {
  // A timer may ask for a word after the page has gone: it would be heard there, or at the return.
  if (document.visibilityState === 'hidden') return log('page hidden: not read', `"${text}"`);
  const utterance = new SpeechSynthesisUtterance(text);
  if (language) utterance.lang = language;
  if (rate !== undefined) utterance.rate = rate;
  const chosen = voice && !isRemoved('voice') && window.speechSynthesis.getVoices().find((item) => item.voiceURI === voice);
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
    const name = nameOf(text);
    const asked = Date.now();
    recorded = name;
    log('file asked', `${name}, ${clipPlayer.about()}`);
    clipPlayer.play(url, {
      onStart: () => {
        log('file onstart', `${name}, after ${Date.now() - asked} ms, ${clipPlayer.about()}`);
        void onStart?.();
      },
      onEnd: () => {
        log('file onend', `${name}, ${clipPlayer.about()}`);
        recorded = undefined;
        void onDone?.();
        release();
      },
      onFail: (reason) => {
        log('file failed, Safari reads', `${name} ${reason}`);
        recorded = undefined;
        held.unshift(utterance);
        release();
      },
    });
    return;
  }
  // Reported as started at once, a voice is never given up as silent (START_TIMEOUT_MS).
  if (isRemoved('fallback')) void onStart?.();
  held.push(utterance);
  if (recorded !== undefined) log('waits for the file', `"${text}"`);
  else if (pause !== undefined) log('waits out the pause', `"${text}"`);
  release();
}
