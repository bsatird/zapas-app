// Speech, sounds and vibration of a training session and a test. The settings are checked by the
// session model; here is only how each one is done on the phone.
import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import * as Haptics from 'expo-haptics';
import * as Speech from 'expo-speech';

import { speakEnglish, speakUkrainian } from '../speech/speak';
import type { Effects, HapticKind, SoundKind } from '../training/model';

const AFTER_SOUND_MS = 350;

const SOURCES: Record<SoundKind, number> = {
  correct: require('../../assets/sounds/correct.wav'),
  wrong: require('../../assets/sounds/wrong.wav'),
  done: require('../../assets/sounds/done.wav'),
};

// Loaded on first use and kept for the life of the app.
const players = new Map<SoundKind, AudioPlayer>();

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
    if (afterSound) waiting = setTimeout(run, AFTER_SOUND_MS);
    else run();
  };

  return {
    speak(english, options) {
      say(options?.afterSound, () => {
        speakEnglish(english);
        if (options?.translation) speakUkrainian(options.translation);
      });
    },
    speakTranslation(translation, options) {
      say(options?.afterSound, () => {
        Speech.stop();
        speakUkrainian(translation, options?.onDone);
      });
    },
    stopSpeech() {
      clearTimeout(waiting);
      Speech.stop();
    },
    haptic(kind) {
      VIBRATIONS[kind]().catch(console.warn);
    },
    sound(kind) {
      try {
        const player = players.get(kind) ?? createAudioPlayer(SOURCES[kind]);
        players.set(kind, player);
        player
          .seekTo(0)
          .then(() => player.play())
          .catch(console.warn);
      } catch (error) {
        console.warn(error); // a sound must never break the session
      }
    },
  };
}
