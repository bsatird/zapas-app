// The web version of ./support.ts (docs/18-pwa.md).

/** Safari has no navigator.vibrate, and since iOS 26.5 no trick of a hidden switch either. */
export const canVibrate: boolean = typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';

/** Safari gives a page only the built-in voices, not the downloaded ones. */
export const hasVoiceDownloads: boolean = false;

/** A browser does not tell. react-native-web answers "true", which silenced automatic reading. */
export const isScreenReaderOn = (): Promise<boolean> => Promise.resolve(false);
