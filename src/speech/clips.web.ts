// The recorded words of the web version: public/words, made by scripts/tts (docs/19-pwa-speech.md).
import { clipChoice } from './clipChoice.web';
import { createClipPlayer } from './clipPlayer.web';
import clips from './clips.json';
import { safariHoldsMs } from './safariVoice.web';
import { log } from './speechLog.web';

const ids = new Map(Object.entries(clips.words).map(([word, id]) => [word.toLowerCase(), id]));

/** The file of a recorded word in the chosen voice. None for a homograph: it was not recorded. */
export function clipFile(text: string): string | undefined {
  const id = ids.get(text.toLowerCase());
  return id === undefined ? undefined : `/words/${clips.version}/${clipChoice.getState().voice}/${id}.mp3`;
}

/** The same, unless Safari is chosen to read everything. */
export const clipUrl = (text: string): string | undefined =>
  clipChoice.getState().source === 'files' ? clipFile(text) : undefined;

export const clipPlayer = createClipPlayer({
  createContext: () => new window.AudioContext(),
  // For a missing file Cloudflare Pages sends index.html with 200: the decoder refuses it.
  fetchBytes: async (url) => {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response.arrayBuffer();
  },
  heldFor: safariHoldsMs,
  log,
});
