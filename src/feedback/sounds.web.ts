// The web version of ./sounds.ts: with recorded words the answer sounds go through the same Web Audio
// context, so the moment a sound has died away is known, and the word begins right there.
import { Asset } from 'expo-asset';

import { clipChoice } from '../speech/clipChoice.web';
import { clipPlayer } from '../speech/clips.web';
import { isRemoved, log } from '../speech/speechLog.web';
import type { SoundKind } from '../training/model';
import { AFTER_MEDIA_MS, playMedia, SOURCES, stopMedia } from './mediaSounds';

/** When each sound has fallen under -40 dB, measured in the files of assets/sounds. The rest of the
 * file is too quiet to cover even the «th» a word may begin with. */
export const SOUND_CLEAR_S: Record<SoundKind, number> = { correct: 0.23, wrong: 0.28, done: 0.56 };

const urlOf = (kind: SoundKind) => Asset.fromModule(SOURCES[kind]).uri;

let clearAt: number | null = null; // of the last sound, by the clock of the page: that of Web Audio may stop

if (typeof window !== 'undefined' && window.AudioContext) {
  for (const kind of Object.keys(SOURCES) as SoundKind[]) clipPlayer.load(urlOf(kind)).catch(console.warn);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') stopMedia();
  });
}

export function playSound(kind: SoundKind): void {
  clearAt = null;
  if (document.visibilityState === 'hidden') return;
  if (clipChoice.getState().source === 'safari') return playMedia(kind);
  const left = isRemoved('sounds');
  // Not ready yet (the tap that made the context, above all), or its clock stands still: <audio>.
  if (!left && !clipPlayer.ring(urlOf(kind), () => playMedia(kind))) return playMedia(kind);
  log(left ? 'sound left out' : 'sound rings', `${kind}, ${clipPlayer.about()}`);
  clearAt = Date.now() + SOUND_CLEAR_S[kind] * 1000;
}

export const afterSoundMs = (): number =>
  clearAt === null ? AFTER_MEDIA_MS : Math.max(0, clearAt - Date.now());
