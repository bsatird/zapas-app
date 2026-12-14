// Whether speech and sounds obey the iOS silent switch. Applied at start-up and whenever the
// setting changes; music from other apps keeps playing either way.
import { setAudioModeAsync } from 'expo-audio';

export function applyAudioMode(playsInSilentMode: boolean): void {
  setAudioModeAsync({ playsInSilentMode, interruptionMode: 'mixWithOthers' }).catch(console.warn);
}
