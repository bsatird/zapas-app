// The answer sounds as expo-audio plays them.
import { createAudioPlayer, type AudioPlayer } from 'expo-audio';

import type { SoundKind } from '../training/model';

/** From the call to the word: the longest answer sound and the time a player takes to begin. */
export const AFTER_MEDIA_MS = 350;

export const SOURCES: Record<SoundKind, number> = {
  correct: require('../../assets/sounds/correct.wav'),
  wrong: require('../../assets/sounds/wrong.wav'),
  done: require('../../assets/sounds/done.wav'),
};

// Loaded on first use and kept for the life of the app.
const players = new Map<SoundKind, AudioPlayer>();

/** For the web, where a page may be hidden in the middle of a sound. */
export function stopMedia(): void {
  for (const player of players.values()) player.pause();
}

export function playMedia(kind: SoundKind): void {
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
}
