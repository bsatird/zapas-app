// What this device can do, where iOS and a browser differ (./support.web.ts, docs/18-pwa.md).
// Settings for what it cannot do are not shown.
import { AccessibilityInfo } from 'react-native';

export const canVibrate: boolean = true;

/** Better voices may be downloaded in iOS Settings, and the app gets them. */
export const hasVoiceDownloads: boolean = true;

export const isScreenReaderOn = (): Promise<boolean> => AccessibilityInfo.isScreenReaderEnabled();
