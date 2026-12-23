import type { Settings } from '../db/types';
import * as Speech from './engine';
import { AUTO_VOICE, englishUsVoices, pickVoice, type VoiceInfo } from './voices';

/** How long a chosen voice may stay silent before it is given up. */
export const START_TIMEOUT_MS = 2500;

let voices: VoiceInfo[] = [];
let saved: string = AUTO_VOICE;
let rate = 1;
// Voices that did not start, until the next choice or the next launch: the saved choice stays.
const silent = new Set<string>();
let turn = 0; // of the English text being read: an older one's events are ignored
let watchdog: ReturnType<typeof setTimeout> | undefined;

/** The saved voice and speed, applied at launch and whenever they change. */
export function applySpeech(settings: Pick<Settings, 'speechVoice' | 'speechRate'>): void {
  saved = settings.speechVoice;
  rate = settings.speechRate;
  silent.clear();
}

/** Reads the device's voices again (they may be downloaded or removed at any time). */
export async function loadVoices(): Promise<VoiceInfo[]> {
  try {
    voices = englishUsVoices(await Speech.getAvailableVoicesAsync());
  } catch (error) {
    console.warn(error);
  }
  return voices;
}

export function stopSpeaking(): void {
  turn += 1;
  clearTimeout(watchdog);
  Speech.stop();
}

/** Reads English text, cutting off whatever is being read. `choice` is for a sample only.
 *
 * On iOS expo-speech reports no error: a voice it cannot use is only silence. So a voice that has
 * not started in time is set aside and the text is read again without it. */
export function speakEnglish(text: string, choice: string = saved): void {
  stopSpeaking();
  const mine = turn;
  const voice = pickVoice(
    choice,
    voices.filter((v) => !silent.has(v.identifier)),
  );
  const giveUp = () => {
    if (mine !== turn || !voice) return;
    silent.add(voice);
    speakEnglish(text, AUTO_VOICE);
  };
  if (voice) watchdog = setTimeout(giveUp, START_TIMEOUT_MS);
  Speech.speak(text, {
    language: 'en-US',
    voice,
    rate,
    onStart: () => {
      if (mine === turn) clearTimeout(watchdog);
    },
    onError: (error) => {
      console.warn(error);
      giveUp();
    },
  });
}

/** The word is about to be read: on the web its recording is loaded. */
export function prepareEnglish(text: string): void {
  Speech.prepare(text);
}

/** Queues Ukrainian text after whatever is being read. `onDone` also comes after a failure. */
export function speakUkrainian(text: string, onDone?: () => void): void {
  Speech.speak(text, {
    language: 'uk-UA',
    onDone,
    onError: (error) => {
      console.warn(error);
      onDone?.();
    },
  });
}
