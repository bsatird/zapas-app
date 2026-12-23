// What this device can do, where iOS and a browser differ (./support.web.ts, docs/18-pwa.md).
// Settings for what it cannot do are not shown.
import { AccessibilityInfo } from 'react-native';

export const canVibrate: boolean = true;

/** Better voices may be downloaded in iOS Settings, and the app gets them. */
export const hasVoiceDownloads: boolean = true;

/** Every word is read by a recording, and the chosen voice reads only the rest. */
export const hasRecordedWords: boolean = false;

/** The phone can remind at the chosen hour. */
export const hasReminders: boolean = true;

/** There is a silent mode, and «У беззвучному режимі» decides whether the app obeys it. */
export const hasSilentMode: boolean = true;

export const isScreenReaderOn = (): Promise<boolean> => AccessibilityInfo.isScreenReaderEnabled();
