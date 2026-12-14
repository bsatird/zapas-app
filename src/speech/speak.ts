import * as Speech from 'expo-speech';

/** Reads English text with the system voice, cutting off whatever is being read. */
export function speakEnglish(text: string): void {
  Speech.stop();
  Speech.speak(text, { language: 'en-US', onError: (error) => console.warn(error) });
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
