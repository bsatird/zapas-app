// The web version of ./support.ts (docs/18-pwa.md).

/** Safari has no navigator.vibrate, and since iOS 26.5 no trick of a hidden switch either. */
export const canVibrate: boolean = typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';

/** Safari gives a page only the built-in voices, not the downloaded ones. */
export const hasVoiceDownloads: boolean = false;

/** docs/19-pwa-speech.md. */
export const hasRecordedWords: boolean = true;

/** A page cannot plan a notification without a server. */
export const hasReminders: boolean = false;

/** Only Safari lets a page choose (./audioMode.web.ts); a Mac has it too, but no silent mode. */
export const hasSilentMode: boolean =
  typeof navigator !== 'undefined' && 'audioSession' in navigator && navigator.maxTouchPoints > 0;

/** A browser does not tell. react-native-web answers "true", which silenced automatic reading. */
export const isScreenReaderOn = (): Promise<boolean> => Promise.resolve(false);
