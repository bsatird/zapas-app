// What reads a recorded word on the web (docs/19-pwa-speech.md). Chosen in the journal of speech, but in
// force with the journal turned off as well.
import { createStore } from 'zustand/vanilla';

export const CLIP_SOURCES = ['files', 'safari'] as const;
export type ClipSource = (typeof CLIP_SOURCES)[number];
type Choice = { source: ClipSource };

const KEY = 'zapas.clips';
const USUAL: Choice = { source: 'files' };

export const clipChoice = createStore<Choice>()(() => USUAL);

export function chooseClips(choice: Choice): void {
  clipChoice.setState(choice);
  try {
    localStorage.setItem(KEY, JSON.stringify(clipChoice.getState()));
  } catch (error) {
    console.warn(error); // the choice then lasts until the page is closed
  }
}

export function restoreClipChoice(): void {
  try {
    const { source } = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    clipChoice.setState({ source: CLIP_SOURCES.includes(source) ? source : USUAL.source });
  } catch (error) {
    console.warn(error);
  }
}
