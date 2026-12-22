// The system speech of the device. The web has its own version (./engine.web.ts, docs/18-pwa.md).
export { getAvailableVoicesAsync, speak, stop } from 'expo-speech';

/** Only the web has recordings to load ahead. */
export function prepare(_text: string): void {}
