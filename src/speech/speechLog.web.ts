// The journal of speech in the browser: what the page asked of Safari, what Safari answered and
// when, and switches that take one suspect away at a time (docs/19-pwa-speech.md). It is here to
// find one fault and goes away with it. Turned off, it changes nothing and writes nothing.
import { createStore } from 'zustand/vanilla';

import { chooseClips, clipChoice } from './clipChoice.web';

/** What can be taken away, one at a time, to see whether the fault goes with it. */
export const SUSPECTS = ['sounds', 'cancel', 'pause', 'fallback', 'unlock', 'voice'] as const;
export type Suspect = (typeof SUSPECTS)[number];

type State = { on: boolean; removed: Suspect[]; lines: string[] };

const KEY = 'zapas.speechlog';
const LIMIT = 1000;

export const speechLog = createStore<State>()(() => ({ on: false, removed: [], lines: [] }));

/** Always false while the journal is off: the app then behaves as usual. */
export function isRemoved(suspect: Suspect): boolean {
  const { on, removed } = speechLog.getState();
  return on && removed.includes(suspect);
}

const flags = () => {
  const { speaking, pending } = window.speechSynthesis;
  return [Number(speaking), Number(pending)];
};

// Safari 16.4 and later; not in the types of TypeScript.
type AudioSession = EventTarget & { type: string; state: string };
const audioSession = () => (navigator as { audioSession?: AudioSession }).audioSession;
const session = () => {
  const now = audioSession();
  return now ? ` session=${now.type}/${now.state}` : '';
};

let last = 0; // the time of the line before

function add(what: string, detail: string, before = flags()): void {
  const now = new Date();
  const time = [now.getHours(), now.getMinutes(), now.getSeconds()].map((n) => String(n).padStart(2, '0')).join(':');
  const [speaking, pending] = flags().map((after, i) => (after === before[i] ? `${after}` : `${before[i]}→${after}`));
  const line =
    `${time}.${String(now.getMilliseconds()).padStart(3, '0')} +${last ? now.getTime() - last : 0} ` +
    `${what}${detail && ` ${detail}`} | speaking=${speaking} pending=${pending}${session()}`;
  last = now.getTime();
  speechLog.setState(({ lines }) => ({ lines: [...lines, line].slice(-LIMIT) }));
}

export function log(what: string, detail = ''): void {
  if (speechLog.getState().on) add(what, detail);
}

/** Does `run` and writes it down with speaking/pending before and after. */
export function logged(what: string, run: () => void, detail = ''): void {
  if (!speechLog.getState().on) return run();
  const before = flags();
  run();
  add(what, detail, before);
}

const names = new WeakMap<SpeechSynthesisUtterance, string>();
let count = 0;

/** «#3 "dog"»; the first time also starts writing down the events of the text. */
function nameOf(utterance: SpeechSynthesisUtterance): string {
  const known = names.get(utterance);
  if (known) return known;
  count += 1;
  const name = `#${count} "${utterance.text}"`;
  names.set(utterance, name);
  for (const type of ['start', 'boundary', 'end'] as const) utterance.addEventListener(type, () => log(`on${type}`, name));
  utterance.addEventListener('error', ({ error }) => log('onerror', `${name} ${error}`));
  return name;
}

export function loggedSpeak(utterance: SpeechSynthesisUtterance): void {
  const run = () => window.speechSynthesis.speak(utterance);
  if (!speechLog.getState().on) return run();
  const { lang, rate, volume, voice } = utterance;
  logged('speak', run, `${nameOf(utterance)} ${lang} voice=${voice?.name ?? '-'} rate=${rate} volume=${volume}`);
}

let listening = false;

/** Taps, answer sounds and the audio session of the page. The sounds are caught where every one of
 * them ends up, so that the code shared with iOS stays as it is. */
function listen(): void {
  if (listening) return;
  listening = true;
  window.addEventListener('click', () => log('tap'), { capture: true });
  document.addEventListener('visibilitychange', () => log('page', document.visibilityState));
  audioSession()?.addEventListener('statechange', () => log('audio session', audioSession()?.state));

  const play = HTMLMediaElement.prototype.play;
  const seen = new WeakSet<HTMLMediaElement>();
  HTMLMediaElement.prototype.play = function (this: HTMLMediaElement) {
    if (!speechLog.getState().on) return play.call(this);
    const name = this.src.split('/').pop()?.split('.')[0] ?? '';
    // The words of the sound check (./soundCheck.web.ts) are not answer sounds.
    if (isRemoved('sounds') && !this.src.includes('/words/')) {
      log('sound left out', name);
      return Promise.resolve();
    }
    if (!seen.has(this)) {
      seen.add(this);
      for (const type of ['playing', 'ended', 'error']) this.addEventListener(type, () => log(`sound ${type}`, name));
    }
    log('sound play()', name);
    const started = play.call(this);
    started.catch((error: Error) => log('sound refused', `${name} ${error.name}`));
    return started;
  };
}

function save(): void {
  const { on, removed } = speechLog.getState();
  try {
    localStorage.setItem(KEY, JSON.stringify({ on, removed }));
  } catch (error) {
    console.warn(error); // the choice then lasts until the page is closed
  }
}

export function turnLog(on: boolean): void {
  speechLog.setState({ on });
  if (on) listen();
  save();
}

export function remove(suspect: Suspect, removed: boolean): void {
  const rest = speechLog.getState().removed.filter((item) => item !== suspect);
  speechLog.setState({ removed: removed ? [...rest, suspect] : rest });
  save();
  log('SWITCH', `${suspect} ${removed ? 'removed' : 'back'}`);
}

/** Everything as a new user has it, but for the voice: files, and nothing taken away. */
export function resetChecks(): void {
  chooseClips({ source: 'files' });
  speechLog.setState({ removed: [] });
  save();
  log('RESET');
}

/** The user has just heard the fault. */
export const markHeard = (): void => log('>>> HEARD');

export const clearLog = (): void => speechLog.setState({ lines: [] });

/** What «Скопіювати журнал» copies. */
export function logText(): string {
  const { removed, lines } = speechLog.getState();
  const voices = window.speechSynthesis.getVoices();
  const build = document.querySelector<HTMLScriptElement>('script[src*="entry"]')?.src.split('/').pop();
  return [
    `Speech log ${new Date().toISOString()} build=${build}`,
    navigator.userAgent,
    `home screen=${(navigator as { standalone?: boolean }).standalone} audio session=${audioSession()?.type}/${audioSession()?.state}`,
    `voices=${voices.length} en-US=${voices.filter((voice) => voice.lang.replace('_', '-') === 'en-US').map((voice) => voice.name)}`,
    `words from: ${clipChoice.getState().source} (${clipChoice.getState().voice})`,
    `removed now: ${removed.join(', ') || 'nothing'}`,
    ...lines,
  ].join('\n');
}

/** The choice of the last time, or ?speechlog=1 (0) in the address. */
export function restoreLog(): void {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    speechLog.setState({ removed: SUSPECTS.filter((suspect) => saved.removed?.includes(suspect)) });
    const asked = new URLSearchParams(location.search).get('speechlog');
    if (asked === '1' || (asked === null && saved.on === true)) turnLog(true);
    else if (asked === '0') turnLog(false);
  } catch (error) {
    console.warn(error);
  }
}
