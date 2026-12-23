// Speech, sounds and vibration of a training session and a test. The settings are checked by the
// session model; here is only how each one is done on the phone.
import * as Haptics from 'expo-haptics';

import { prepareEnglish, speakEnglish, speakUkrainian, stopSpeaking } from '../speech/speak';
import type { Effects, HapticKind } from '../training/model';
import { afterSoundMs, playSound } from './sounds';

const VIBRATIONS: Record<HapticKind, () => Promise<void>> = {
  success: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success),
  error: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error),
  warning: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning),
  tap: () => Haptics.selectionAsync(),
};

export function createEffects(): Effects {
  let waiting: ReturnType<typeof setTimeout> | undefined;
  // At once, or after the answer sound; a newer call drops one still waiting.
  const say = (afterSound: boolean | undefined, run: () => void) => {
    clearTimeout(waiting);
    if (afterSound) waiting = setTimeout(run, afterSoundMs());
    else run();
  };

  return {
    prepare: prepareEnglish,
    speak(english, options) {
      say(options?.afterSound, () => {
        speakEnglish(english);
        if (options?.translation) speakUkrainian(options.translation);
      });
    },
    speakTranslation(translation, options) {
      say(options?.afterSound, () => {
        stopSpeaking();
        speakUkrainian(translation, options?.onDone);
      });
    },
    stopSpeech() {
      clearTimeout(waiting);
      stopSpeaking();
    },
    haptic(kind) {
      VIBRATIONS[kind]().catch(console.warn);
    },
    sound: playSound,
  };
}
