// What reads a recorded word on the web, and in which voice (docs/19-pwa-speech.md). Chosen in the
// journal of speech, but in force with the journal turned off as well.
import { createStore } from 'zustand/vanilla';

import clips from './clips.json';

export const CLIP_SOURCES = ['files', 'safari'] as const;
export type ClipSource = (typeof CLIP_SOURCES)[number];
type Choice = { source: ClipSource; voice: string };

const KEY = 'zapas.clips';
const USUAL: Choice = { source: 'files', voice: clips.voices[0] };

export const clipChoice = createStore<Choice>()(() => USUAL);

export function chooseClips(choice: Partial<Choice>): void {
  clipChoice.setState(choice);
  try {
    localStorage.setItem(KEY, JSON.stringify(clipChoice.getState()));
  } catch (error) {
    console.warn(error); // the choice then lasts until the page is closed
  }
}

export function restoreClipChoice(): void {
  try {
    const { source, voice } = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    clipChoice.setState({
      source: CLIP_SOURCES.includes(source) ? source : USUAL.source,
      voice: clips.voices.includes(voice) ? voice : USUAL.voice,
    });
  } catch (error) {
    console.warn(error);
  }
}
