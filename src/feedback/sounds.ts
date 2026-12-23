// The answer sounds, and how long a word waits after one. The web has its own version
// (./sounds.web.ts, docs/19-pwa-speech.md).
import { AFTER_MEDIA_MS } from './mediaSounds';

export { playMedia as playSound } from './mediaSounds';

export const afterSoundMs = (): number => AFTER_MEDIA_MS;
