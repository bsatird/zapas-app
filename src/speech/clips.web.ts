// The recorded words of the web version: public/words, made by scripts/tts (docs/19-pwa-speech.md).
import { fetchClip, urlOfClip } from './clipFile.web';
import { createClipPlayer } from './clipPlayer.web';
import clips from './clips.json';
import { safariHoldsMs } from './safariVoice.web';

const ids = new Map(Object.entries(clips.words).map(([word, id]) => [word.toLowerCase(), id]));

/** The file of a recorded word, named after its stable id. None for a homograph: it was not recorded. */
export function clipUrl(text: string): string | undefined {
  const id = ids.get(text.toLowerCase());
  return id === undefined ? undefined : urlOfClip(id);
}

export const clipPlayer = createClipPlayer({
  createContext: () => new window.AudioContext(),
  fetchBytes: async (url) => (await fetchClip(url)).arrayBuffer(),
  heldFor: safariHoldsMs,
});
